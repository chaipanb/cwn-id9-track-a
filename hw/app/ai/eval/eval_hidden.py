#!/usr/bin/env python3
"""M3/C2 evaluation: validation locally, hidden images through the NGINX front door."""
from __future__ import annotations

import argparse
import base64
import concurrent.futures
import csv
import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

APP = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(APP / "ai" / "train"))
from common import (  # noqa: E402
    HW_DIR, RESULTS_DIR as TRAIN_DIR, TAG, answer_from_raw, utc_now,
)

SERVING_DIR = Path(os.environ.get("SERVING_DIR", str(HW_DIR / "results" / "serving"))).expanduser()
QUALITY_DIR = Path(os.environ.get("QUALITY_DIR", str(HW_DIR / "results" / "quality"))).expanduser()
HIDDEN_DIR = Path(os.environ.get("HIDDEN_EVAL_DIR", str(HW_DIR / "data" / "hidden_eval"))).expanduser()
URL = os.environ.get("EVAL_URL", "http://127.0.0.1:8080/predict")
CLUSTER = APP / "ai" / "serving" / "cluster.sh"
TIMEOUT = 60


def stamp() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def load_key() -> str:
    path = SERVING_DIR / "api_key.env"
    if not path.is_file():
        raise SystemExit(f"missing API key file: {path} (run cluster.sh start first)")
    for line in path.read_text().splitlines():
        if line.startswith("API_KEY="):
            value = line.split("=", 1)[1].strip()
            if value[:1] in ("'", '"') and value[-1:] == value[:1]:
                value = value[1:-1]
            return value
    raise SystemExit(f"API_KEY missing from {path}")


def load_hidden() -> tuple[list[str], dict[str, Path]]:
    manifest = HIDDEN_DIR / "manifest.csv"
    if not manifest.is_file():
        raise SystemExit(f"hidden evaluation manifest not found: {manifest}")
    paths = {p.stem: p for p in HIDDEN_DIR.iterdir() if p.is_file() and p.name != manifest.name}
    ids: list[str] = []
    seen: set[str] = set()
    with manifest.open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            item_id = row["id"].strip()
            if item_id in seen:
                raise SystemExit(f"duplicate id in manifest.csv: {item_id}")
            seen.add(item_id)
            path = paths.get(item_id)
            if path is None:
                raise SystemExit(f"hidden input missing for id {item_id}")
            expected = row.get("sha256", "").strip().lower()
            if expected and hashlib.sha256(path.read_bytes()).hexdigest() != expected:
                raise SystemExit(f"hidden input sha256 mismatch for id {item_id}")
            ids.append(item_id)
    if not ids:
        raise SystemExit("manifest.csv has no hidden inputs")
    nonce = os.environ.get("NONCE", "3j9y6xnf60ie")
    order = sorted(ids, key=lambda item_id: hashlib.sha256(f"{nonce}:{item_id}".encode()).hexdigest())
    return order, paths


def make_record(item_id: str, model_name: str, path: Path, key: str,
                conf_threshold: float, imgsz: int) -> dict:
    t_send = stamp()
    rec: dict[str, Any] = {
        "tag": TAG, "id": item_id, "model": model_name,
        "request_id": None, "x_upstream": None, "t_send": t_send, "t_recv": None,
        "status": 0, "raw": {"boxes": [], "conf_threshold": conf_threshold, "imgsz": imgsz},
        "answer": None, "error": None,
    }
    try:
        payload = json.dumps({
            "filename": path.name,
            "image_b64": base64.b64encode(path.read_bytes()).decode("ascii"),
        }).encode("utf-8")
        request = urllib.request.Request(URL, data=payload, method="POST", headers={
            "Authorization": f"Bearer {key}", "Content-Type": "application/json",
            "X-Attempt": "1", "Connection": "close",
        })
        try:
            response = urllib.request.urlopen(request, timeout=TIMEOUT)
        except urllib.error.HTTPError as response:
            pass  # Preserve headers and the HTTP status for non-200 results.
        with response:
            rec["request_id"] = response.headers.get("X-Request-Id")
            rec["x_upstream"] = response.headers.get("X-Upstream")
            rec["status"] = int(response.status)
            body = response.read()
        if rec["status"] != 200:
            rec["error"] = f"http_{rec['status']}"
        else:
            raw = json.loads(body)
            if not isinstance(raw, dict) or not isinstance(raw.get("boxes"), list):
                raise ValueError("response is not a raw boxes object")
            conf = float(raw["conf_threshold"])
            rec["raw"] = {"boxes": raw["boxes"], "conf_threshold": conf, "imgsz": int(raw["imgsz"])}
            rec["answer"] = answer_from_raw(raw["boxes"], conf)
    except Exception as exc:
        rec["error"] = f"{type(exc).__name__}: {str(exc)[:200]}"
        # For malformed successful HTTP bodies preserve status and NGINX headers,
        # but mark the answer null as the spec requires.
    finally:
        rec["t_recv"] = stamp()
    return rec


def write_round(model_name: str, output: Path, order: list[str], paths: dict[str, Path], key: str,
                conf_threshold: float, imgsz: int) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    # Four simultaneous independent requests, with no retry for failures.
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        futures = {item_id: pool.submit(make_record, item_id, model_name, paths[item_id], key,
                                        conf_threshold, imgsz) for item_id in order}
        with output.open("w", encoding="utf-8") as f:
            for item_id in order:
                f.write(json.dumps(futures[item_id].result(), ensure_ascii=False) + "\n")
                f.flush()
    print(f"[eval_hidden] wrote {len(order)} {model_name} rows to {output}", flush=True)


def cluster_start(mode: str, model: Path, baseline: Path) -> None:
    config = json.loads((TRAIN_DIR / "train-config.json").read_text(encoding="utf-8"))
    env = os.environ.copy()
    env.update({"RESULTS_DIR": str(SERVING_DIR), "MODEL_PATH": str(model),
                "BASELINE_MODEL_PATH": str(baseline),
                "CONF": str(config["conf_threshold"]), "IMGSZ": str(config["image_size"])})
    subprocess.run([str(CLUSTER), "start", mode], cwd=APP, env=env, check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skip-validation", action="store_true",
                        help="do not run existing M3 validation evaluator")
    args = parser.parse_args()
    order, paths = load_hidden()
    baseline = TRAIN_DIR / "weights" / "baseline.pt"
    trained = TRAIN_DIR / "weights" / "best.pt"
    if not baseline.is_file() or not trained.is_file():
        raise SystemExit(f"expected trained weights at {baseline} and {trained}")

    if not args.skip_validation:
        # Existing M3 evaluator writes results/train/val_predictions.jsonl including truth.
        subprocess.run([sys.executable, str(APP / "ai" / "train" / "eval_val.py")],
                       cwd=APP, env=os.environ.copy(), check=True)

    t0 = time.monotonic()
    try:
        cluster_start("baseline", baseline, baseline)
        key = load_key()
        config = json.loads((TRAIN_DIR / "train-config.json").read_text(encoding="utf-8"))
        conf_threshold, imgsz = float(config["conf_threshold"]), int(config["image_size"])
        write_round("baseline", QUALITY_DIR / "baseline_predictions.jsonl", order, paths, key,
                    conf_threshold, imgsz)
        cluster_start("c3", trained, baseline)
        write_round("trained", QUALITY_DIR / "predictions.jsonl", order, paths, key,
                    conf_threshold, imgsz)
    except Exception:
        subprocess.run([str(CLUSTER), "stop"], cwd=APP,
                       env={**os.environ, "RESULTS_DIR": str(SERVING_DIR)}, check=False)
        raise
    print(f"[eval_hidden] complete in {time.monotonic() - t0:.1f}s; c3 left running", flush=True)


if __name__ == "__main__":
    main()
