/**
 * SiteGate Outbox Dispatcher (DESIGN §6.3 G4 · §6.4 G5 · §5 API contract).
 *
 * Runs as a background loop inside the `web` process (no extra compose service).
 * Wired up by web/instrumentation.ts, which Next.js calls once at server start:
 *   export async function register() {
 *     if (process.env.NEXT_RUNTIME === 'nodejs') {
 *       const { ensureDispatcherStarted } = await import('./dispatcher');
 *       ensureDispatcherStarted();
 *     }
 *   }
 * It can also run on its own:  node --experimental-strip-types dispatcher/index.ts
 *
 * - Claim: one short transaction per item. `dispatcher_state` (id = 1) is locked
 *   FOR UPDATE so every worker's claim is serialised; the item row itself is taken
 *   with FOR UPDATE SKIP LOCKED. G4 (urgent first, at most 4 urgent in a row while
 *   normal items wait) comes from rules.ts `nextPickKind` / `nextConsecutiveUrgent`.
 *   `seq` is assigned only on the first claim: `next_seq + 1`, system-wide.
 * - Paused (`dispatcher_state.paused`): no new claims; in-flight items finish.
 * - Send: POST {AI_BASE_URL}/predict, multipart field `file` with the original
 *   filename, `Authorization: Bearer {AI_API_KEY}`, `X-Attempt`, `X-Item-Id`.
 *   HTTP happens outside any transaction.
 * - G5: failure = HTTP ≠ 200, > 60 s, connection error, unparsable body.
 *   attempts += 1 (UPDATE before the send) up to MAX_ATTEMPTS, then ERROR.
 * - Status: rules.ts `countAnswer` + `evaluateStatus` (R1–R4 + G7).
 * - X-Request-Id / X-Upstream are stored exactly as received (attempts + items).
 * - upstream_stats: X-Upstream may hold several addresses (NGINX failover,
 *   "a:1, b:2"). Every address before the last one failed without answering
 *   → last_fail_at. The last one produced the HTTP answer → response_count + 1,
 *   last_response_at, and last_ok_at (200) or last_fail_at (anything else).
 *   A 502/504 means NGINX got no answer at all → every listed address failed.
 * - Restart recovery: PROCESSING items whose picked_at is older than
 *   STALE_PROCESSING_MS are re-sent with attempts + 1 (never above 3; an item
 *   already at 3 becomes ERROR). picked_at is refreshed on every attempt so a
 *   live retry chain is never mistaken for a stale one.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Pool, type PoolClient } from 'pg';
import {
  ATTEMPT_TIMEOUT_MS,
  MAX_ATTEMPTS,
  STALE_PROCESSING_MS,
  canRetry,
  countAnswer,
  evaluateStatus,
  isAttemptSuccess,
  nextConsecutiveUrgent,
  nextPickKind,
  type Counts,
  type RawPrediction,
  type Status,
} from '../lib/rules';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface DispatcherOptions {
  /** Pool to use; default: own pool on DATABASE_URL. */
  pool?: Pool;
  /** Concurrent workers (DESIGN: 4). Env DISPATCHER_WORKERS. */
  workers?: number;
  /** Env AI_BASE_URL, e.g. http://nginx:8080. */
  baseUrl?: string;
  /** Env AI_API_KEY. */
  apiKey?: string;
  /** Per-attempt timeout (G5: 60 s). */
  timeoutMs?: number;
  /** Idle sleep when there is nothing to claim or the dispatcher is paused. */
  idleMs?: number;
  /** Directory that relative `items.storage_path` values are resolved against. Env UPLOAD_DIR. */
  uploadDir?: string;
}

export interface Config {
  workers: number;
  baseUrl: string;
  apiKey: string;
  timeoutMs: number;
  idleMs: number;
  uploadDir: string;
}

function envInt(name: string, fallback: number, min: number): number {
  const v = Number(process.env[name]);
  return Number.isInteger(v) && v >= min ? v : fallback;
}

function resolveConfig(o: DispatcherOptions): Config {
  return {
    workers: o.workers ?? envInt('DISPATCHER_WORKERS', 4, 1),
    baseUrl: (o.baseUrl ?? process.env.AI_BASE_URL ?? 'http://nginx:8080').replace(/\/+$/, ''),
    apiKey: o.apiKey ?? process.env.AI_API_KEY ?? '',
    timeoutMs: o.timeoutMs ?? ATTEMPT_TIMEOUT_MS,
    idleMs: o.idleMs ?? envInt('DISPATCHER_IDLE_MS', 100, 10),
    uploadDir: o.uploadDir ?? process.env.UPLOAD_DIR ?? '/app/uploads',
  };
}

let logSecret = '';
function log(level: 'info' | 'error', ...parts: unknown[]): void {
  let msg = parts.map((p) => (p instanceof Error ? p.message : String(p))).join(' ');
  if (logSecret) msg = msg.replaceAll(logSecret, '[redacted]');
  (level === 'error' ? console.error : console.log)('[dispatcher]', msg);
}

// ---------------------------------------------------------------------------
// G4 claim
// ---------------------------------------------------------------------------

export interface ClaimedItem {
  id: string;
  seq: number;
  attempts: number;
  urgent: boolean;
  filename: string;
  /** true when this claim recovered a stale PROCESSING item. */
  recovered: boolean;
}

export type ClaimResult = { kind: 'paused' } | { kind: 'empty' } | { kind: 'item'; item: ClaimedItem };

async function inTx<T>(pool: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

const PICK_SQL = `
  SELECT id FROM items
   WHERE status = 'QUEUED' AND urgent = $1
   ORDER BY created_at, enqueue_order
   FOR UPDATE SKIP LOCKED
   LIMIT 1`;

/**
 * One claim transaction (DESIGN §6.3). Exported for tests and for a manual
 * "dispatch one" in test APIs. `skipIds` = items already in flight in this process.
 */
export async function claimNext(pool: Pool, skipIds: ReadonlySet<string> = new Set()): Promise<ClaimResult> {
  return inTx(pool, async (c) => {
    const st = await c.query<{ paused: boolean; consecutive_urgent: number; next_seq: number }>(
      'SELECT paused, consecutive_urgent, next_seq FROM dispatcher_state WHERE id = 1 FOR UPDATE',
    );
    const state = st.rows[0];
    if (!state) throw new Error('dispatcher_state row id=1 is missing');
    if (state.paused) return { kind: 'paused' } as const;

    // Restart recovery (G5): stale PROCESSING items keep their seq and do not touch the G4 counter.
    const stale = await c.query<{ id: string; seq: number; attempts: number; urgent: boolean; filename: string }>(
      `SELECT id, seq, attempts, urgent, filename FROM items
        WHERE status = 'PROCESSING'
          AND (picked_at IS NULL OR picked_at < now() - make_interval(secs => $1::double precision / 1000))
          AND NOT (id = ANY($2::uuid[]))
        ORDER BY seq NULLS LAST, enqueue_order
        FOR UPDATE SKIP LOCKED
        LIMIT 1`,
      [STALE_PROCESSING_MS, [...skipIds]],
    );
    if (stale.rows[0]) {
      const s = stale.rows[0];
      if (!canRetry(s.attempts)) {
        await c.query(
          `UPDATE items SET status = 'ERROR', original_status = 'ERROR', finished_at = now(),
                  last_error = COALESCE(last_error, 'interrupted after final attempt')
            WHERE id = $1`,
          [s.id],
        );
        return { kind: 'empty' } as const; // something happened; caller loops again immediately
      }
      let seq = s.seq;
      if (seq == null) {
        const r = await c.query<{ next_seq: number }>(
          'UPDATE dispatcher_state SET next_seq = next_seq + 1 WHERE id = 1 RETURNING next_seq',
        );
        seq = r.rows[0].next_seq;
      }
      const attempts = s.attempts + 1;
      await c.query('UPDATE items SET attempts = $2, seq = $3, picked_at = now() WHERE id = $1', [s.id, attempts, seq]);
      return {
        kind: 'item',
        item: { id: s.id, seq, attempts, urgent: s.urgent, filename: s.filename, recovered: true },
      } as const;
    }

    const w = await c.query<{ urgent_waiting: boolean; normal_waiting: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND urgent = true)  AS urgent_waiting,
              EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND urgent = false) AS normal_waiting`,
    );
    const want = nextPickKind({
      consecutiveUrgent: state.consecutive_urgent,
      urgentWaiting: w.rows[0].urgent_waiting,
      normalWaiting: w.rows[0].normal_waiting,
    });
    if (!want) return { kind: 'empty' } as const;

    let kind: 'urgent' | 'normal' = want;
    let pick = await c.query<{ id: string }>(PICK_SQL, [kind === 'urgent']);
    if (!pick.rows[0]) {
      // The wanted queue is empty after SKIP LOCKED → take the other one.
      kind = kind === 'urgent' ? 'normal' : 'urgent';
      pick = await c.query<{ id: string }>(PICK_SQL, [kind === 'urgent']);
      if (!pick.rows[0]) return { kind: 'empty' } as const;
    }
    const id = pick.rows[0].id;
    const consecutive = nextConsecutiveUrgent(state.consecutive_urgent, kind);
    const ds = await c.query<{ next_seq: number }>(
      `UPDATE dispatcher_state SET next_seq = next_seq + 1, consecutive_urgent = $1
        WHERE id = 1 RETURNING next_seq`,
      [consecutive],
    );
    const seq = ds.rows[0].next_seq;
    const it = await c.query<{ filename: string; urgent: boolean }>(
      `UPDATE items SET seq = $2, status = 'PROCESSING', attempts = 1, picked_at = now()
        WHERE id = $1 RETURNING filename, urgent`,
      [id, seq],
    );
    return {
      kind: 'item',
      item: { id, seq, attempts: 1, urgent: it.rows[0].urgent, filename: it.rows[0].filename, recovered: false },
    } as const;
  });
}

// ---------------------------------------------------------------------------
// HTTP to NGINX
// ---------------------------------------------------------------------------

export interface AttemptOutcome {
  httpStatus: number | null;
  xUpstream: string | null;
  xRequestId: string | null;
  latencyMs: number;
  raw: RawPrediction | null;
  error: string | null;
}

async function sendPredict(
  cfg: Config,
  item: { id: string; filename: string },
  image: { bytes: Buffer; mime: string },
  attempt: number,
): Promise<AttemptOutcome> {
  const started = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);
  const out: AttemptOutcome = { httpStatus: null, xUpstream: null, xRequestId: null, latencyMs: 0, raw: null, error: null };
  try {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(image.bytes)], { type: image.mime }), item.filename);
    const res = await fetch(`${cfg.baseUrl}/predict`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'X-Attempt': String(attempt),
        'X-Item-Id': item.id,
      },
      body: form,
      signal: ctrl.signal,
    });
    out.httpStatus = res.status;
    out.xUpstream = res.headers.get('x-upstream');
    out.xRequestId = res.headers.get('x-request-id');
    const text = await res.text(); // still under the same 60 s abort
    if (isAttemptSuccess(res.status)) {
      try {
        const body = JSON.parse(text) as RawPrediction;
        countAnswer(body); // validates boxes + conf_threshold
        out.raw = body;
      } catch (e) {
        out.error = `unparsable body: ${(e as Error).message}`;
      }
    } else {
      out.error = `HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`;
    }
  } catch (e) {
    out.error = ctrl.signal.aborted ? `timeout after ${cfg.timeoutMs} ms` : `request failed: ${(e as Error).message}`;
  } finally {
    clearTimeout(timer);
    out.latencyMs = Math.max(0, Math.round(performance.now() - started));
  }
  return out;
}

// ---------------------------------------------------------------------------
// upstream_stats (+ helpers for /telemetry)
// ---------------------------------------------------------------------------

/**
 * Split an X-Upstream value ("a:1, b:2" / "a:1 : b:2") into addresses. Drops "-"
 * placeholders and bare group names (NGINX writes the upstream block name, e.g.
 * "mock_ai", when no server was live) — only host:port / unix: entries count.
 */
export function parseUpstreams(header: string | null | undefined): string[] {
  if (!header) return [];
  return header
    .split(/\s*,\s*|\s+:\s+/)
    .map((s) => s.trim())
    .filter((s) => /^unix:|:\d+$/.test(s));
}

export interface UpstreamUpdate {
  upstream: string;
  /** Did this upstream return an HTTP answer? */
  answered: boolean;
  ok: boolean;
}

/** Turn one attempt's X-Upstream + HTTP status into per-upstream updates. */
export function upstreamUpdates(header: string | null, httpStatus: number | null): UpstreamUpdate[] {
  const addrs = parseUpstreams(header);
  if (addrs.length === 0 || httpStatus == null) return [];
  // 502/504 from NGINX: every tried upstream failed without a usable answer.
  const noAnswer = httpStatus === 502 || httpStatus === 504;
  return addrs.map((upstream, i) => {
    const last = i === addrs.length - 1;
    if (!last || noAnswer) return { upstream, answered: false, ok: false };
    return { upstream, answered: true, ok: isAttemptSuccess(httpStatus) };
  });
}

async function applyUpstreamUpdates(c: PoolClient, updates: UpstreamUpdate[]): Promise<void> {
  for (const u of updates) {
    await c.query(
      `INSERT INTO upstream_stats AS s (upstream, response_count, last_response_at, last_ok_at, last_fail_at)
       VALUES ($1,
               CASE WHEN $2 THEN 1 ELSE 0 END,
               CASE WHEN $2 THEN clock_timestamp() END,
               CASE WHEN $3 THEN clock_timestamp() END,
               CASE WHEN NOT $3 THEN clock_timestamp() END)
       ON CONFLICT (upstream) DO UPDATE SET
         response_count   = s.response_count + EXCLUDED.response_count,
         last_response_at = GREATEST(s.last_response_at, EXCLUDED.last_response_at),
         last_ok_at       = GREATEST(s.last_ok_at, EXCLUDED.last_ok_at),
         last_fail_at     = GREATEST(s.last_fail_at, EXCLUDED.last_fail_at)`,
      [u.upstream, u.answered, u.ok],
    );
  }
}

export const UPSTREAM_SILENT_MS = 30_000;

export interface UpstreamStatRow {
  upstream: string;
  response_count: number;
  last_response_at: Date | null;
  last_ok_at: Date | null;
  last_fail_at: Date | null;
}

export type UpstreamState = 'up' | 'down';

const ms = (d: Date | string | null | undefined): number | null => (d == null ? null : new Date(d).getTime());

/**
 * `upstream-row data-state` (DESIGN §6.4): down when the latest request to this
 * upstream failed (last_fail_at > last_ok_at), or it has not answered in the last
 * 30 s while another upstream has. Otherwise up.
 */
export function upstreamStates<T extends UpstreamStatRow>(rows: readonly T[], now = Date.now()): (T & { state: UpstreamState })[] {
  const recent = (r: UpstreamStatRow) => {
    const t = ms(r.last_response_at);
    return t != null && now - t <= UPSTREAM_SILENT_MS;
  };
  return rows.map((r) => {
    const fail = ms(r.last_fail_at);
    const ok = ms(r.last_ok_at);
    let state: UpstreamState = 'up';
    if (fail != null && (ok == null || fail > ok)) state = 'down';
    else if (!recent(r) && rows.some((o) => o !== r && recent(o))) state = 'down';
    return { ...r, state };
  });
}

/** Data for /telemetry: pending normal items (G6 P) + one row per upstream with its state. */
export async function loadTelemetry(pool: Pool = getPool()) {
  const [p, u, d] = await Promise.all([
    pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM items WHERE urgent = false AND status IN ('QUEUED','PROCESSING')`,
    ),
    pool.query<UpstreamStatRow>(
      `SELECT upstream, response_count, last_response_at, last_ok_at, last_fail_at FROM upstream_stats ORDER BY upstream`,
    ),
    pool.query<{ paused: boolean }>('SELECT paused FROM dispatcher_state WHERE id = 1'),
  ]);
  return {
    pending: p.rows[0]?.n ?? 0,
    paused: d.rows[0]?.paused ?? false,
    upstreams: upstreamStates(u.rows),
  };
}

/** Pause / resume (POST /api/test/dispatcher). */
export async function setPaused(paused: boolean, pool: Pool = getPool()): Promise<void> {
  await pool.query('UPDATE dispatcher_state SET paused = $1 WHERE id = 1', [paused]);
}

// ---------------------------------------------------------------------------
// Processing one claimed item (G5)
// ---------------------------------------------------------------------------

function sniffMime(b: Buffer, fallback: string | null): string {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  return fallback || 'application/octet-stream';
}

async function loadImage(pool: Pool, cfg: Config, id: string): Promise<{ bytes: Buffer; mime: string } | null> {
  const r = await pool.query<{ image_bytes: Buffer | null; storage_path: string | null; mime_type: string | null }>(
    'SELECT image_bytes, storage_path, mime_type FROM items WHERE id = $1',
    [id],
  );
  const row = r.rows[0];
  if (!row) return null;
  let bytes = row.image_bytes;
  if (!bytes && row.storage_path) {
    const p = path.isAbsolute(row.storage_path) ? row.storage_path : path.join(cfg.uploadDir, row.storage_path);
    bytes = await readFile(p);
  }
  if (!bytes) throw new Error('item has no image bytes');
  return { bytes, mime: sniffMime(bytes, row.mime_type) };
}

/** Record one attempt + upstream stats. Returns false when the item is gone / no longer PROCESSING (reset, override). */
async function recordAttempt(pool: Pool, itemId: string, attemptNo: number, o: AttemptOutcome): Promise<boolean> {
  return inTx(pool, async (c) => {
    const live = await c.query(`SELECT 1 FROM items WHERE id = $1 AND status = 'PROCESSING' FOR UPDATE`, [itemId]);
    if (!live.rowCount) return false;
    await c.query(
      `INSERT INTO attempts (item_id, attempt_no, http_status, x_upstream, x_request_id, latency_ms, error)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (item_id, attempt_no) DO UPDATE SET
         http_status = EXCLUDED.http_status, x_upstream = EXCLUDED.x_upstream,
         x_request_id = EXCLUDED.x_request_id, latency_ms = EXCLUDED.latency_ms,
         error = EXCLUDED.error, sent_at = now()`,
      [itemId, attemptNo, o.httpStatus, o.xUpstream, o.xRequestId, o.latencyMs, o.error],
    );
    await c.query(
      `UPDATE items SET x_upstream = COALESCE($2, x_upstream), x_request_id = COALESCE($3, x_request_id),
              last_error = $4
        WHERE id = $1`,
      [itemId, o.xUpstream, o.xRequestId, o.error],
    );
    await applyUpstreamUpdates(c, upstreamUpdates(o.xUpstream, o.httpStatus));
    return true;
  });
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

async function finishOk(pool: Pool, itemId: string, raw: RawPrediction, o: AttemptOutcome): Promise<Status | null> {
  const counts: Counts = countAnswer(raw);
  const status = evaluateStatus(counts);
  const threshold = Number(raw.conf_threshold);
  const imgsz = Number((raw as { imgsz?: unknown }).imgsz);
  return inTx(pool, async (c) => {
    const upd = await c.query(
      `UPDATE items SET status = $2, original_status = $2,
              cnt_p = $3, cnt_nh = $4, cnt_nm = $5, cnt_nv = $6,
              answer = $7::jsonb, raw = $8::jsonb, conf_threshold = $9, imgsz = $10,
              x_upstream = $11, x_request_id = $12, last_error = NULL, finished_at = now()
        WHERE id = $1 AND status = 'PROCESSING'`,
      [
        itemId,
        status,
        counts.P,
        counts.NH,
        counts.NM,
        counts.NV,
        JSON.stringify(counts),
        JSON.stringify(raw),
        Number.isFinite(threshold) && threshold >= 0 && threshold <= 1 ? threshold : null,
        Number.isInteger(imgsz) && imgsz > 0 ? imgsz : null,
        o.xUpstream,
        o.xRequestId,
      ],
    );
    if (!upd.rowCount) return null;
    await c.query('DELETE FROM detections WHERE item_id = $1', [itemId]);
    const cls: string[] = [];
    const conf: number[] = [];
    const xs: number[][] = [[], [], [], []];
    for (const b of raw.boxes) {
      const cf = Number(b?.conf);
      if (!b || typeof b.cls !== 'string' || !Number.isFinite(cf) || cf < threshold) continue;
      const xy = Array.isArray(b.xyxy) ? (b.xyxy as unknown[]).map(Number) : [];
      if (xy.length !== 4 || !xy.every(Number.isFinite)) continue;
      const [x1, y1, x2, y2] = xy.map(Math.round);
      cls.push(b.cls);
      conf.push(Number(clamp01(cf).toFixed(5)));
      xs[0].push(Math.min(x1, x2));
      xs[1].push(Math.min(y1, y2));
      xs[2].push(Math.max(x1, x2));
      xs[3].push(Math.max(y1, y2));
    }
    if (cls.length) {
      await c.query(
        `INSERT INTO detections (item_id, cls, conf, x1, y1, x2, y2)
         SELECT $1, * FROM unnest($2::text[], $3::numeric[], $4::int[], $5::int[], $6::int[], $7::int[])`,
        [itemId, cls, conf, ...xs],
      );
    }
    return status;
  });
}

async function finishError(pool: Pool, itemId: string, error: string | null): Promise<void> {
  await pool.query(
    `UPDATE items SET status = 'ERROR', original_status = 'ERROR', finished_at = now(),
            last_error = COALESCE($2, last_error)
      WHERE id = $1 AND status = 'PROCESSING'`,
    [itemId, error],
  );
}

/** Bump attempts (UPDATE before the send, DESIGN §6.4). false = item no longer PROCESSING. */
async function bumpAttempt(pool: Pool, itemId: string, attempts: number): Promise<boolean> {
  const r = await pool.query(
    `UPDATE items SET attempts = $2, picked_at = now() WHERE id = $1 AND status = 'PROCESSING'`,
    [itemId, attempts],
  );
  return (r.rowCount ?? 0) > 0;
}

/** Run the G5 loop for a claimed item until it reaches a final status. */
export async function processItem(pool: Pool, cfg: Config, item: ClaimedItem): Promise<Status | 'ERROR' | null> {
  let attempt = item.attempts;
  let image: { bytes: Buffer; mime: string } | null = null;
  let imageError: string | null = null;
  try {
    image = await loadImage(pool, cfg, item.id);
    if (!image) return null; // deleted (reset)
  } catch (e) {
    imageError = `image unavailable: ${(e as Error).message}`;
  }

  for (;;) {
    const o: AttemptOutcome = image
      ? await sendPredict(cfg, item, image, attempt)
      : { httpStatus: null, xUpstream: null, xRequestId: null, latencyMs: 0, raw: null, error: imageError };
    if (!(await recordAttempt(pool, item.id, attempt, o))) return null;

    if (o.raw && isAttemptSuccess(o.httpStatus)) {
      const st = await finishOk(pool, item.id, o.raw, o);
      log('info', `seq=${item.seq} ${item.filename} → ${st ?? 'skipped'} (attempt ${attempt}, ${o.xUpstream ?? '-'})`);
      return st;
    }
    if (!canRetry(attempt)) {
      await finishError(pool, item.id, o.error);
      log('info', `seq=${item.seq} ${item.filename} → ERROR after ${attempt} attempts (${o.error})`);
      return 'ERROR';
    }
    attempt += 1;
    if (attempt > MAX_ATTEMPTS) return 'ERROR'; // unreachable; keeps the CHECK constraint obvious
    if (!(await bumpAttempt(pool, item.id, attempt))) return null;
  }
}

// ---------------------------------------------------------------------------
// Background loop
// ---------------------------------------------------------------------------

export interface DispatcherHandle {
  stop(): Promise<void>;
  readonly running: boolean;
  readonly inFlight: number;
}

const GLOBAL_KEY = Symbol.for('sitegate.dispatcher');
const POOL_KEY = Symbol.for('sitegate.dispatcher.pool');
const g = globalThis as unknown as Record<symbol, unknown>;

function getPool(): Pool {
  let p = g[POOL_KEY] as Pool | undefined;
  if (!p) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    p = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: envInt('DISPATCHER_WORKERS', 4, 1) + 3,
      application_name: 'sitegate-dispatcher',
    });
    p.on('error', (err) => log('error', 'idle client error:', err));
    g[POOL_KEY] = p;
  }
  return p;
}

/**
 * Start the dispatcher workers (idempotent per process: a second call returns the
 * running handle, so Next.js re-imports / HMR never start a second set).
 * Disabled when DISPATCHER_ENABLED=0.
 */
export function startDispatcher(opts: DispatcherOptions = {}): DispatcherHandle {
  const existing = g[GLOBAL_KEY] as DispatcherHandle | undefined;
  if (existing?.running) return existing;

  if (process.env.DISPATCHER_ENABLED === '0') {
    log('info', 'disabled (DISPATCHER_ENABLED=0)');
    return { stop: async () => undefined, running: false, inFlight: 0 };
  }

  const cfg = resolveConfig(opts);
  const pool = opts.pool ?? getPool();
  logSecret = cfg.apiKey.length >= 4 ? cfg.apiKey : '';
  const ctrl = new AbortController();
  const inFlight = new Set<string>();
  let running = true;

  const worker = async (n: number) => {
    let backoff = cfg.idleMs;
    while (!ctrl.signal.aborted) {
      try {
        const r = await claimNext(pool, inFlight);
        if (r.kind !== 'item') {
          // 'empty' right after a stale → ERROR transition loops quickly; otherwise idle.
          await sleep(cfg.idleMs, undefined, { signal: ctrl.signal }).catch(() => undefined);
          continue;
        }
        backoff = cfg.idleMs;
        inFlight.add(r.item.id);
        try {
          await processItem(pool, cfg, r.item);
        } finally {
          inFlight.delete(r.item.id);
        }
      } catch (e) {
        log('error', `worker ${n}:`, e);
        backoff = Math.min(backoff * 2, 5_000);
        await sleep(backoff, undefined, { signal: ctrl.signal }).catch(() => undefined);
      }
    }
  };

  log('info', `starting ${cfg.workers} workers → ${cfg.baseUrl}/predict`);
  const done = Promise.all(Array.from({ length: cfg.workers }, (_, i) => worker(i + 1)));

  const handle: DispatcherHandle = {
    async stop() {
      running = false;
      ctrl.abort();
      await done;
      if (g[GLOBAL_KEY] === handle) delete g[GLOBAL_KEY];
    },
    get running() {
      return running;
    },
    get inFlight() {
      return inFlight.size;
    },
  };
  g[GLOBAL_KEY] = handle;
  return handle;
}

export async function stopDispatcher(): Promise<void> {
  const h = g[GLOBAL_KEY] as DispatcherHandle | undefined;
  if (h) await h.stop();
}

/**
 * Start the background loop inside the running Next.js server. Never throws, so a
 * missing DATABASE_URL or a DB that is still starting cannot crash the web process;
 * it retries every 5 s until the dispatcher is up. Skipped during `next build`.
 * Call it from `web/instrumentation.ts` register() (Next 15, NEXT_RUNTIME=nodejs).
 */
export function ensureDispatcherStarted(): void {
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  if (process.env.DISPATCHER_ENABLED === '0') return;
  if ((g[GLOBAL_KEY] as DispatcherHandle | undefined)?.running) return;
  const RETRY_KEY = Symbol.for('sitegate.dispatcher.retry');
  if (g[RETRY_KEY]) return;
  const attempt = () => {
    g[RETRY_KEY] = undefined;
    try {
      startDispatcher();
    } catch (e) {
      log('error', 'start failed, retrying in 5 s:', e);
      const t = setTimeout(attempt, 5_000);
      t.unref?.();
      g[RETRY_KEY] = t;
    }
  };
  attempt();
}

// Inside the Next.js Node server, importing this module (instrumentation.ts, or any
// route such as /api/telemetry or /api/test/dispatcher) is enough to start the
// loop once per process. Unit tests / scripts (no NEXT_RUNTIME) are unaffected.
if (process.env.NEXT_RUNTIME === 'nodejs') ensureDispatcherStarted();

// Stand-alone: `node --experimental-strip-types dispatcher/index.ts` (or tsx).
const entry = process.argv[1] ?? '';
if (/[\\/]dispatcher[\\/]index\.[cm]?[jt]s$/.test(entry)) {
  const h = startDispatcher();
  const shutdown = () => void h.stop().then(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
