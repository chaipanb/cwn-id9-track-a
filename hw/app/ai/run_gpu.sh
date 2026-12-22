#!/usr/bin/env bash
# One continuous, phase-marked GPU run for SiteGate. Run from this checkout on the rented host.
set -Eeuo pipefail
umask 077

APP_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
HW_DIR=${HW_DIR:-$HOME/hw}
RESULTS_DIR=${RESULTS_DIR:-$HW_DIR/results/train}
SERVING_DIR=${SERVING_DIR:-$HW_DIR/results/serving}
QUALITY_DIR=${QUALITY_DIR:-$HW_DIR/results/quality}
HIDDEN_EVAL_DIR=${HIDDEN_EVAL_DIR:-$HW_DIR/data/hidden_eval}
PHASE_FILE=${PHASE_FILE:-$HW_DIR/PHASE}
EVIDENCE_DIR=${EVIDENCE_DIR:-$HOME/evidence}
FRAME_DIR=$EVIDENCE_DIR/evidence/live/timelapse/frames
TAG=${STUDENT_TAG:-hw-9a-3j9y6x}
NONCE=${NONCE:-3j9y6xnf60ie}
export HW_DIR RESULTS_DIR SERVING_DIR QUALITY_DIR HIDDEN_EVAL_DIR STUDENT_TAG=$TAG NONCE
DATA_DIR=${DATA_DIR:-$HW_DIR/data/construction-site-safety-28}
export DATA_DIR
if [[ ${SMOKE:-0} == 1 ]]; then
  export SMOKE_NGINX_PORT=${SMOKE_NGINX_PORT:-18080}
  export EVAL_URL="http://127.0.0.1:$SMOKE_NGINX_PORT/predict"
  export SITEGATE_URL="$EVAL_URL"
fi

phase() { mkdir -p "$(dirname "$PHASE_FILE")"; printf '%s\n' "$1" > "$PHASE_FILE"; printf '\n===== phase: %s (%s UTC) =====\n' "$1" "$(date -u +%FT%TZ)"; }
need() { command -v "$1" >/dev/null 2>&1 || { echo "missing required command: $1" >&2; exit 1; }; }
ensure_file() { [[ -s $1 ]] || { echo "required output missing or empty: $1" >&2; exit 1; }; }
complete_train() { [[ -s $RESULTS_DIR/train-log.csv && -s $RESULTS_DIR/val-log.csv && -s $RESULTS_DIR/train-config.json && -s $RESULTS_DIR/model-card.json && -s $RESULTS_DIR/weights/best.pt && -s $RESULTS_DIR/weights/baseline.pt ]]; }

check_prerequisites() {
  local errors=0 gpu_count free_kb disk_path
  need python3
  need nvidia-smi
  gpu_count=$(nvidia-smi -L 2>/dev/null | awk '/^GPU [0-9]+:/{n++} END{print n+0}')
  [[ $gpu_count -ge 2 ]] || { echo "expected at least 2 GPUs, found $gpu_count" >&2; errors=1; }
  if ! pgrep -af '[r]ecorder.py' >/dev/null; then echo 'recorder.py is not running' >&2; errors=1; fi
  [[ -s "$HIDDEN_EVAL_DIR/manifest.csv" ]] || { echo "missing hidden_eval manifest: $HIDDEN_EVAL_DIR/manifest.csv" >&2; errors=1; }
  [[ -n ${ROBOFLOW_API_KEY:-} ]] || { echo 'ROBOFLOW_API_KEY is not set' >&2; errors=1; }
  disk_path=$HW_DIR
  while [[ ! -d $disk_path && $disk_path != / ]]; do disk_path=$(dirname "$disk_path"); done
  free_kb=$(df -Pk "$disk_path" | awk 'NR==2 {print $4}')
  (( free_kb >= 40 * 1024 * 1024 )) || { echo "need >=40 GB free disk under $HW_DIR (found $((free_kb/1024/1024)) GB)" >&2; errors=1; }
  (( errors == 0 )) || return 1
  echo "prerequisites OK: GPUs=$gpu_count recorder=running hidden_eval=present free_disk=$((free_kb/1024/1024))GB"
}

if [[ ${1:-} == --check ]]; then
  check_prerequisites
  exit $?
elif [[ $# -gt 0 ]]; then
  echo "usage: $0 [--check]" >&2; exit 2
fi

if [[ ${SMOKE:-0} != 1 ]]; then
  need nvidia-smi
  GPU_COUNT=$(nvidia-smi -L 2>/dev/null | awk '/^GPU [0-9]+:/{n++} END{print n+0}')
  [[ $GPU_COUNT -ge 2 ]] || { echo "expected at least 2 GPUs, found $GPU_COUNT" >&2; exit 1; }
  python3 - <<'PY'
import torch
assert torch.cuda.is_available() and torch.cuda.device_count() >= 2, "expected two visible CUDA GPUs"
print("CUDA ready:", torch.cuda.device_count(), "GPUs")
PY
fi

mkdir -p "$HW_DIR" "$RESULTS_DIR" "$SERVING_DIR" "$QUALITY_DIR" "$FRAME_DIR"
if [[ ${SMOKE:-0} == 1 ]]; then
  "$APP_DIR/ai/serving/cluster.sh" stop >/dev/null 2>&1 || true
  python3 - "$SERVING_DIR" "$QUALITY_DIR" "$HIDDEN_EVAL_DIR" <<'PY'
import sys
from pathlib import Path
for raw in sys.argv[1:]:
    d=Path(raw); d.mkdir(parents=True, exist_ok=True)
    for p in d.iterdir():
        if p.is_file(): p.unlink()
        elif p.is_dir():
            import shutil; shutil.rmtree(p)
PY
fi

START_EPOCH=$(date +%s)
echo "SiteGate run: tag=$TAG nonce=$NONCE app=$APP_DIR hw=$HW_DIR"

phase setup
if [[ ${SMOKE:-0} == 1 || ! -s "$RESULTS_DIR/split.json" ]]; then
  need python3
  if [[ ${SMOKE:-0} == 1 ]]; then
    python3 -m pip install --disable-pip-version-check fastapi uvicorn
  else
    need pip
    # CUDA image supplies torch. Install only task/runtime packages and retain its CUDA build.
    python3 -m pip install --disable-pip-version-check -U ultralytics roboflow pyyaml matplotlib fastapi uvicorn
  fi
  if [[ ${SMOKE:-0} != 1 ]]; then python3 - <<'PY'
import torch
assert torch.cuda.is_available() and torch.cuda.device_count() >= 2, "expected two visible CUDA GPUs"
print("CUDA ready:", torch.cuda.device_count(), "GPUs")
PY
  : "${ROBOFLOW_API_KEY:?export ROBOFLOW_API_KEY before running setup}"; fi
  python3 "$APP_DIR/ai/train/prepare_data.py"
fi
if [[ ${SMOKE:-0} == 1 && ! -s "$HIDDEN_EVAL_DIR/manifest.csv" ]]; then
  mkdir -p "$HIDDEN_EVAL_DIR"
  python3 - "$DATA_DIR" "$HIDDEN_EVAL_DIR" <<'PY'
import csv,hashlib,shutil,sys
from pathlib import Path
src,out=Path(sys.argv[1])/'train/images',Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
imgs=sorted(src.glob('*'))
with (out/'manifest.csv').open('w',newline='') as f:
 w=csv.writer(f); w.writerow(['id','sha256'])
 for i in range(10):
  p=imgs[i%len(imgs)]; data=p.read_bytes(); name=f'hidden_{i:02d}.jpg'; (out/name).write_bytes(data); w.writerow([Path(name).stem,hashlib.sha256(data).hexdigest()])
PY
fi
ensure_file "$RESULTS_DIR/split.json"

phase train
if [[ ${SMOKE:-0} == 1 ]] || ! complete_train; then
  TRAIN_MAX_MIN=${TRAIN_MAX_MIN:-20} python3 "$APP_DIR/ai/train/train.py"
fi
complete_train || { echo 'training outputs incomplete' >&2; exit 1; }

phase eval
if [[ ! -s "$RESULTS_DIR/val_predictions.jsonl" || ! -s "$QUALITY_DIR/baseline_predictions.jsonl" || ! -s "$QUALITY_DIR/predictions.jsonl" ]]; then
  python3 "$APP_DIR/ai/eval/eval_hidden.py"
fi
ensure_file "$RESULTS_DIR/val_predictions.jsonl"
ensure_file "$QUALITY_DIR/baseline_predictions.jsonl"
ensure_file "$QUALITY_DIR/predictions.jsonl"

# C1: launch the full two-GPU serving layout. If an operator supplies the local-web
# integration command, run it here (it must send the first ten ORDER items via the app).
phase serve
if [[ ! -s "$SERVING_DIR/cluster.state" ]] || ! "$APP_DIR/ai/serving/cluster.sh" status >/dev/null 2>&1; then
  cfg=$(cat "$RESULTS_DIR/train-config.json")
  export MODEL_PATH="$RESULTS_DIR/weights/best.pt" BASELINE_MODEL_PATH="$RESULTS_DIR/weights/baseline.pt"
  export CONF=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["conf_threshold"])' <<<"$cfg")
  export IMGSZ=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["image_size"])' <<<"$cfg")
  "$APP_DIR/ai/serving/cluster.sh" start c3
fi
if [[ -n ${C1_COMMAND:-} ]]; then bash -lc "$C1_COMMAND"; else echo 'C1 web submission: set C1_COMMAND to the prepared local-web/tunnel command; cluster is ready.'; fi

# C2 hidden quality is complete above; record the phase again for the C2 boundary.
phase eval

phase load
if ! python3 - "$SERVING_DIR/loadgen_raw.jsonl" <<'PY'
import json,sys
p=sys.argv[1]
try: rows=[json.loads(x) for x in open(p)]
except FileNotFoundError: rows=[]
raise SystemExit(0 if all(any(r.get('config')==c for r in rows) for c in ('c1','c2','c3')) else 1)
PY
then
  # Never overwrite measurements from an earlier partial invocation; loadgen assigns run numbers.
  for config in c1 c2 c3; do
    has=$(python3 - "$SERVING_DIR/loadgen_raw.jsonl" "$config" <<'PY'
import json,sys
try: print(any(json.loads(x).get('config')==sys.argv[2] for x in open(sys.argv[1])))
except FileNotFoundError: print(False)
PY
)
    if [[ $has != True ]]; then
      cfg=$(cat "$RESULTS_DIR/train-config.json")
      export MODEL_PATH="$RESULTS_DIR/weights/best.pt" BASELINE_MODEL_PATH="$RESULTS_DIR/weights/baseline.pt"
      export CONF=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["conf_threshold"])' <<<"$cfg")
      export IMGSZ=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["image_size"])' <<<"$cfg")
      "$APP_DIR/ai/serving/cluster.sh" start "$config"
      python3 "$APP_DIR/ai/bench/loadgen.py" run --config "$config" --serving-dir "$SERVING_DIR" --hidden-dir "$HIDDEN_EVAL_DIR"
    fi
  done
fi
python3 "$APP_DIR/ai/bench/loadgen.py" summarize --serving-dir "$SERVING_DIR"

phase failover
if [[ ! -s "$SERVING_DIR/failover_timeline.json" ]]; then
  cfg=$(cat "$RESULTS_DIR/train-config.json")
  export MODEL_PATH="$RESULTS_DIR/weights/best.pt" BASELINE_MODEL_PATH="$RESULTS_DIR/weights/baseline.pt"
  export CONF=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["conf_threshold"])' <<<"$cfg")
  export IMGSZ=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["image_size"])' <<<"$cfg")
  "$APP_DIR/ai/serving/cluster.sh" start c3
  python3 "$APP_DIR/ai/bench/failover_test.py" --app-dir "$APP_DIR" --serving-dir "$SERVING_DIR" --hidden-dir "$HIDDEN_EVAL_DIR"
fi

phase teardown
if command -v ffmpeg >/dev/null 2>&1; then
  for kind in train eval; do
    if compgen -G "$FRAME_DIR/${kind}_*.jpg" >/dev/null; then
      (cd "$FRAME_DIR" && ffmpeg -hide_banner -loglevel error -y -framerate 1 -start_number 1 -i "${kind}_%04d.jpg" -vf 'scale=1280:-2' -c:v libx264 -crf 32 -preset slow -pix_fmt yuv420p "../${kind}.mp4")
    fi
  done
else echo 'ffmpeg missing; install it before teardown to create timelapse videos.'; fi
"$APP_DIR/ai/serving/cluster.sh" stop || true
END_EPOCH=$(date +%s)
ELAPSED=$((END_EPOCH - START_EPOCH))
printf '\nCost-saving summary: elapsed=%dm%02ds; training=%s; eval=%s; serving stopped; instance must now be destroyed in Vast.ai.\n' \
  "$((ELAPSED / 60))" "$((ELAPSED % 60))" \
  "$(test -s "$RESULTS_DIR/weights/best.pt" && echo complete || echo incomplete)" \
  "$(test -s "$QUALITY_DIR/predictions.jsonl" && echo complete || echo incomplete)"
