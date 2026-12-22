"""Tiny artifact producer used only when SMOKE=1; never used by a rented run."""
import csv
import os
import time
from pathlib import Path

from common import DATA_DIR, RESULTS_DIR, TAG, WEIGHTS_DIR, file_entry, load_names, split_images, utc_now, write_json


def main():
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
    names = load_names(DATA_DIR / "data.yaml")
    epochs = int(os.environ.get("SMOKE_EPOCHS", "2"))
    with (RESULTS_DIR / "train-log.csv").open("w", newline="") as f:
        w = csv.writer(f); w.writerow(["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"])
        for ep in range(1, epochs + 1):
            w.writerow([TAG, utc_now(), ep, ep, f"{1/ep:.5f}", "0.001", 0]); f.flush()
    with (RESULTS_DIR / "val-log.csv").open("w", newline="") as f:
        w = csv.writer(f); w.writerow(["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"])
        for ep in range(1, epochs + 1):
            w.writerow([TAG, utc_now(), ep, ep, f"{1.2/ep:.5f}", f"{0.1*ep:.5f}"]); f.flush()
    for name, payload in (("best.pt", b"sitegate-smoke-trained\n"), ("baseline.pt", b"sitegate-smoke-baseline\n")):
        (WEIGHTS_DIR / name).write_bytes(payload)
    (RESULTS_DIR / "curves.png").write_bytes(b"smoke curve placeholder\n")
    write_json(RESULTS_DIR / "train-config.json", {"tag": TAG, "base_model": "yolo11s.pt", "method": "finetune",
        "seed": 1136990768, "epochs": epochs, "batch_size": 2, "learning_rate": 0.001,
        "image_size": int(os.environ.get("IMGSZ", "320")), "gpus": 0, "conf_threshold": 0.25,
        "selected_checkpoint": "best.pt", "smoke": True})
    write_json(RESULTS_DIR / "model-card.json", {"tag": TAG, "base_model": "smoke-only", "train_seconds": 0.1,
        "best_epoch": epochs, "files": [file_entry(WEIGHTS_DIR / "best.pt"), file_entry(WEIGHTS_DIR / "baseline.pt")]})
    print(f"[smoke train] {len(split_images('train'))} train/{len(split_images('val'))} val images, {epochs} epochs")
