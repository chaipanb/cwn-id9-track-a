#!/usr/bin/env python3
"""Run the official 90 s, 8-user GPU-1 failover measurement through NGINX."""
import argparse
import json
import os
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import loadgen  # noqa: E402


def stamp():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--app-dir", required=True, type=Path)
    p.add_argument("--serving-dir", type=Path, default=loadgen.SERVING_DIR)
    p.add_argument("--hidden-dir", type=Path, default=loadgen.HIDDEN_DIR)
    a = p.parse_args()
    cluster = a.app_dir / "ai/serving/cluster.sh"
    order, paths = loadgen.load_items(a.hidden_dir)
    bodies = loadgen.Bodies(paths)
    key = loadgen.read_api_key(a.serving_dir)
    raw = a.serving_dir / "loadgen_raw.jsonl"
    run = max((r["run"] for r in loadgen.read_raw(raw) if r["config"] == "failover"), default=0) + 1
    smoke = os.environ.get("SMOKE") == "1"
    timeline = {"tag": loadgen.TAG, "t0_utc": stamp(), "stop_utc": None,
                "restart_utc": None, "stopped_upstreams": ["127.0.0.1:8201", "127.0.0.1:8202",
                "127.0.0.1:8203", "127.0.0.1:8204"], "n_users": 2 if smoke else 8}
    errors = []
    duration_s, stop_after_s, restart_after_s = (9, 3, 1) if smoke else (90, 30, 10)

    def disruption():
        time.sleep(stop_after_s)
        try:
            subprocess.run([str(cluster), "kill-gpu1"], check=True)
            timeline["stop_utc"] = stamp()
            time.sleep(restart_after_s)
            env = {**os.environ, "RESULTS_DIR": str(a.serving_dir)}
            subprocess.run([str(cluster), "start", "c3"], env=env, check=True)
            timeline["restart_utc"] = stamp()
        except Exception as exc:  # re-raised after the measurements have flushed
            errors.append(exc)

    thread = threading.Thread(target=disruption, daemon=True)
    writer = loadgen.RawWriter(raw)
    start_ms = loadgen.ms_now()
    timeline["t0_utc"] = loadgen.iso_ms(start_ms)
    thread.start()
    try:
        loadgen.run_level(config="failover", n=2 if smoke else 8, run=run, duration_s=duration_s, order=order,
                          bodies=bodies, key=key, writer=writer, level_start_ms=start_ms)
    finally:
        writer.close()
        thread.join()
    if errors:
        raise errors[0]
    a.serving_dir.mkdir(parents=True, exist_ok=True)
    tmp = a.serving_dir / "failover_timeline.json.tmp"
    tmp.write_text(json.dumps(timeline, indent=2) + "\n")
    tmp.replace(a.serving_dir / "failover_timeline.json")
    loadgen.write_summary(a.serving_dir)
    print("failover complete:", json.dumps(timeline))


if __name__ == "__main__":
    main()
