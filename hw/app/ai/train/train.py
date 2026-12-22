"""M2 · Fine-tune YOLO11s (COCO) on construction-site-safety v28 with a self-imposed time budget.

Run on the rented machine (phase `train`), after prepare_data.py:
    python3 ai/train/train.py

What it guarantees
* One GPU only: CUDA_VISIBLE_DEVICES=0 is forced before torch is imported.
* SEED (sha256 of the nonce, = 1136990768) seeds python `random`, numpy, torch (CPU + CUDA) and Ultralytics.
* At least MIN_EPOCHS=10 epochs. The run stops ITSELF at an epoch boundary when the next epoch would not
  finish inside TRAIN_MAX_MIN (default 20) minutes. Ultralytics `time=` is NOT used (with `time=` it ignores
  `epochs`); instead a callback re-plans `epochs` from the measured epoch time (so the LR schedule and
  close_mosaic still end properly) and sets `trainer.stop` as a hard guard.
* baseline.pt = checkpoint of the end of epoch 3, copied in `on_fit_epoch_end`, i.e. after Ultralytics has
  already written last.pt of that epoch.
* While running it writes to ~/hw/results/train/:
    train-log.csv  1 row per optimizer step  tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb
    val-log.csv    1 row per epoch           tag,ts_utc,epoch,step,val_loss,val_metric (val_metric = mAP50)
    curves.png     redrawn every epoch
    train-config.json (conf_threshold = null until the end)
  and at the end: weights/best.pt, weights/baseline.pt, conf-sweep.csv, train-config.json (one
  conf_threshold chosen on the Validation Set) and model-card.json (sha256/bytes of best.pt and baseline.pt).

Environment knobs: TRAIN_MAX_MIN (20) · MIN_EPOCHS (10) · EPOCHS (max, 60) · IMGSZ (640) · BATCH (32) ·
LR0 (0.001) · OPTIMIZER (AdamW) · WORKERS (8) · CACHE (ram) · RESERVE_SEC (90) · OVERWRITE (0) ·
DATA_DIR · RESULTS_DIR · WORK_DIR · BASE_MODEL (yolo11s.pt).
"""
import os

os.environ["CUDA_VISIBLE_DEVICES"] = os.environ.get("TRAIN_GPU", "0")  # one GPU only, before torch import
os.environ.setdefault("PYTHONHASHSEED", "0")
os.environ.setdefault("CUBLAS_WORKSPACE_CONFIG", ":4096:8")

if os.environ.get("SMOKE") == "1":
    import sys as _sys
    from pathlib import Path as _Path
    _sys.path.insert(0, str(_Path(__file__).resolve().parent))
    from smoke_train import main as _smoke_main
    _smoke_main()
    raise SystemExit(0)

import csv  # noqa: E402
import math  # noqa: E402
import random  # noqa: E402
import shutil  # noqa: E402
import sys  # noqa: E402
import time  # noqa: E402
from pathlib import Path  # noqa: E402

import numpy as np  # noqa: E402
import torch  # noqa: E402
import yaml  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (DATA_DIR, RAW_MIN_CONF, RESULTS_DIR, TAG, WEIGHTS_DIR, WORK_DIR, answer_from_raw,  # noqa: E402
                    check_seed, count_answer, file_entry, load_names, metrics, raw_boxes, read_label_classes,
                    sha256_file, split_images, utc_now, write_json)

# ---------------------------------------------------------------- settings
SEED = check_seed()
TRAIN_MAX_MIN = float(os.environ.get("TRAIN_MAX_MIN", "20"))
MIN_EPOCHS = int(os.environ.get("MIN_EPOCHS", "10"))
MAX_EPOCHS = int(os.environ.get("EPOCHS", "60"))
BASELINE_EPOCH = 3
IMGSZ = int(os.environ.get("IMGSZ", "640"))
BATCH = int(os.environ.get("BATCH", "32"))
LR0 = float(os.environ.get("LR0", "0.001"))
OPTIMIZER = os.environ.get("OPTIMIZER", "AdamW")
WORKERS = int(os.environ.get("WORKERS", "8"))
CACHE = os.environ.get("CACHE", "ram")
CACHE = False if CACHE.lower() in ("", "0", "false", "no") else CACHE
RESERVE_SEC = float(os.environ.get("RESERVE_SEC", "90"))  # final validation + conf sweep + hashing
HARD_MAX_MIN = 55.0                                           # spec ceiling of the `train` phase is 60 min
BASE_MODEL = os.environ.get("BASE_MODEL", "yolo11s.pt")
RUN_NAME = "sitegate_yolo11s"
CONF_GRID = [round(0.10 + 0.01 * i, 2) for i in range(81)]  # 0.10 .. 0.90 (spec range)

if MIN_EPOCHS < 10 and os.environ.get("SMOKE") != "1":
    raise SystemExit("MIN_EPOCHS must be >= 10 (spec 07 section 3)")
MAX_EPOCHS = max(MAX_EPOCHS, MIN_EPOCHS)
if Path(BASE_MODEL).name != "yolo11s.pt":
    raise SystemExit(f"BASE_MODEL must be the COCO yolo11s.pt, got {BASE_MODEL} (lesson best.pt is not allowed)")

TRAIN_LOG = RESULTS_DIR / "train-log.csv"
VAL_LOG = RESULTS_DIR / "val-log.csv"
CURVES = RESULTS_DIR / "curves.png"
CONFIG = RESULTS_DIR / "train-config.json"
CARD = RESULTS_DIR / "model-card.json"
SWEEP = RESULTS_DIR / "conf-sweep.csv"
TRAIN_COLS = ["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"]
VAL_COLS = ["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"]


def seed_everything(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)


def log(msg):
    print(f"[train {utc_now()}] {msg}", flush=True)


# ---------------------------------------------------------------- live state shared by callbacks
class State:
    def __init__(self, t0):
        self.t0 = t0                    # wall clock at model.train() call (budget starts here)
        self.step = 0                   # optimizer steps so far
        self.opt_stepped = False
        self.win_losses = []            # per-batch losses since the last optimizer step
        self.epoch_losses = []          # per-batch losses of the current epoch
        self.epoch_t0 = None
        self.in_epoch = False           # True between on_train_epoch_start and its on_fit_epoch_end
        self.epoch_secs = []
        self.train_rows = []            # (step, epoch, loss)
        self.val_rows = []              # (epoch, step, val_loss, map50, mean train loss)
        self.best_epoch = None
        self.best_fitness = None
        self.baseline_saved = False
        self.stop_reason = None
        self.planned_epochs = MAX_EPOCHS
        self.train_f = open(TRAIN_LOG, "w", newline="")
        self.val_f = open(VAL_LOG, "w", newline="")
        self.train_w = csv.writer(self.train_f)
        self.val_w = csv.writer(self.val_f)
        self.train_w.writerow(TRAIN_COLS)
        self.val_w.writerow(VAL_COLS)
        self.train_f.flush()
        self.val_f.flush()

    def elapsed(self):
        return time.time() - self.t0


def gpu_mem_mb():
    return int(torch.cuda.memory_reserved() / 2**20) if torch.cuda.is_available() else 0


def weight_lr(optimizer):
    """LR of the weight (decay) parameter group; group 0 is biases in Ultralytics."""
    groups = optimizer.param_groups
    for g in groups:
        if g.get("weight_decay", 0) > 0:
            return g["lr"]
    return groups[0]["lr"]


def make_callbacks(st):
    def on_train_start(trainer):
        orig = trainer.optimizer_step

        def optimizer_step_logged():
            orig()
            st.opt_stepped = True

        trainer.optimizer_step = optimizer_step_logged  # instance attribute shadows the method
        log(f"train start · batches/epoch={len(trainer.train_loader)} accumulate={trainer.accumulate} "
            f"device={trainer.device} setup={st.elapsed():.0f}s")

    def on_train_epoch_start(trainer):
        # Ultralytics >= 8.4 closes mosaic when epoch >= epochs - close_mosaic, so re-planned epochs are safe.
        st.epoch_t0 = time.time()
        st.epoch_losses = []
        st.in_epoch = True

    def on_train_batch_end(trainer):
        li = trainer.loss_items  # dict of component losses (8.4) or tensor (older)
        if li is None:
            batch_loss = float("nan")
        elif isinstance(li, dict):
            batch_loss = sum(float(v) for v in li.values())
        else:
            batch_loss = float(li.sum())
        st.win_losses.append(batch_loss)
        st.epoch_losses.append(batch_loss)
        if not st.opt_stepped:
            return
        st.opt_stepped = False
        st.step += 1
        loss = sum(st.win_losses) / len(st.win_losses)
        st.win_losses = []
        ep = trainer.epoch + 1
        st.train_w.writerow([TAG, utc_now(), st.step, ep, f"{loss:.5f}", f"{weight_lr(trainer.optimizer):.8f}",
                             gpu_mem_mb()])
        st.train_f.flush()
        st.train_rows.append((st.step, ep, loss))

    def on_fit_epoch_end(trainer):
        if not st.in_epoch:  # final_eval() calls this again (with epoch+1) for best.pt - not a training epoch
            return
        st.in_epoch = False
        ep = trainer.epoch + 1
        m = trainer.metrics or {}
        val_loss = sum(float(m.get(k, 0.0)) for k in ("val/box_loss", "val/cls_loss", "val/dfl_loss"))
        map50 = float(m.get("metrics/mAP50(B)", 0.0))
        st.val_w.writerow([TAG, utc_now(), ep, st.step, f"{val_loss:.5f}", f"{map50:.5f}"])
        st.val_f.flush()
        mean_tl = sum(st.epoch_losses) / len(st.epoch_losses) if st.epoch_losses else float("nan")
        st.val_rows.append((ep, st.step, val_loss, map50, mean_tl))
        if trainer.fitness is not None and trainer.best_fitness == trainer.fitness:
            st.best_epoch, st.best_fitness = ep, float(trainer.fitness)
        st.epoch_secs.append(time.time() - (st.epoch_t0 or time.time()))

        # baseline: last.pt of epoch 3 has already been written by save_model() before this callback
        if ep == BASELINE_EPOCH and not st.baseline_saved:
            save_baseline(Path(trainer.last))
            st.baseline_saved = True

        plan_and_guard(trainer, ep)
        try:
            plot_curves(st)
        except Exception as e:  # plotting must never kill training
            log(f"curves.png failed: {e}")
        log(f"epoch {ep}/{trainer.epochs} train_loss={mean_tl:.4f} val_loss={val_loss:.4f} mAP50={map50:.4f} "
            f"epoch_time={st.epoch_secs[-1]:.0f}s elapsed={st.elapsed() / 60:.1f}min best_epoch={st.best_epoch}")

    def plan_and_guard(trainer, ep):
        budget = TRAIN_MAX_MIN * 60 - RESERVE_SEC
        recent = st.epoch_secs[1:] or st.epoch_secs  # epoch 1 includes warm-up
        est = max(sum(recent[-3:]) / len(recent[-3:]), st.epoch_secs[-1])
        elapsed = st.elapsed()
        # re-plan the total number of epochs (only after epoch 2, then only downwards)
        if ep >= 2:
            fit = ep + int(max(0.0, budget - elapsed) // est)
            new = max(MIN_EPOCHS, min(MAX_EPOCHS, fit))
            if new < trainer.epochs or (ep == 2 and new != trainer.epochs):
                log(f"re-plan epochs {trainer.epochs} -> {new} (epoch≈{est:.0f}s, budget {budget / 60:.1f}min)")
                trainer.epochs = trainer.args.epochs = new
                trainer._setup_scheduler()
                trainer.scheduler.last_epoch = trainer.epoch  # same trick Ultralytics uses for time=
                st.planned_epochs = new
        # hard guard at the epoch boundary
        if ep >= trainer.epochs:
            trainer.stop = True
            st.stop_reason = st.stop_reason or f"planned epochs reached ({ep}, fits in {TRAIN_MAX_MIN} min)"
        elif elapsed / 60 >= HARD_MAX_MIN:
            trainer.stop = True
            st.stop_reason = f"hard ceiling {HARD_MAX_MIN} min reached after epoch {ep}"
        elif ep >= MIN_EPOCHS and elapsed + est > budget:
            trainer.stop = True
            st.stop_reason = (f"time budget: after epoch {ep} elapsed {elapsed / 60:.1f} min + next epoch "
                              f"≈{est / 60:.1f} min > {TRAIN_MAX_MIN} min - reserve {RESERVE_SEC:.0f}s")
        elif ep < MIN_EPOCHS and elapsed + est * (MIN_EPOCHS - ep) > budget:
            log(f"WARNING: {MIN_EPOCHS} epochs will not fit in {TRAIN_MAX_MIN} min - continuing (spec needs ≥10)")
        if trainer.stop:
            log(f"STOP: {st.stop_reason}")

    return {"on_train_start": on_train_start, "on_train_epoch_start": on_train_epoch_start,
            "on_train_batch_end": on_train_batch_end, "on_fit_epoch_end": on_fit_epoch_end}


def save_baseline(last_pt):
    from ultralytics.utils.torch_utils import strip_optimizer
    WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
    dst = WEIGHTS_DIR / "baseline.pt"
    tmp = WEIGHTS_DIR / "baseline.pt.tmp"
    shutil.copyfile(last_pt, tmp)  # exact copy of the epoch-3 checkpoint
    try:
        strip_optimizer(str(tmp))  # same format as best.pt (EMA fp16, no optimizer state)
    except Exception as e:
        log(f"strip_optimizer(baseline) failed, keeping full checkpoint: {e}")
    os.replace(tmp, dst)
    log(f"baseline.pt saved (end of epoch {BASELINE_EPOCH}) sha256={sha256_file(dst)[:12]}")


def plot_curves(st):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(1, 3, figsize=(16, 4.6))
    if st.train_rows:
        steps = [r[0] for r in st.train_rows]
        losses = [r[2] for r in st.train_rows]
        k = max(1, min(25, len(losses) // 10))
        smooth = np.convolve(losses, np.ones(k) / k, mode="valid")
        ax[0].plot(steps, losses, lw=0.6, alpha=0.35, color="#4C72B0", label="train_loss (step)")
        ax[0].plot(steps[k - 1:], smooth, lw=1.6, color="#4C72B0", label=f"moving avg {k}")
        for r in st.val_rows:
            ax[0].axvline(r[1], color="#999", lw=0.4, alpha=0.5)
    ax[0].set(title="Train loss per optimizer step", xlabel="step", ylabel="loss (box+cls+dfl)")
    ax[0].legend(fontsize=8)
    if st.val_rows:
        ep = [r[0] for r in st.val_rows]
        ax[1].plot(ep, [r[4] for r in st.val_rows], "o-", color="#4C72B0", label="train_loss (epoch mean)")
        ax[1].plot(ep, [r[2] for r in st.val_rows], "s-", color="#DD8452", label="val_loss")
        ax[2].plot(ep, [r[3] for r in st.val_rows], "o-", color="#55A868", label="val mAP50")
        ax[2].axvline(BASELINE_EPOCH, color="#C44E52", ls="--", lw=1, label="baseline (epoch 3)")
        if st.best_epoch:
            ax[2].axvline(st.best_epoch, color="#8172B3", ls=":", lw=1.4, label=f"best (epoch {st.best_epoch})")
    ax[1].set(title="Train vs validation loss", xlabel="epoch", ylabel="loss")
    ax[1].legend(fontsize=8)
    ax[2].set(title="Validation mAP50", xlabel="epoch", ylim=(0, 1))
    ax[2].legend(fontsize=8)
    fig.suptitle(f"{TAG} · YOLO11s fine-tune · seed {SEED} · {utc_now()}", fontsize=10)
    fig.tight_layout()
    tmp = CURVES.with_name("curves.tmp.png")
    fig.savefig(tmp, dpi=100)
    plt.close(fig)
    os.replace(tmp, CURVES)


# ---------------------------------------------------------------- conf_threshold on the Validation Set
def select_conf(best_pt, names, device):
    """Pick ONE conf_threshold on the Validation Set: max f1_no_hardhat, tie -> max status_agreement,
    still tied -> the middle of the tied range (robust to small shifts)."""
    from ultralytics import YOLO
    model = YOLO(str(best_pt))
    imgs = split_images("val")
    items = []
    for p in imgs:
        r = model.predict(str(p), imgsz=IMGSZ, conf=RAW_MIN_CONF, device=device, verbose=False)[0]
        items.append((raw_boxes(r), count_answer(read_label_classes(p, names))))
    rows = []
    for t in CONF_GRID:
        m = metrics([(answer_from_raw(b, t), truth) for b, truth in items])
        rows.append((t, m))
    with open(SWEEP, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["tag", "conf_threshold", "tp", "fp", "fn", "recall_no_hardhat", "precision_no_hardhat",
                    "f1_no_hardhat", "status_agreement"])
        for t, m in rows:
            w.writerow([TAG, f"{t:.2f}", m["tp"], m["fp"], m["fn"], m["recall_no_hardhat"],
                        m["precision_no_hardhat"], m["f1_no_hardhat"], m["status_agreement"]])
    best_key = max((m["f1_no_hardhat"], m["status_agreement"]) for _, m in rows)
    tied = [t for t, m in rows if (m["f1_no_hardhat"], m["status_agreement"]) == best_key]
    conf = tied[len(tied) // 2]
    chosen = dict(rows)[conf]
    log(f"conf_threshold={conf} on validation: f1_no_hardhat={chosen['f1_no_hardhat']} "
        f"recall={chosen['recall_no_hardhat']} precision={chosen['precision_no_hardhat']} "
        f"status_agreement={chosen['status_agreement']} (positives={chosen['positives']}/{chosen['n']})")
    return conf, chosen


# ---------------------------------------------------------------- main
def write_config(st, trainer_epochs, actual_lr, conf=None, conf_metrics=None, train_seconds=None, final=False,
                 n_train=None, n_val=None):
    cfg = {
        "tag": TAG,
        "base_model": "yolo11s.pt (Ultralytics, COCO-pretrained)",
        "method": "finetune",
        "seed": SEED,
        "epochs": len(st.val_rows) if final else trainer_epochs,
        "batch_size": BATCH,
        "learning_rate": actual_lr,
        "image_size": IMGSZ,
        "gpus": 1,
        "conf_threshold": conf,
        "selected_checkpoint": (f"best.pt = epoch {st.best_epoch} (highest Ultralytics fitness on the Validation "
                                f"Set, {n_val} images; test set never used)") if final else None,
        "optimizer": OPTIMIZER,
        "min_epochs": MIN_EPOCHS,
        "max_epochs": MAX_EPOCHS,
        "planned_epochs": st.planned_epochs,
        "train_max_min": TRAIN_MAX_MIN,
        "stop_rule": "stop at an epoch boundary when elapsed + next epoch > TRAIN_MAX_MIN - reserve (no time=)",
        "stop_reason": st.stop_reason,
        "baseline_checkpoint": f"baseline.pt = end of epoch {BASELINE_EPOCH} of this same run",
        "best_epoch": st.best_epoch,
        "conf_threshold_selection": ("grid 0.10-0.90 step 0.01 on the Validation Set; max f1_no_hardhat, tie -> max "
                                     "status_agreement, tie -> middle of tied range"),
        "conf_threshold_val_metrics": conf_metrics,
        "train_seconds": train_seconds,
        "data": {"train_images": n_train, "val_images": n_val, "test_images_used": 0},
        "cuda_visible_devices": os.environ.get("CUDA_VISIBLE_DEVICES"),
        "status": "done" if final else "running",
        "updated_utc": utc_now(),
    }
    write_json(CONFIG, cfg)


def main():
    seed_everything(SEED)
    if not torch.cuda.is_available():
        raise SystemExit("CUDA is not available (check the docker image: use pytorch/pytorch:*-cuda12.x-*)")
    device = 0 if torch.cuda.is_available() else "cpu"

    names = load_names(DATA_DIR / "data.yaml")
    n_train, n_val = len(split_images("train")), len(split_images("val"))
    if os.environ.get("SMOKE") != "1" and (n_train, n_val) != (2605, 114):
        raise SystemExit(f"expected 2605/114 images, found {n_train}/{n_val} - run prepare_data.py first")

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
    if TRAIN_LOG.exists() and os.environ.get("OVERWRITE") != "1":
        raise SystemExit(f"{TRAIN_LOG} already exists - set OVERWRITE=1 to start a new run")
    for f in (WEIGHTS_DIR / "best.pt", WEIGHTS_DIR / "baseline.pt", CARD, SWEEP):
        f.unlink(missing_ok=True)

    # Ultralytics data config with absolute paths: train + valid only (no test key at all)
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    data_yaml = WORK_DIR / "data_abs.yaml"
    data_yaml.write_text(yaml.safe_dump({"path": str(DATA_DIR), "train": "train/images", "val": "valid/images",
                                         "names": {i: n for i, n in enumerate(names)}}, sort_keys=False))
    run_dir = WORK_DIR / RUN_NAME
    if run_dir.exists():
        shutil.rmtree(run_dir)

    import ultralytics
    from ultralytics import YOLO
    if tuple(int(x) for x in ultralytics.__version__.split(".")[:2]) < (8, 4):
        log(f"WARNING: ultralytics {ultralytics.__version__} < 8.4 - close_mosaic may be skipped after re-planning")
    model = YOLO(BASE_MODEL)
    log(f"tag={TAG} seed={SEED} base={BASE_MODEL} device={device} budget={TRAIN_MAX_MIN}min "
        f"epochs {MIN_EPOCHS}..{MAX_EPOCHS} imgsz={IMGSZ} batch={BATCH}")

    t0 = time.time()
    st = State(t0)
    for ev, fn in make_callbacks(st).items():
        model.add_callback(ev, fn)
    write_config(st, MAX_EPOCHS, LR0, n_train=n_train, n_val=n_val)
    try:
        model.train(data=str(data_yaml), epochs=MAX_EPOCHS, imgsz=IMGSZ, batch=BATCH, seed=SEED,
                    deterministic=True, optimizer=OPTIMIZER, lr0=LR0, cos_lr=True, workers=WORKERS,
                    cache=CACHE, device=device, project=str(WORK_DIR), name=RUN_NAME, exist_ok=True,
                    plots=True, verbose=False)
    finally:
        st.train_f.close()
        st.val_f.close()
    train_seconds = round(time.time() - t0, 1)
    trainer = model.trainer
    log(f"training finished in {train_seconds / 60:.1f} min after {len(st.val_rows)} epochs ({st.stop_reason})")

    if len(st.val_rows) < MIN_EPOCHS:
        log(f"WARNING: only {len(st.val_rows)} epochs completed (< {MIN_EPOCHS})")
    best_src = Path(trainer.best)
    if not best_src.exists():
        raise SystemExit(f"best.pt not found at {best_src}")
    shutil.copyfile(best_src, WEIGHTS_DIR / "best.pt")  # already optimizer-stripped by final_eval
    if not (WEIGHTS_DIR / "baseline.pt").exists():
        raise SystemExit("baseline.pt was not written (training ended before epoch 3?)")

    actual_lr = LR0
    try:
        actual_lr = float(trainer.optimizer.param_groups[0].get("initial_lr", LR0))
    except Exception:
        pass
    conf, conf_m = select_conf(WEIGHTS_DIR / "best.pt", names, device)
    write_config(st, len(st.val_rows), actual_lr, conf, conf_m, train_seconds, final=True,
                 n_train=n_train, n_val=n_val)
    write_json(CARD, {
        "tag": TAG,
        "base_model": "yolo11s.pt (Ultralytics, COCO-pretrained)",
        "train_seconds": train_seconds,
        "best_epoch": st.best_epoch,
        "baseline_epoch": BASELINE_EPOCH,
        "epochs_completed": len(st.val_rows),
        "seed": SEED,
        "image_size": IMGSZ,
        "conf_threshold": conf,
        "classes": names,
        "files": [file_entry(WEIGHTS_DIR / "best.pt"), file_entry(WEIGHTS_DIR / "baseline.pt")],
        "created_utc": utc_now(),
    })
    plot_curves(st)
    log(f"done -> {RESULTS_DIR} (best epoch {st.best_epoch}, conf_threshold {conf})")


if __name__ == "__main__":
    main()
