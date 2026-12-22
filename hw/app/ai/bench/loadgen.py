#!/usr/bin/env python3
"""SiteGate closed-loop load generator (track A, spec README "การวัด Serving").

It runs on the rented machine and always sends traffic through NGINX at http://127.0.0.1:8080.
It never calls an upstream (81xx/82xx) directly.

  loadgen.py run --config c1|c2|c3   steps N = 1,2,4,8,16,32,48,64,96,128,192,256. Each step is a 10 s
                                      warm-up plus 60 s of measurement. The run stops after 2 steps
                                      in a row fail the SLO (p95 <= 500 ms and error < 1%), or after
                                      the last step. Requests are appended to loadgen_raw.jsonl and
                                      summary.json is rebuilt.
  loadgen.py summarize                rebuilds summary.json from loadgen_raw.jsonl (plus failover_timeline.json)
  loadgen.py selftest                 runs offline against a fake NGINX on 127.0.0.1 and checks the
                                      ORDER, schema, nearest-rank and stop-rule logic

Rules that match hw_checker:
  * ORDER = sorted(ids, key=sha256(f"{nonce}:{id}")). Simulated user u sends its j-th request with ORDER[(u+j) % len].
  * request_id and x_upstream come only from the X-Request-Id / X-Upstream headers NGINX returns.
    When a header is missing the field is null. They are never generated here.
  * Every line has a tag. Times are UTC ISO 8601 with milliseconds. Errors stay in the file (no retries).
  * A request is counted when its t_start falls in [level_start + 10 s, level_start + 70 s).
    The p95 is nearest-rank xs[ceil(0.95*len) - 1] over requests that were counted and succeeded.

failover_test.py can reuse `run_level(...)`, `load_items(...)` and `build_summary(...)` from this module.
"""
from __future__ import annotations

import argparse
import base64
import csv
import hashlib
import http.client
import json
import os
import random
import socket
import sys
import tempfile
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

TAG = os.environ.get("STUDENT_TAG", "hw-9a-3j9y6x")
NONCE = os.environ.get("NONCE", "3j9y6xnf60ie")
HW_DIR = Path(os.environ.get("HW_DIR", str(Path.home() / "hw"))).expanduser()
SERVING_DIR = Path(os.environ.get("SERVING_DIR", str(HW_DIR / "results" / "serving"))).expanduser()
HIDDEN_DIR = Path(os.environ.get("HIDDEN_EVAL_DIR", str(HW_DIR / "data" / "hidden_eval"))).expanduser()
DEFAULT_URL = os.environ.get("SITEGATE_URL", "http://127.0.0.1:8080/predict")

LEVELS = ([1, 2] if os.environ.get("SMOKE") == "1" else [1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256])
WARMUP_S = int(os.environ.get("SMOKE_WARMUP_S", "1" if os.environ.get("SMOKE") == "1" else "10"))
MEASURE_S = int(os.environ.get("SMOKE_MEASURE_S", "2" if os.environ.get("SMOKE") == "1" else "60"))
TIMEOUT_S = 60
SLO = {"p95_latency_ms": 500, "error_rate_pct_lt": 1.0}
CONFIGS = ("c1", "c2", "c3")
FAILOVER_BINS = (("errors_0_30", 0, 30), ("errors_30_40", 30, 40), ("errors_40_90", 40, 90))
_EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)


# ---------------------------------------------------------------- time helpers
def ms_now() -> int:
    """Current UTC time as integer epoch milliseconds (floor). Every timestamp goes through this."""
    return time.time_ns() // 1_000_000


def iso_ms(ms: int) -> str:
    return (_EPOCH + timedelta(milliseconds=ms)).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def parse_ms(s: str) -> int:
    d = datetime.strptime(s.replace("Z", "+0000"), "%Y-%m-%dT%H:%M:%S.%f%z")
    return (d - _EPOCH) // timedelta(milliseconds=1)


# ---------------------------------------------------------------- items / ORDER
def order_ids(ids, nonce: str = NONCE):
    return sorted(ids, key=lambda i: hashlib.sha256(f"{nonce}:{i}".encode()).hexdigest())


def load_items(hidden_dir: Path = HIDDEN_DIR, nonce: str = NONCE, verify: bool = True):
    """Read hidden_eval/manifest.csv, then return (ORDER, {id: Path}). Each image file's stem equals its id."""
    hidden_dir = Path(hidden_dir)
    manifest = hidden_dir / "manifest.csv"
    if not manifest.is_file():
        raise SystemExit(f"manifest not found: {manifest}")
    with manifest.open(newline="") as f:
        rows = list(csv.DictReader(f))
    files = {p.stem: p for p in hidden_dir.iterdir() if p.is_file() and p.name != "manifest.csv"}
    paths, missing, bad = {}, [], []
    for r in rows:
        i = r["id"].strip()
        p = files.get(i) or (hidden_dir / i if (hidden_dir / i).is_file() else None)
        if p is None:
            missing.append(i)
            continue
        if verify and r.get("sha256"):
            if hashlib.sha256(p.read_bytes()).hexdigest() != r["sha256"].strip().lower():
                bad.append(i)
        paths[i] = p
    if missing or bad:
        raise SystemExit(f"hidden_eval mismatch: missing={missing[:5]} ({len(missing)}) sha256_bad={bad[:5]} ({len(bad)})")
    if len(paths) != len(rows):
        raise SystemExit("manifest.csv has duplicate ids")
    return order_ids(list(paths), nonce), paths


class Bodies:
    """Pre-encoded request bodies so each user thread only sends bytes."""

    def __init__(self, paths: dict, mode: str = "json"):
        self.mode, self.cache = mode, {}
        for i, p in paths.items():
            data = p.read_bytes()
            if mode == "json":
                body = json.dumps({"filename": p.name, "image_b64": base64.b64encode(data).decode()}).encode()
                ctype = "application/json"
            else:
                boundary = uuid.uuid4().hex
                body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{p.name}\"\r\n"
                        f"Content-Type: application/octet-stream\r\n\r\n").encode() + data + f"\r\n--{boundary}--\r\n".encode()
                ctype = f"multipart/form-data; boundary={boundary}"
            self.cache[i] = (body, ctype)

    def get(self, item_id):
        return self.cache[item_id]


def read_api_key(serving_dir: Path = SERVING_DIR) -> str:
    key = os.environ.get("AI_API_KEY") or os.environ.get("API_KEY")
    if key:
        return key
    env = Path(serving_dir) / "api_key.env"  # written by ai/serving/cluster.sh (B10)
    if env.is_file():
        for line in env.read_text().splitlines():
            if line.startswith("API_KEY="):
                v = line.split("=", 1)[1].strip()
                return v[1:-1] if v[:1] in "'\"" and v[-1:] == v[:1] else v
    raise SystemExit("API key not found: set AI_API_KEY or create api_key.env (cluster.sh start)")


def check_url(url: str):
    u = urlsplit(url)
    if u.scheme != "http" or u.hostname not in ("127.0.0.1", "localhost"):
        raise SystemExit(f"refusing non-loopback target {url!r}: loadgen must go through NGINX on 127.0.0.1")
    return u.hostname, u.port or 80, u.path or "/predict"


# ---------------------------------------------------------------- one request
def one_request(conn_box: list, host, port, path, body, ctype, key, timeout=TIMEOUT_S):
    """Send one POST on a keep-alive connection. Returns a timing/result dict."""
    rec = {"request_id": None, "x_upstream": None, "status": 0, "error": None, "t_first": None}
    t0 = ms_now()
    try:
        if conn_box[0] is None:
            conn_box[0] = http.client.HTTPConnection(host, port, timeout=timeout)
        conn = conn_box[0]
        conn.request("POST", path, body=body, headers={
            "Content-Type": ctype, "Authorization": f"Bearer {key}", "X-Attempt": "1", "Connection": "keep-alive"})
        resp = conn.getresponse()
        rec["t_first"] = ms_now()
        rec["request_id"] = resp.getheader("X-Request-Id")
        rec["x_upstream"] = resp.getheader("X-Upstream")
        rec["status"] = resp.status
        resp.read()
        if resp.getheader("Connection", "").lower() == "close" or resp.will_close:
            conn.close(); conn_box[0] = None
        if resp.status != 200:
            rec["error"] = f"http_{resp.status}"
    except (socket.timeout, TimeoutError):
        rec["status"], rec["error"] = 0, "timeout"
        _drop(conn_box)
    except (ConnectionError, OSError, http.client.HTTPException) as e:
        rec["status"], rec["error"] = 0, f"connect: {type(e).__name__}: {e}"[:200]
        _drop(conn_box)
    t1 = ms_now()
    if rec["error"] is None and t1 - t0 > timeout * 1000:
        rec["error"] = "timeout"  # finished, but slower than the 60 s client timeout
    rec["_t0"], rec["_t1"] = t0, t1
    return rec


def _drop(conn_box):
    try:
        if conn_box[0] is not None:
            conn_box[0].close()
    finally:
        conn_box[0] = None


# ---------------------------------------------------------------- one level (closed loop)
class RawWriter:
    def __init__(self, path: Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.Lock()
        self.f = self.path.open("a", buffering=1)

    def write(self, rec: dict):
        line = json.dumps(rec, ensure_ascii=False)
        with self.lock:
            self.f.write(line + "\n")

    def close(self):
        self.f.close()


def run_level(*, config, n, run, duration_s, order, bodies, key, writer, url=DEFAULT_URL,
              level_start_ms=None, timeout=TIMEOUT_S, on_tick=None):
    """N closed-loop users with 0 think time. A user starts no new request at or after level_start + duration_s.
    Returns the list of records written."""
    host, port, path = check_url(url)
    level_start = level_start_ms if level_start_ms is not None else ms_now()
    stop_at = level_start + int(duration_s * 1000)
    out, out_lock = [], threading.Lock()
    L = len(order)

    def user(u):
        box, j = [None], 0
        while ms_now() < stop_at:
            item = order[(u + j) % L]
            body, ctype = bodies.get(item)
            r = one_request(box, host, port, path, body, ctype, key, timeout)
            rec = {
                "tag": TAG, "config": config, "n": n, "run": run, "user": u, "item_id": item,
                "level_start": iso_ms(level_start), "t_start": iso_ms(r["_t0"]),
                "t_first": iso_ms(r["t_first"]) if r["t_first"] is not None else None,
                "t_end": iso_ms(r["_t1"]), "latency_ms": r["_t1"] - r["_t0"],
                "status": r["status"], "request_id": r["request_id"], "x_upstream": r["x_upstream"],
                "error": r["error"],
            }
            writer.write(rec)
            with out_lock:
                out.append(rec)
            j += 1
        _drop(box)

    threads = [threading.Thread(target=user, args=(u,), daemon=True, name=f"user-{u}") for u in range(n)]
    for t in threads:
        t.start()
    while any(t.is_alive() for t in threads):
        time.sleep(0.5)
        if on_tick:
            on_tick(out)
    return out


# ---------------------------------------------------------------- statistics (same definitions as hw_checker)
def nearest_rank(xs, q_pct: int):
    """p(q) = xs[ceil(q*len) - 1] on sorted xs. q_pct is an integer percent, so this is exact integer math."""
    if not xs:
        return None
    xs = sorted(xs)
    k = -(-q_pct * len(xs) // 100)  # ceil(q_pct*len/100)
    return xs[max(k, 1) - 1]


def _is_error(r):
    return r.get("error") is not None or r.get("status") != 200


def level_stats(recs, warmup_s=WARMUP_S, measure_s=MEASURE_S, slo=SLO):
    if not recs:
        return None
    ls = parse_ms(recs[0]["level_start"])
    lo, hi = ls + warmup_s * 1000, ls + (warmup_s + measure_s) * 1000
    counted = [r for r in recs if lo <= parse_ms(r["t_start"]) < hi]
    ok = [r for r in counted if not _is_error(r)]
    lat = [parse_ms(r["t_end"]) - parse_ms(r["t_start"]) for r in ok]
    errors = len(counted) - len(ok)
    err_pct = (errors / len(counted) * 100.0) if counted else 100.0
    p95 = nearest_rank(lat, 95)
    passed = bool(counted) and p95 is not None and p95 <= slo["p95_latency_ms"] and err_pct < slo["error_rate_pct_lt"]
    return {
        "n": recs[0]["n"], "run": recs[0]["run"], "requests": len(counted), "errors": errors,
        "error_rate_pct": round(err_pct, 4), "p95_ms": p95,
        "throughput_rps": round(len(ok) / measure_s, 4), "pass": passed,
    }


def read_raw(path: Path):
    recs = []
    p = Path(path)
    if p.is_file():
        with p.open() as f:
            for ln in f:
                ln = ln.strip()
                if ln:
                    recs.append(json.loads(ln))
    return recs


def failover_stats(recs, timeline):
    t0 = parse_ms(timeline["t0_utc"])
    stop = parse_ms(timeline["stop_utc"]) if timeline.get("stop_utc") else t0 + 30_000
    out = {"n_users": timeline.get("n_users"), **{k: 0 for k, _, _ in FAILOVER_BINS}, "requests": 0}
    for r in recs:
        rel = parse_ms(r["t_start"]) - t0
        if rel < 0 or rel >= 90_000:
            continue
        out["requests"] += 1
        if not _is_error(r):
            continue
        end = parse_ms(r["t_end"]) if r.get("t_end") else None
        if rel < 30_000 and (end is None or end > stop):
            key = "errors_30_40"  # started before the stop but was still in flight when the upstream died
        else:
            key = next(k for k, a, b in FAILOVER_BINS if a * 1000 <= rel < b * 1000)
        out[key] += 1
    out["pass"] = out["errors_40_90"] == 0
    return out


def build_summary(raw_path: Path, timeline_path: Path | None = None, warmup_s=WARMUP_S, measure_s=MEASURE_S):
    recs = read_raw(raw_path)
    groups = {}
    for r in recs:
        groups.setdefault((r["config"], r["n"], r["run"]), []).append(r)
    summary = {"tag": TAG, "slo": dict(SLO), "percentile": "nearest-rank xs[ceil(q*len)-1]",
               "window_s": {"warmup": warmup_s, "measure": measure_s}}
    for c in CONFIGS:
        levels = [level_stats(groups[k], warmup_s, measure_s) for k in sorted(k for k in groups if k[0] == c)]
        levels.sort(key=lambda s: (LEVELS.index(s["n"]) if s["n"] in LEVELS else s["n"], s["run"]))
        first = [s for s in levels if s["run"] == 1]  # hw_checker uses the first run of each level
        summary[c] = {"capacity": max([s["n"] for s in first if s["pass"]], default=0), "levels": levels}
    fo = [r for r in recs if r["config"] == "failover"]
    if fo and timeline_path and Path(timeline_path).is_file():
        timeline = json.loads(Path(timeline_path).read_text())
        first_run = min(r["run"] for r in fo)
        summary["failover"] = failover_stats([r for r in fo if r["run"] == first_run], timeline)
    return summary


def write_summary(serving_dir: Path, warmup_s=WARMUP_S, measure_s=MEASURE_S):
    serving_dir = Path(serving_dir)
    s = build_summary(serving_dir / "loadgen_raw.jsonl", serving_dir / "failover_timeline.json", warmup_s, measure_s)
    tmp = serving_dir / "summary.json.tmp"
    tmp.write_text(json.dumps(s, indent=2, ensure_ascii=False) + "\n")
    tmp.replace(serving_dir / "summary.json")
    return s


# ---------------------------------------------------------------- capacity sweep
def next_run(raw_path, config, n):
    runs = [r["run"] for r in read_raw(raw_path) if r["config"] == config and r["n"] == n]
    return max(runs, default=0) + 1


def sweep(config, *, serving_dir=SERVING_DIR, hidden_dir=HIDDEN_DIR, url=DEFAULT_URL, levels=LEVELS,
          warmup_s=WARMUP_S, measure_s=MEASURE_S, body_mode="json", key=None, log=print):
    serving_dir = Path(serving_dir)
    raw_path = serving_dir / "loadgen_raw.jsonl"
    order, paths = load_items(hidden_dir)
    bodies = Bodies(paths, body_mode)
    key = key or read_api_key(serving_dir)
    writer = RawWriter(raw_path)
    fails_in_row, results = 0, []
    try:
        for n in levels:
            run = next_run(raw_path, config, n)
            log(f"[loadgen] {config} N={n} run={run}: warm-up {warmup_s}s + measure {measure_s}s")
            recs = run_level(config=config, n=n, run=run, duration_s=warmup_s + measure_s, order=order,
                             bodies=bodies, key=key, writer=writer, url=url)
            st = level_stats(recs, warmup_s, measure_s)
            results.append(st)
            log(f"[loadgen] {config} N={n}: requests={st['requests']} p95={st['p95_ms']}ms "
                f"err={st['error_rate_pct']:.3f}% rps={st['throughput_rps']:.2f} pass={st['pass']}")
            fails_in_row = 0 if st["pass"] else fails_in_row + 1
            if fails_in_row >= 2:
                log(f"[loadgen] {config}: stop rule hit (2 consecutive SLO failures) after N={n}")
                break
    finally:
        writer.close()
    s = write_summary(serving_dir, warmup_s, measure_s)
    log(f"[loadgen] {config}: capacity={s[config]['capacity']} -> {serving_dir / 'summary.json'}")
    return results


# ---------------------------------------------------------------- self test (offline, loopback only)
def selftest():
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    state = {"lat": 0.02, "fail": 0.0, "seen": []}

    class H(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *a):
            pass

        def do_POST(self):
            n = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(n))
            assert self.headers["Authorization"] == "Bearer k"
            time.sleep(state["lat"])
            rid = uuid.uuid4().hex
            state["seen"].append((rid, body["filename"]))
            code = 500 if random.random() < state["fail"] else 200
            out = json.dumps({"boxes": [], "conf_threshold": 0.25, "imgsz": 640}).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(out)))
            self.send_header("X-Request-Id", rid)
            self.send_header("X-Upstream", random.choice(["127.0.0.1:8101", "127.0.0.1:8201"]))
            self.end_headers()
            self.wfile.write(out)

    # nearest-rank examples from the spec
    assert nearest_rank(list(range(1, 21)), 95) == 19 and nearest_rank(list(range(1, 21)), 5) == 1
    assert nearest_rank([7], 95) == 7 and nearest_rank(list(range(1, 101)), 95) == 95
    assert iso_ms(parse_ms("2026-12-20T08:15:30.123Z")) == "2026-12-20T08:15:30.123Z"
    try:
        check_url("http://10.0.0.1:8080/predict"); raise AssertionError("non-loopback accepted")
    except SystemExit:
        pass

    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_address[1]}/predict"
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        hid, sdir = td / "hidden_eval", td / "serving"
        hid.mkdir(); sdir.mkdir()
        ids = [uuid.uuid4().hex[:8] for _ in range(7)]
        with (hid / "manifest.csv").open("w", newline="") as f:
            w = csv.writer(f); w.writerow(["id", "sha256"])
            for i in ids:
                data = os.urandom(64)
                (hid / f"{i}.jpg").write_bytes(data)
                w.writerow([i, hashlib.sha256(data).hexdigest()])
        order, _ = load_items(hid)
        assert order == sorted(ids, key=lambda i: hashlib.sha256(f"{NONCE}:{i}".encode()).hexdigest())

        quiet = lambda *a: None
        # fast server: all levels pass
        res = sweep("c2", serving_dir=sdir, hidden_dir=hid, url=url, levels=[1, 2, 4], warmup_s=1, measure_s=2, key="k", log=quiet)
        assert [r["pass"] for r in res] == [True, True, True], res
        # slow server: two failures in a row stop the sweep before the third level
        state["lat"] = 0.6
        res = sweep("c1", serving_dir=sdir, hidden_dir=hid, url=url, levels=[1, 2, 4], warmup_s=1, measure_s=2, key="k", log=quiet)
        assert len(res) == 2 and not any(r["pass"] for r in res), res
        # errors: 100% 500s fail on error rate, and the records are kept
        state["lat"], state["fail"] = 0.01, 1.0
        res = sweep("c3", serving_dir=sdir, hidden_dir=hid, url=url, levels=[1, 2], warmup_s=1, measure_s=1, key="k", log=quiet)
        assert all(r["error_rate_pct"] == 100.0 and not r["pass"] for r in res)
        # second run of an existing level is recorded as run=2; capacity still comes from run 1
        state["fail"] = 0.0
        sweep("c2", serving_dir=sdir, hidden_dir=hid, url=url, levels=[1], warmup_s=1, measure_s=1, key="k", log=quiet)

        raw = read_raw(sdir / "loadgen_raw.jsonl")
        keys = {"tag", "config", "n", "run", "user", "item_id", "level_start", "t_start", "t_first", "t_end",
                "status", "request_id", "x_upstream", "error"}
        assert all(keys <= set(r) and r["tag"] == TAG for r in raw)
        rids = {rid for rid, _ in state["seen"]}
        assert all(r["request_id"] in rids for r in raw), "request_id must come from the response header"
        assert len({r["request_id"] for r in raw}) == len(raw)
        # ORDER[(u+j) % len]
        for (c, n, run, u) in {(r["config"], r["n"], r["run"], r["user"]) for r in raw}:
            seq = [r["item_id"] for r in raw if (r["config"], r["n"], r["run"], r["user"]) == (c, n, run, u)]
            assert seq == [order[(u + j) % len(order)] for j in range(len(seq))], (c, n, u)
        s = json.loads((sdir / "summary.json").read_text())
        assert s["c2"]["capacity"] == 4 and s["c1"]["capacity"] == 0 and s["c3"]["capacity"] == 0, s
        assert any(l["run"] == 2 for l in s["c2"]["levels"])
        # connection refused -> status 0, request_id null, line kept
        dead = RawWriter(sdir / "dead.jsonl")
        recs = run_level(config="c1", n=1, run=1, duration_s=0.3, order=order, bodies=Bodies(load_items(hid)[1]),
                         key="k", writer=dead, url="http://127.0.0.1:9/predict")
        dead.close()
        assert recs and all(r["status"] == 0 and r["request_id"] is None and r["error"] for r in recs)
        # failover binning
        t0 = parse_ms("2026-12-20T08:00:00.000Z")
        mk = lambda ts, te, err: {"t_start": iso_ms(t0 + ts), "t_end": iso_ms(t0 + te), "status": 502 if err else 200, "error": "x" if err else None}
        fs = failover_stats([mk(1000, 1100, True), mk(29_500, 31_000, True), mk(35_000, 35_100, True), mk(50_000, 50_100, False)],
                            {"t0_utc": iso_ms(t0), "stop_utc": iso_ms(t0 + 30_000), "n_users": 8})
        assert (fs["errors_0_30"], fs["errors_30_40"], fs["errors_40_90"], fs["pass"]) == (1, 2, 0, True), fs
    srv.shutdown()
    print(f"selftest OK ({len(raw)} raw lines checked)")


# ---------------------------------------------------------------- CLI
def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="capacity sweep for one config")
    r.add_argument("--config", required=True, choices=CONFIGS)
    r.add_argument("--url", default=DEFAULT_URL)
    r.add_argument("--serving-dir", default=str(SERVING_DIR))
    r.add_argument("--hidden-dir", default=str(HIDDEN_DIR))
    r.add_argument("--body", choices=("json", "multipart"), default="json")
    r.add_argument("--levels", default=",".join(map(str, LEVELS)), help="override only for dry runs")
    s = sub.add_parser("summarize", help="rebuild summary.json from loadgen_raw.jsonl")
    s.add_argument("--serving-dir", default=str(SERVING_DIR))
    sub.add_parser("selftest", help="offline self test against a fake NGINX on 127.0.0.1")
    a = ap.parse_args(argv)

    if a.cmd == "selftest":
        selftest()
    elif a.cmd == "summarize":
        print(json.dumps(write_summary(Path(a.serving_dir)), indent=2))
    else:
        levels = [int(x) for x in a.levels.split(",") if x.strip()]
        if levels != LEVELS:
            print(f"[loadgen] WARNING: non-standard levels {levels} (the official protocol uses {LEVELS})", file=sys.stderr)
        sweep(a.config, serving_dir=Path(a.serving_dir), hidden_dir=Path(a.hidden_dir), url=a.url,
              levels=levels, body_mode=a.body)


if __name__ == "__main__":
    main()
