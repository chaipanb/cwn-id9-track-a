"""Shared constants and helpers for the SiteGate training block (B09).

Used by prepare_data.py, train.py and eval_val.py. Classes are always referred to by NAME,
never by index: the index comes from the data.yaml that was actually downloaded.
"""
import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path

TAG = os.environ.get("STUDENT_TAG", "hw-9a-3j9y6x")
NONCE = os.environ.get("NONCE", "3j9y6xnf60ie")
SEED = int(hashlib.sha256(NONCE.encode()).hexdigest()[:8], 16)  # 1136990768 for nonce 3j9y6xnf60ie
EXPECTED_SEED = 1136990768

HW_DIR = Path(os.environ.get("HW_DIR", str(Path.home() / "hw"))).expanduser()
RESULTS_DIR = Path(os.environ.get("RESULTS_DIR", str(HW_DIR / "results" / "train"))).expanduser()
WEIGHTS_DIR = RESULTS_DIR / "weights"
DATA_DIR = Path(os.environ.get("DATA_DIR", str(HW_DIR / "data" / "construction-site-safety-28"))).expanduser()
WORK_DIR = Path(os.environ.get("WORK_DIR", str(HW_DIR / "work" / "train"))).expanduser()

N_TRAIN, N_VAL = 2605, 114            # spec 07 section 2 (test split, 82 images, is never used)
SPLITS = {"train": "train", "val": "valid"}  # split.json key -> Roboflow folder

# answer key -> class name in the dataset (spec 07 section 2/4)
ANSWER_CLASSES = {"P": "Person", "NH": "NO-Hardhat", "NM": "NO-Mask", "NV": "NO-Safety Vest"}
RAW_MIN_CONF = 0.10                   # raw.boxes keeps every box with conf >= 0.10
IMG_EXT = (".jpg", ".jpeg", ".png")


def utc_now():
    """ISO 8601 UTC with milliseconds, e.g. 2026-12-20T08:15:30.123Z"""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def sha256_file(path, chunk=1 << 20):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(chunk), b""):
            h.update(block)
    return h.hexdigest()


def file_entry(path, name=None):
    p = Path(path)
    return {"name": name or p.name, "sha256": sha256_file(p), "bytes": p.stat().st_size}


def check_seed():
    if SEED != EXPECTED_SEED and NONCE == "3j9y6xnf60ie":
        raise SystemExit(f"seed formula mismatch: {SEED} != {EXPECTED_SEED}")
    return SEED


def load_names(data_yaml):
    """Return the list of class names from a YOLO data.yaml (list or {idx: name} dict)."""
    import yaml
    names = yaml.safe_load(Path(data_yaml).read_text())["names"]
    if isinstance(names, dict):
        names = [names[k] for k in sorted(names, key=int)]
    missing = [n for n in ANSWER_CLASSES.values() if n not in names]
    if missing:
        raise SystemExit(f"data.yaml is missing required classes {missing}: {names}")
    return list(names)


def split_images(split_key):
    """Sorted image paths of one allowed split ('train' or 'val'). The test split is refused."""
    if split_key not in SPLITS:
        raise ValueError(f"split {split_key!r} is not allowed (only {list(SPLITS)})")
    d = DATA_DIR / SPLITS[split_key] / "images"
    return sorted(p for p in d.iterdir() if p.suffix.lower() in IMG_EXT)


def label_path(img_path):
    return img_path.parent.parent / "labels" / (img_path.stem + ".txt")


def read_label_classes(img_path, names):
    """Class NAMES of every ground-truth box of one image."""
    lbl = label_path(img_path)
    out = []
    if lbl.exists():
        for line in lbl.read_text().splitlines():
            parts = line.split()
            if parts:
                out.append(names[int(float(parts[0]))])
    return out


def count_answer(class_names):
    """Count boxes of the 4 answer classes from a list of class names."""
    return {k: sum(1 for c in class_names if c == n) for k, n in ANSWER_CLASSES.items()}


def answer_from_raw(boxes, conf_threshold):
    """answer = number of boxes with conf >= conf_threshold for P/NH/NM/NV (by class name)."""
    return count_answer([b["cls"] for b in boxes if b["conf"] >= conf_threshold])


def status_of(ans):
    """Rules R1-R4 with priority G7: INVALID > ALERT > WARN > OK. None -> None."""
    if ans is None:
        return None
    P, NH, NM, NV = ans["P"], ans["NH"], ans["NM"], ans["NV"]
    if P == 0 or P >= 16:                                  # R4
        return "INVALID"
    if NH >= 1 or NM >= 2 or (NV >= 1 and NV * 100 > 50 * P):  # R1 / R2 / R3
        return "ALERT"
    if NM == 1 or NV >= 1:                                 # R2 / R3 (NV*100 <= 50*P)
        return "WARN"
    return "OK"


def metrics(pairs):
    """pairs = [(answer or None, truth)] -> image-level NO-Hardhat metrics + status agreement (spec 07 s.6)."""
    tp = fp = fn = agree = 0
    for ans, truth in pairs:
        pos_true = truth["NH"] >= 1
        pos_pred = ans is not None and ans["NH"] >= 1
        tp += pos_true and pos_pred
        fp += pos_pred and not pos_true
        fn += pos_true and not pos_pred
        agree += ans is not None and status_of(ans) == status_of(truth)
    n = len(pairs)
    return {
        "n": n, "positives": tp + fn, "tp": tp, "fp": fp, "fn": fn,
        "recall_no_hardhat": round(tp / (tp + fn), 3) if tp + fn else 0.0,
        "precision_no_hardhat": round(tp / (tp + fp), 3) if tp + fp else 0.0,
        "f1_no_hardhat": round(2 * tp / (2 * tp + fp + fn), 3) if 2 * tp + fp + fn else 0.0,
        "status_agreement": round(agree / n * 100, 1) if n else 0.0,
    }


def raw_boxes(result, min_conf=RAW_MIN_CONF):
    """Ultralytics Result -> raw.boxes (class name, conf 4 dp, xyxy pixels of the original image)."""
    names = result.names
    out = []
    b = result.boxes
    if b is None or len(b) == 0:
        return out
    for cls, conf, xyxy in zip(b.cls.tolist(), b.conf.tolist(), b.xyxy.tolist()):
        c = round(float(conf), 4)
        if c >= min_conf:
            out.append({"cls": names[int(cls)], "conf": c, "xyxy": [int(round(v)) for v in xyxy]})
    out.sort(key=lambda x: -x["conf"])
    return out


def write_json(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, indent=2, ensure_ascii=False))
    os.replace(tmp, path)
