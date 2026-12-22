"""M3 · Measure Baseline (epoch 3) and the trained model on the Validation Set (114 images).

Run on the rented machine (phase `eval`), after train.py:
    python3 ai/train/eval_val.py

* Both models use the SAME conf_threshold and imgsz, read from ~/hw/results/train/train-config.json
  (chosen on validation by train.py).
* Weights are checked against model-card.json (sha256) before use.
* Validation images are checked against split.json (id + sha256). The Test Set is never read.
* Writes ~/hw/results/train/val_predictions.jsonl (1 line per id per model, schema of predictions.jsonl
  plus `truth`) and val_metrics.json, and prints a Markdown table for COMPARE.md.
  Metrics (spec 07 section 6, image level): f1_no_hardhat · recall_no_hardhat · precision_no_hardhat
  (3 dp) and status_agreement (R1-R4 + G7, 1 dp).
"""
import os

os.environ["CUDA_VISIBLE_DEVICES"] = os.environ.get("EVAL_GPU", "0")

import json  # noqa: E402
import sys  # noqa: E402
import time  # noqa: E402
import uuid  # noqa: E402
from pathlib import Path  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (DATA_DIR, RESULTS_DIR, TAG, WEIGHTS_DIR, answer_from_raw, count_answer, load_names,  # noqa: E402
                    metrics, raw_boxes, read_label_classes, sha256_file, split_images, utc_now, write_json)

OUT = RESULTS_DIR / "val_predictions.jsonl"
UPSTREAM = os.environ.get("VAL_UPSTREAM", "local:cuda0")  # local inference, not through NGINX


def check_inputs():
    cfg = json.loads((RESULTS_DIR / "train-config.json").read_text())
    conf, imgsz = cfg.get("conf_threshold"), cfg.get("image_size")
    if not isinstance(conf, (int, float)) or not 0.10 <= conf <= 0.90:
        raise SystemExit(f"train-config.json conf_threshold must be one number in 0.10-0.90, got {conf!r}")
    card = json.loads((RESULTS_DIR / "model-card.json").read_text())
    want = {f["name"]: f["sha256"] for f in card["files"]}
    for name in ("baseline.pt", "best.pt"):
        got = sha256_file(WEIGHTS_DIR / name)
        if want.get(name) != got:
            raise SystemExit(f"{name} sha256 {got[:12]} does not match model-card.json")
    return float(conf), int(imgsz)


def val_images():
    imgs = split_images("val")
    split_path = RESULTS_DIR / "split.json"
    if split_path.exists():
        expected = {e["id"]: e["sha256"] for e in json.loads(split_path.read_text())["val"]}
        got = {p.stem: p for p in imgs}
        if set(expected) != set(got):
            raise SystemExit("validation images differ from split.json ids")
        bad = [i for i, p in got.items() if sha256_file(p) != expected[i]]
        if bad:
            raise SystemExit(f"sha256 mismatch vs split.json for {bad[:5]}")
    return imgs


def run_model(model_name, weights, imgs, names, conf, imgsz, out_f):
    if os.environ.get("SMOKE") == "1":
        pairs = []
        for p in imgs:
            truth = count_answer(read_label_classes(p, names))
            boxes = [{"cls": "Person", "conf": 0.75, "xyxy": [10, 10, 60, 80]}]
            ans = answer_from_raw(boxes, conf)
            rec = {"tag": TAG, "id": p.stem, "model": model_name, "request_id": "smoke-local-" + p.stem,
                   "x_upstream": "local:cpu", "t_send": utc_now(), "t_recv": utc_now(), "status": 200,
                   "raw": {"boxes": boxes, "conf_threshold": conf, "imgsz": imgsz}, "answer": ans,
                   "truth": truth, "error": None}
            out_f.write(json.dumps(rec, ensure_ascii=False) + "\n"); out_f.flush()
            pairs.append((ans, truth))
        return metrics(pairs)
    import torch
    from ultralytics import YOLO
    device = 0 if torch.cuda.is_available() else "cpu"
    model = YOLO(str(weights))
    model.predict(str(imgs[0]), imgsz=imgsz, conf=0.10, device=device, verbose=False)  # warm-up
    pairs = []
    for p in imgs:
        truth = count_answer(read_label_classes(p, names))
        t_send = utc_now()
        rec = {"tag": TAG, "id": p.stem, "model": model_name, "request_id": uuid.uuid4().hex,
               "x_upstream": UPSTREAM, "t_send": t_send}
        try:
            r = model.predict(str(p), imgsz=imgsz, conf=0.10, device=device, verbose=False)[0]
            boxes = raw_boxes(r)
            ans = answer_from_raw(boxes, conf)
            rec.update({"t_recv": utc_now(), "status": 200,
                        "raw": {"boxes": boxes, "conf_threshold": conf, "imgsz": imgsz},
                        "answer": ans, "truth": truth, "error": None})
        except Exception as e:  # recorded, never dropped
            ans = None
            rec.update({"t_recv": utc_now(), "status": 0, "raw": {"boxes": [], "conf_threshold": conf,
                        "imgsz": imgsz}, "answer": None, "truth": truth, "error": f"{type(e).__name__}: {e}"})
        out_f.write(json.dumps(rec, ensure_ascii=False) + "\n")
        out_f.flush()
        pairs.append((ans, truth))
    return metrics(pairs)


def main():
    conf, imgsz = check_inputs()
    names = load_names(DATA_DIR / "data.yaml")
    imgs = val_images()
    t0 = time.time()
    results = {}
    with open(OUT, "w") as f:
        for model_name, w in (("baseline", WEIGHTS_DIR / "baseline.pt"), ("trained", WEIGHTS_DIR / "best.pt")):
            results[model_name] = run_model(model_name, w, imgs, names, conf, imgsz, f)
            print(f"[eval_val] {model_name}: {results[model_name]}", flush=True)
    delta = round(results["trained"]["f1_no_hardhat"] - results["baseline"]["f1_no_hardhat"], 3)
    summary = {"tag": TAG, "created_utc": utc_now(), "conf_threshold": conf, "imgsz": imgsz,
               "n_images": len(imgs), "positives_no_hardhat": results["trained"]["positives"],
               "baseline": results["baseline"], "trained": results["trained"],
               "f1_delta_trained_minus_baseline": delta, "seconds": round(time.time() - t0, 1),
               "predictions_file": OUT.name, "predictions_sha256": sha256_file(OUT)}
    write_json(RESULTS_DIR / "val_metrics.json", summary)

    b, t = results["baseline"], results["trained"]
    print("\n| โมเดล | f1_no_hardhat | recall_no_hardhat | precision_no_hardhat | status_agreement | TP | FP | FN |")
    print("|---|---:|---:|---:|---:|---:|---:|---:|")
    for label, m in (("Baseline (epoch 3)", b), ("Trained (best.pt)", t)):
        print(f"| {label} | {m['f1_no_hardhat']:.3f} | {m['recall_no_hardhat']:.3f} | {m['precision_no_hardhat']:.3f} "
              f"| {m['status_agreement']:.1f} | {m['tp']} | {m['fp']} | {m['fn']} |")
    print(f"\nValidation {len(imgs)} ภาพ · ภาพบวกจริง NO-Hardhat {t['positives']} ภาพ · conf_threshold {conf} · "
          f"imgsz {imgsz} · f1 trained − baseline = {delta:+.3f}")


if __name__ == "__main__":
    main()
