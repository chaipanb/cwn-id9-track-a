"""M1 · Download construction-site-safety v28 (YOLO format) and write the data card.

Run on the rented machine (phase `setup`):
    ROBOFLOW_API_KEY=... python3 ai/train/prepare_data.py

* The API key is read from the environment only and removed from it right away (never written to disk).
* Uses the whole Training Set (2,605) and the whole Validation Set (114). The Test Set (82) is never
  read: its folder is deleted right after the download (set KEEP_TEST=1 to keep the files untouched).
* Writes to ~/hw/results/train/: data.yaml (verbatim copy of the dataset data.yaml),
  split.json ({"train": [{id, sha256}], "val": [...]}) and DATA-CARD.md.
"""
import os
import shutil
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (ANSWER_CLASSES, DATA_DIR, N_TRAIN, N_VAL, RESULTS_DIR, SPLITS, TAG, load_names,  # noqa: E402
                    read_label_classes, sha256_file, split_images, utc_now, write_json)

WORKSPACE, PROJECT, VERSION = "roboflow-universe-projects", "construction-site-safety", 28
EXPECTED = {"train": N_TRAIN, "val": N_VAL}


def download():
    if os.environ.get("SMOKE") == "1":
        source = os.environ.get("SMOKE_DATA_DIR")
        if source:
            shutil.copytree(source, DATA_DIR, dirs_exist_ok=True)
        else:
            # Small, deterministic YOLO dataset for a no-network CPU rehearsal.
            from PIL import Image, ImageDraw
            names = ["Person", "NO-Hardhat", "NO-Mask", "NO-Safety Vest", "Hardhat", "Mask",
                     "Safety Vest", "Gloves", "Boots", "Other"]
            for split_name in ("train", "valid", "test"):
                shutil.rmtree(DATA_DIR / split_name, ignore_errors=True)
            DATA_DIR.mkdir(parents=True, exist_ok=True)
            (DATA_DIR / "data.yaml").write_text("names: " + str(names) + "\n")
            for split, count in (("train", 4), ("valid", 2)):
                for sub in ("images", "labels"):
                    (DATA_DIR / split / sub).mkdir(parents=True, exist_ok=True)
                for i in range(count):
                    name = f"smoke_{split}_{i:02d}"
                    im = Image.new("RGB", (96, 96), (40 + 20*i, 80, 120))
                    ImageDraw.Draw(im).rectangle((20, 15, 75, 85), fill=(220, 180, 100))
                    im.save(DATA_DIR / split / "images" / f"{name}.jpg")
                    (DATA_DIR / split / "labels" / f"{name}.txt").write_text("0 0.5 0.5 0.6 0.8\n1 0.5 0.25 0.5 0.25\n")
        return
    if (DATA_DIR / "data.yaml").exists() and all((DATA_DIR / f / "images").is_dir() for f in SPLITS.values()):
        print(f"[prepare] dataset already at {DATA_DIR} - skip download", flush=True)
        return
    key = os.environ.pop("ROBOFLOW_API_KEY", None)
    if not key:
        raise SystemExit("ROBOFLOW_API_KEY is not set")
    from roboflow import Roboflow
    rf = Roboflow(api_key=key)
    del key
    project = rf.workspace(WORKSPACE).project(PROJECT)
    DATA_DIR.parent.mkdir(parents=True, exist_ok=True)
    ds = project.version(VERSION).download("yolov8", location=str(DATA_DIR))  # YOLO txt labels
    print(f"[prepare] downloaded to {ds.location}", flush=True)


def drop_test():
    test_dir = DATA_DIR / "test"
    if test_dir.exists() and os.environ.get("KEEP_TEST") != "1":
        shutil.rmtree(test_dir)  # never read; removing it makes accidental use impossible
        print("[prepare] removed test/ (not used for training, checkpoint or threshold selection)", flush=True)


def main():
    download()
    drop_test()
    names = load_names(DATA_DIR / "data.yaml")
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(DATA_DIR / "data.yaml", RESULTS_DIR / "data.yaml")

    split, boxes, imgs_with, pos_nh, empty, n_imgs = {}, {}, {}, {}, {}, {}
    for key in ("train", "val"):
        paths = split_images(key)
        if os.environ.get("SMOKE") != "1" and len(paths) != EXPECTED[key]:
            raise SystemExit(f"{key}: found {len(paths)} images, spec requires {EXPECTED[key]}")
        ids = [p.stem for p in paths]
        if len(set(ids)) != len(ids):
            raise SystemExit(f"{key}: duplicate image ids")
        split[key] = [{"id": p.stem, "sha256": sha256_file(p)} for p in paths]
        boxes[key], imgs_with[key] = Counter(), Counter()
        pos_nh[key] = empty[key] = 0
        for p in paths:
            cls = read_label_classes(p, names)
            boxes[key].update(cls)
            imgs_with[key].update(set(cls))
            pos_nh[key] += "NO-Hardhat" in cls
            empty[key] += not cls
        n_imgs[key] = len(paths)
        print(f"[prepare] {key}: {len(paths)} images, {sum(boxes[key].values())} boxes, "
              f"NO-Hardhat positive images {pos_nh[key]}", flush=True)

    overlap = {e["sha256"] for e in split["train"]} & {e["sha256"] for e in split["val"]}
    write_json(RESULTS_DIR / "split.json", split)

    used = {n: k for k, n in ANSWER_CLASSES.items()}
    lines = [
        "# DATA-CARD · SiteGate (โจทย์ 7)", "",
        f"- tag: `{TAG}` · สร้างเมื่อ {utc_now()}",
        f"- Dataset: Roboflow Universe `{WORKSPACE}/{PROJECT}` รุ่น {VERSION} · รูปแบบ YOLO (`yolov8`) · สัญญาอนุญาต CC BY 4.0",
        "- ดาวน์โหลดด้วย `ROBOFLOW_API_KEY` จาก environment (ไม่บันทึกลงดิสก์)",
        f"- ใช้ **Training Set {n_imgs['train']:,} ภาพ** ทั้งหมด และ **Validation Set {n_imgs['val']} ภาพ** ทั้งหมด",
        "- **Test Set (82 ภาพ) ไม่ถูกใช้** ในการเทรน เลือก checkpoint หรือเลือก `conf_threshold` "
        + ("(โฟลเดอร์ `test/` ถูกลบทันทีหลังดาวน์โหลด)" if os.environ.get("KEEP_TEST") != "1" else "(ไม่ถูกอ่าน)"),
        "- ภาพใน Training Set มี Mosaic Augmentation จาก Roboflow (หลายภาพตัดต่อรวมกัน) ส่วน Validation Set เป็นภาพเดี่ยว",
        f"- `id` = ชื่อไฟล์ภาพไม่รวมนามสกุล · sha256 ของไฟล์ภาพอยู่ใน `split.json` · ภาพซ้ำข้าม train/val (sha256 เดียวกัน): {len(overlap)} ภาพ",
        "", "## จำนวนภาพ", "",
        "| split | ภาพ | กรอบทั้งหมด | ภาพไม่มีกรอบ | ภาพบวก NO-Hardhat (≥ 1 กรอบ) |",
        "|---|---:|---:|---:|---:|",
    ]
    for key in ("train", "val"):
        lines.append(f"| {key} | {n_imgs[key]:,} | {sum(boxes[key].values()):,} | {empty[key]} | {pos_nh[key]} |")
    lines.append(f"| รวม | {n_imgs['train'] + n_imgs['val']:,} | {sum(boxes['train'].values()) + sum(boxes['val'].values()):,} "
                 f"| {empty['train'] + empty['val']} | {pos_nh['train'] + pos_nh['val']} |")
    lines += ["", "## จำนวนกรอบต่อคลาส (10 คลาสตาม `data.yaml`)", "",
              "| เลขคลาส | ชื่อคลาส | ใช้ในโจทย์ | กรอบ train | ภาพ train ที่มี | กรอบ val | ภาพ val ที่มี |",
              "|---:|---|---|---:|---:|---:|---:|"]
    for i, n in enumerate(names):
        lines.append(f"| {i} | `{n}` | {used.get(n, '')} | {boxes['train'][n]:,} | {imgs_with['train'][n]:,} "
                     f"| {boxes['val'][n]} | {imgs_with['val'][n]} |")
    lines += ["", "## หมายเหตุความเชื่อถือได้", "",
              f"- ตัวชี้วัดหลัก `f1_no_hardhat` วัดระดับภาพ · validation มีภาพบวกจริงเพียง **{pos_nh['val']} ภาพ** จาก {n_imgs['val']} ภาพ "
              "ภาพบวกที่ทายผิด 1 ภาพจึงเปลี่ยน recall ได้หลายจุดเปอร์เซ็นต์ ควรอ่านค่าบน validation เป็นค่าประมาณคร่าว ๆ",
              "- คลาสอ้างด้วย **ชื่อ** (`Person`, `NO-Hardhat`, `NO-Mask`, `NO-Safety Vest`) ไม่ใช่เลข", ""]
    (RESULTS_DIR / "DATA-CARD.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"[prepare] wrote data.yaml, split.json, DATA-CARD.md -> {RESULTS_DIR}", flush=True)


if __name__ == "__main__":
    main()
