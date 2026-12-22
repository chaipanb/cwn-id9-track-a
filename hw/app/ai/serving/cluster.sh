#!/usr/bin/env bash
# Manage the local GPU inference cluster and its NGINX front door.
# Usage: cluster.sh start c1|c2|c3|baseline | stop | kill-gpu1 | status
set -Eeuo pipefail

HERE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
APP=$(cd -- "$HERE/../.." && pwd)
RESULTS=${SERVING_DIR:-${RESULTS_DIR:-/root/hw/results/serving}}
LOG_DIR=$RESULTS
KEY_ENV=$RESULTS/api_key.env
KEY_MAP=$RESULTS/api_key.conf
NGINX_PID=$RESULTS/nginx.pid
STATE=$RESULTS/cluster.state
READY_TIMEOUT=${READY_TIMEOUT:-$([[ ${SMOKE:-0} == 1 ]] && echo 60 || echo 600)}
LISTEN_PORT=${SMOKE_NGINX_PORT:-8080}
PYTHON=${PYTHON:-python3}
CURL=${CURL:-curl}

say() { printf '[cluster] %s\n' "$*"; }
die() { printf '[cluster] ERROR: %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "required command not found: $1"; }
http_code() { "$CURL" -sS -o /dev/null --max-time 2 -w '%{http_code}' "http://127.0.0.1:$1/health" 2>/dev/null || true; }
ports_for() {
  case "$1" in
    c1|c2|baseline) echo 8101;;
    c3) [[ ${SMOKE:-0} == 1 ]] && echo '8101 8201' || echo '8101 8102 8103 8104 8201 8202 8203 8204';;
  esac
}

write_nginx_config() {
  local mode=$1 dest=$2 upstream
  if [[ $mode == c1 || $mode == baseline ]]; then upstream='server 127.0.0.1:8101;';
  elif [[ $mode == c2 ]]; then upstream='server 127.0.0.1:8101;';
  elif [[ ${SMOKE:-0} == 1 ]]; then upstream=$'server 127.0.0.1:8101;\n        server 127.0.0.1:8201;';
  else upstream=$'server 127.0.0.1:8101;\n        server 127.0.0.1:8102;\n        server 127.0.0.1:8103;\n        server 127.0.0.1:8104;\n        server 127.0.0.1:8201;\n        server 127.0.0.1:8202;\n        server 127.0.0.1:8203;\n        server 127.0.0.1:8204;'; fi
  cat > "$dest" <<EOF
pid $NGINX_PID;
error_log $RESULTS/nginx_error.log warn;
events { worker_connections 4096; }
http {
  map_hash_bucket_size 128;
  include $KEY_MAP;
  log_format hw '\$request_id|\$msec|\$upstream_addr|\$upstream_response_time|\$request_time|\$status|\$request_method|\$uri|hw-9a-3j9y6x';
  access_log $RESULTS/nginx_access.log hw;
  client_max_body_size 32m;
  upstream sitegate { least_conn; $upstream }
  server {
    listen 127.0.0.1:$LISTEN_PORT;
    location / {
      if (\$sitegate_api_key_ok = 0) { return 401; }
      proxy_pass http://sitegate;
      proxy_http_version 1.1;
      proxy_set_header Connection '';
      proxy_set_header Host \$host;
      proxy_set_header X-Request-Id \$request_id;
      add_header X-Request-Id \$request_id always;
      add_header X-Upstream \$upstream_addr always;
    }
  }
}
EOF
}

ensure_key() {
  mkdir -p "$RESULTS"
  chmod 700 "$RESULTS"
  if [[ ! -s "$KEY_ENV" ]]; then
    local key
    key=$($PYTHON -c 'import secrets; print(secrets.token_urlsafe(32))')
    (umask 077; printf 'API_KEY=%q\n' "$key" > "$KEY_ENV")
  fi
  chmod 600 "$KEY_ENV"
  # NGINX includes this generated map from its http{} block. Keep the secret outside the repository.
  local key
  # shellcheck disable=SC1090
  source "$KEY_ENV"
  [[ -n ${API_KEY:-} ]] || die "API_KEY missing from $KEY_ENV"
  key=${API_KEY//\\/\\\\}; key=${key//\"/\\\"}
  (umask 077; printf 'map $http_authorization $sitegate_api_key_ok {\n    default 0;\n    "Bearer %s" 1;\n}\n' "$key" > "$KEY_MAP")
  chmod 600 "$KEY_MAP"
}

server_pidfile() { printf '%s/server_%s.pid' "$RESULTS" "$1"; }
find_server_pid() {
  local port=$1 pidfile
  pidfile=$(server_pidfile "$port")
  if [[ -s $pidfile ]]; then cat "$pidfile"; return 0; fi
  pgrep -f "[u]vicorn server:app --host 127.0.0.1 --port $port " | head -1 || true
}
server_logfile() { printf '%s/server_%s.log' "$RESULTS" "$1"; }
server_alive() {
  local port=$1 pid cmd
  pid=$(find_server_pid "$port")
  [[ $pid =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null || return 1
  cmd=$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || true)
  [[ $cmd == *'uvicorn server:app'*"--port $port"* ]]
}
nginx_alive() {
  local pid
  if [[ -s $NGINX_PID ]]; then pid=$(<"$NGINX_PID");
  else pid=$(pgrep -f "[n]ginx: master process nginx -c $RESULTS/" | head -1 || true); fi
  [[ $pid =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null
}
nginx_pid() {
  if [[ -s $NGINX_PID ]]; then cat "$NGINX_PID";
  else pgrep -f "[n]ginx: master process nginx -c $RESULTS/" | head -1 || true; fi
}

stop() {
  local port pidfile pid
  if nginx_alive; then
    pid=$(nginx_pid); kill -QUIT "$pid" 2>/dev/null || true
    for _ in {1..30}; do kill -0 "$pid" 2>/dev/null || break; sleep .2; done
    kill -TERM "$pid" 2>/dev/null || true
  fi
  for port in 8101 8102 8103 8104 8201 8202 8203 8204; do
    pidfile=$(server_pidfile "$port")
    if server_alive "$port"; then kill "$(find_server_pid "$port")" 2>/dev/null || true; fi
  done
  for _ in {1..30}; do
    local found=0
    for port in 8101 8102 8103 8104 8201 8202 8203 8204; do server_alive "$port" && found=1; done
    nginx_alive && found=1
    [[ $found == 0 ]] && break
    sleep .2
  done
  for port in 8101 8102 8103 8104 8201 8202 8203 8204; do
    if server_alive "$port"; then kill -KILL "$(find_server_pid "$port")" 2>/dev/null || true; fi
  done
  rm -f "$NGINX_PID" "$STATE"
  say 'stopped'
}

start() {
  local mode=${1:-} conf model ports port gpu max_batch t0 ready all pidfile
  case "$mode" in c1|c2|c3|baseline) ;; *) die 'usage: cluster.sh start c1|c2|c3|baseline';; esac
  need "$PYTHON"; need "$CURL"; need nginx
  [[ -f "$HERE/server.py" ]] || die "missing $HERE/server.py"
  case "$mode" in
    c1) conf=$RESULTS/nginx_c1.conf; model=${MODEL_PATH:-$APP/best.pt};;
    c2) conf=$RESULTS/nginx_c2.conf; model=${MODEL_PATH:-$APP/best.pt};;
    c3) conf=$RESULTS/nginx.conf; model=${MODEL_PATH:-$APP/best.pt};;
    baseline) conf=$RESULTS/nginx_c1.conf; model=${BASELINE_MODEL_PATH:-$APP/baseline.pt};;
  esac
  [[ -f $model ]] || die "missing model file: $model"
  ports=$(ports_for "$mode")
  ensure_key
  write_nginx_config "$mode" "$conf"
  stop >/dev/null 2>&1 || true
  # c1 and baseline intentionally disable queue batching; c2/c3 use bounded 5 ms micro-batches.
  max_batch=32; [[ $mode == c1 || $mode == baseline ]] && max_batch=1
  for port in $ports; do
    case "$port" in 81*) gpu=0;; 82*) gpu=1;; esac
    pidfile=$(server_pidfile "$port")
    (
      cd "$HERE"
      # shellcheck disable=SC1090
      source "$KEY_ENV"
      export API_KEY CUDA_VISIBLE_DEVICES=$gpu MODEL_PATH=$model SERVER_ID="gpu${gpu}-${port}"
      export MODE=micro MAX_BATCH=$max_batch MAX_WAIT_MS=5 IMGSZ=${IMGSZ:-640} CONF=${CONF:-0.10} YOLO_VERBOSE=False
      export SMOKE=${SMOKE:-0}
      [[ $max_batch == 1 ]] && export MODE=single
      nohup setsid "$PYTHON" -m uvicorn server:app --host 127.0.0.1 --port "$port" --workers 1 --no-access-log \
        >>"$(server_logfile "$port")" 2>&1 </dev/null &
      echo $! > "$pidfile"
    )
  done
  t0=$(date +%s); all=$(wc -w <<< "$ports");
  while :; do
    ready=0
    for port in $ports; do
      [[ $(http_code "$port") == 200 ]] && ready=$((ready + 1))
    done
    [[ $ready == "$all" ]] && break
    if (( $(date +%s) - t0 >= READY_TIMEOUT )); then
      for port in $ports; do tail -15 "$(server_logfile "$port")" 2>/dev/null || true; done
      stop >/dev/null 2>&1 || true
      die "server readiness timeout ($ready/$all)"
    fi
    sleep 1
  done
  nginx -t -c "$conf" -p "$RESULTS/" || { stop >/dev/null 2>&1 || true; die 'nginx config test failed'; }
  nginx -c "$conf" -p "$RESULTS/"
  # nginx daemonizes; read the configured pid file after it starts.
  for _ in {1..30}; do nginx_alive && break; [[ -s $NGINX_PID ]] && break; sleep .2; done
  [[ -s $NGINX_PID ]] || { stop >/dev/null 2>&1 || true; die 'nginx did not start'; }
  printf 'MODE=%s\nPORTS="%s"\nMODEL_PATH=%s\nSTARTED_UTC=%s\n' "$mode" "$ports" "$model" "$(date -u +%FT%TZ)" > "$STATE"
  say "started $mode: $all server(s), model=$model, nginx config=$(basename "$conf")"
}

kill_gpu1() {
  local port pidfile pid
  local found=0
  for port in 8201 8202 8203 8204; do
    if server_alive "$port"; then
      pid=$(find_server_pid "$port")
      kill -KILL "$pid" 2>/dev/null || true
      found=1
    fi
  done
  [[ $found == 1 ]] || die 'no live GPU 1 servers (ports 8201-8204)'
  say 'killed GPU 1 server process(es)'
}

status() {
  local bad=0 port code pid
  if [[ -s $STATE ]]; then say "layout: $(tr '\n' ' ' < "$STATE")"; else say 'layout: not started by cluster.sh'; fi
  for port in 8101 8102 8103 8104 8201 8202 8203 8204; do
    server_alive "$port" || [[ -e $(server_pidfile "$port") ]] || continue
    code=$(http_code "$port")
    if server_alive "$port" && [[ $code == 200 ]]; then pid=$(find_server_pid "$port"); say "server 127.0.0.1:$port pid=$pid health=$code"; else say "server 127.0.0.1:$port health=$code DOWN"; bad=1; fi
  done
  if nginx_alive; then say "nginx pid=$(<"$NGINX_PID")"; else say 'nginx DOWN'; bad=1; fi
  return "$bad"
}

case "${1:-}" in
  start) shift; start "${1:-}";;
  stop) stop;;
  kill-gpu1) kill_gpu1;;
  status) status;;
  *) die 'usage: cluster.sh start c1|c2|c3|baseline | stop | kill-gpu1 | status';;
esac
