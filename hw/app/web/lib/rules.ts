/**
 * SiteGate business rules — the single source of truth for R1–R4 and G1–G11.
 *
 * Pure, dependency-free module: safe to import from API routes, the dispatcher,
 * server components, middleware (edge) and unit tests.
 * All percentage / decimal boundaries are compared with integers only.
 */

const MODE: 0 | 1 = process.env.BUG_MODE?.trim() === '1' ? 1 : 0;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Status produced by R1–R4 + G7. */
export type Status = 'OK' | 'WARN' | 'ALERT' | 'INVALID';
/** Final status of an item (after dispatch). */
export type FinalStatus = Status | 'ERROR';
/** Every value of `items.status`. */
export type ItemStatus = 'QUEUED' | 'PROCESSING' | FinalStatus;

export interface Counts {
  P: number;
  NH: number;
  NM: number;
  NV: number;
}

export const STATUSES: readonly Status[] = ['OK', 'WARN', 'ALERT', 'INVALID'];
export const FINAL_STATUSES: readonly FinalStatus[] = ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'];
export const ITEM_STATUSES: readonly ItemStatus[] = [
  'QUEUED',
  'PROCESSING',
  'OK',
  'WARN',
  'ALERT',
  'INVALID',
  'ERROR',
];
/** Statuses a reviewer may choose when overriding a result (G8). */
export const OVERRIDE_STATUSES: readonly Status[] = STATUSES;

export function isStatus(v: unknown): v is Status {
  return typeof v === 'string' && (STATUSES as readonly string[]).includes(v);
}

export function isFinalStatus(v: unknown): v is FinalStatus {
  return typeof v === 'string' && (FINAL_STATUSES as readonly string[]).includes(v);
}

// ---------------------------------------------------------------------------
// R1–R4 + G7
// ---------------------------------------------------------------------------

/** Upper bound of each count in `answer` (schema: integer 0–999). */
export const COUNT_MAX = 999;

/** R1: NH >= 1 → ALERT */
export const HARDHAT_ALERT_MIN = 1;
/** R2: NM = 1 → WARN */
export const MASK_WARN_MIN = 1;
/** R2: NM >= 2 → ALERT */
export const MASK_ALERT_MIN = 2 + MODE;
/** R3: NV >= 1 → WARN / ALERT depending on NV*100 vs 50*P */
export const VEST_MIN = 1;
/** R3: percentage line (integer) */
export const VEST_ALERT_PERCENT = 50;
/** R4: P = 0 → INVALID */
export const PERSON_MIN = 1;
/** R4: P >= 16 → INVALID */
export const PERSON_INVALID_MIN = 16 + MODE;

/** G7: INVALID > ALERT > WARN > OK */
export const STATUS_PRIORITY: Readonly<Record<Status, number>> = {
  OK: 0,
  WARN: 1,
  ALERT: 2,
  INVALID: 3,
};

function assertCount(name: string, v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
    throw new RangeError(`${name} must be a non-negative integer`);
  }
  return v;
}

/**
 * Status of one image from its counts (R1–R4), resolved by G7.
 * Throws RangeError when a count is not a non-negative integer.
 */
export function evaluateStatus(counts: Counts): Status {
  const P = assertCount('P', counts.P);
  const NH = assertCount('NH', counts.NH);
  const NM = assertCount('NM', counts.NM);
  const NV = assertCount('NV', counts.NV);

  // The order of the returns below is G7.
  if (P < PERSON_MIN || P >= PERSON_INVALID_MIN) return 'INVALID'; // R4
  if (NH >= HARDHAT_ALERT_MIN) return 'ALERT'; // R1
  if (NM >= MASK_ALERT_MIN) return 'ALERT'; // R2
  if (NV >= VEST_MIN && NV * 100 > VEST_ALERT_PERCENT * P) return 'ALERT'; // R3
  if (NM >= MASK_WARN_MIN) return 'WARN'; // R2
  if (NV >= VEST_MIN && NV * 100 <= VEST_ALERT_PERCENT * P) return 'WARN'; // R3
  return 'OK';
}

/** Positional form of {@link evaluateStatus}. */
export function evaluate(P: number, NH: number, NM: number, NV: number): Status {
  return evaluateStatus({ P, NH, NM, NV });
}

/** G7: the most severe status of a list (empty list → OK). */
export function mostSevere(statuses: readonly Status[]): Status {
  let best: Status = 'OK';
  for (const s of statuses) {
    if (STATUS_PRIORITY[s] > STATUS_PRIORITY[best]) best = s;
  }
  return best;
}

/** G7 comparator: sorts most severe first. */
export function compareSeverity(a: Status, b: Status): number {
  return STATUS_PRIORITY[b] - STATUS_PRIORITY[a];
}

// ---------------------------------------------------------------------------
// Counting from the model response (FR-06)
// ---------------------------------------------------------------------------

/** Dataset class name for each count used by the rules. */
export const CLASS_NAMES: Readonly<Record<keyof Counts, string>> = {
  P: 'Person',
  NH: 'NO-Hardhat',
  NM: 'NO-Mask',
  NV: 'NO-Safety Vest',
};

export interface RawBox {
  cls: string;
  conf: number;
  [k: string]: unknown;
}

export interface RawPrediction {
  boxes: RawBox[];
  conf_threshold: number;
  [k: string]: unknown;
}

/** Count boxes with `conf >= conf_threshold` for the four classes, capped at COUNT_MAX. */
export function countAnswer(raw: RawPrediction): Counts {
  if (!raw || !Array.isArray(raw.boxes)) throw new TypeError('raw.boxes must be an array');
  const threshold = Number(raw.conf_threshold);
  if (!Number.isFinite(threshold)) throw new TypeError('raw.conf_threshold must be a number');
  const out: Counts = { P: 0, NH: 0, NM: 0, NV: 0 };
  const keys = Object.keys(CLASS_NAMES) as (keyof Counts)[];
  for (const box of raw.boxes) {
    if (!box || typeof box.cls !== 'string') continue;
    const conf = Number(box.conf);
    if (!Number.isFinite(conf) || conf < threshold) continue;
    for (const k of keys) {
      if (box.cls === CLASS_NAMES[k]) out[k] += 1;
    }
  }
  for (const k of keys) out[k] = Math.min(out[k], COUNT_MAX);
  return out;
}

/** Mock-mode filename → counts (`p<P>_nh<NH>_nm<NM>_nv<NV>`; anything else → p3_nh0_nm0_nv0). */
export const MOCK_FILENAME_RE = /^p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)/;
export const MOCK_DEFAULT_COUNTS: Readonly<Counts> = { P: 3, NH: 0, NM: 0, NV: 0 };

export function parseMockFilename(filename: string): Counts {
  const base = String(filename).split(/[\\/]/).pop() ?? '';
  const m = MOCK_FILENAME_RE.exec(base);
  if (!m) return { ...MOCK_DEFAULT_COUNTS };
  return { P: Number(m[1]), NH: Number(m[2]), NM: Number(m[3]), NV: Number(m[4]) };
}

// ---------------------------------------------------------------------------
// G1 · G2 · G3 — batch validation (whole batch accepted or rejected)
// ---------------------------------------------------------------------------

/** G1: batch size 1–30. */
export const MIN_BATCH_SIZE = 1;
export const MAX_BATCH_SIZE = 30;
/** G2: max bytes per image (5 × 1024 × 1024). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** G3: urgent batch 1–5. */
export const MAX_URGENT_BATCH = 5 + MODE;

export type ImageMime = 'image/jpeg' | 'image/png';
export const ALLOWED_MIME: readonly ImageMime[] = ['image/jpeg', 'image/png'];

const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: ArrayLike<number>, magic: number[]): boolean {
  if (!bytes || bytes.length < magic.length) return false;
  for (let i = 0; i < magic.length; i++) if (bytes[i] !== magic[i]) return false;
  return true;
}

/** G2: detect JPG / PNG from magic bytes (the browser-supplied MIME type is not trusted). */
export function detectImageType(bytes: ArrayLike<number>): ImageMime | null {
  if (startsWith(bytes, JPEG_MAGIC)) return 'image/jpeg';
  if (startsWith(bytes, PNG_MAGIC)) return 'image/png';
  return null;
}

export function isBatchSizeOk(n: number): boolean {
  return Number.isInteger(n) && n >= MIN_BATCH_SIZE && n <= MAX_BATCH_SIZE;
}

export function isFileSizeOk(bytes: number): boolean {
  return Number.isInteger(bytes) && bytes >= 0 && bytes <= MAX_FILE_BYTES;
}

export function isUrgentBatchSizeOk(n: number): boolean {
  return Number.isInteger(n) && n >= MIN_BATCH_SIZE && n <= MAX_URGENT_BATCH;
}

export interface SubmittedFile {
  name: string;
  size: number;
  /** First bytes of the file (at least 8). */
  head: ArrayLike<number>;
}

export type BatchErrorCode = 'BATCH_EMPTY' | 'BATCH_TOO_LARGE' | 'URGENT_TOO_LARGE' | 'FILE_TYPE' | 'FILE_TOO_LARGE';

export type BatchCheck =
  | { ok: true; mimes: ImageMime[] }
  | { ok: false; code: BatchErrorCode; message: string; file?: string };

/** G1 + G2 + G3 on a whole batch. Any failure rejects the whole batch (HTTP 400). */
export function validateBatch(files: readonly SubmittedFile[], urgent: boolean): BatchCheck {
  const n = files.length;
  if (n < MIN_BATCH_SIZE) {
    return { ok: false, code: 'BATCH_EMPTY', message: 'กรุณาเลือกภาพอย่างน้อย 1 ภาพ' };
  }
  if (n > MAX_BATCH_SIZE) {
    return { ok: false, code: 'BATCH_TOO_LARGE', message: `ส่งได้ไม่เกิน ${MAX_BATCH_SIZE} ภาพต่อชุด` };
  }
  if (urgent && n > MAX_URGENT_BATCH) {
    return { ok: false, code: 'URGENT_TOO_LARGE', message: `ชุดด่วนส่งได้ไม่เกิน ${MAX_URGENT_BATCH} ภาพ` };
  }
  const mimes: ImageMime[] = [];
  for (const f of files) {
    const mime = detectImageType(f.head);
    if (!mime) {
      return { ok: false, code: 'FILE_TYPE', message: `ไฟล์ ${f.name} ไม่ใช่ JPG หรือ PNG`, file: f.name };
    }
    if (!isFileSizeOk(f.size)) {
      return { ok: false, code: 'FILE_TOO_LARGE', message: `ไฟล์ ${f.name} มีขนาดเกิน 5 MB`, file: f.name };
    }
    mimes.push(mime);
  }
  return { ok: true, mimes };
}

// ---------------------------------------------------------------------------
// G4 — urgent 4 : normal 1
// ---------------------------------------------------------------------------

export const MAX_CONSECUTIVE_URGENT = 4;

export interface PickState {
  consecutiveUrgent: number;
  urgentWaiting: boolean;
  normalWaiting: boolean;
}

/** Which queue the dispatcher takes next (null = nothing to take). */
export function nextPickKind(s: PickState): 'urgent' | 'normal' | null {
  if (s.normalWaiting && s.consecutiveUrgent >= MAX_CONSECUTIVE_URGENT) return 'normal';
  if (s.urgentWaiting) return 'urgent';
  if (s.normalWaiting) return 'normal';
  return null;
}

/** consecutive_urgent after taking an item of the given kind. */
export function nextConsecutiveUrgent(current: number, picked: 'urgent' | 'normal'): number {
  return picked === 'urgent' ? current + 1 : 0;
}

// ---------------------------------------------------------------------------
// G5 — retries
// ---------------------------------------------------------------------------

export const MAX_ATTEMPTS = 3;
export const ATTEMPT_TIMEOUT_MS = 60_000;
/** PROCESSING items older than this after a restart are re-sent. */
export const STALE_PROCESSING_MS = 120_000;

export function isAttemptSuccess(httpStatus: number | null | undefined): boolean {
  return httpStatus === 200;
}

/** May another attempt be sent after `attemptsSoFar` failures? */
export function canRetry(attemptsSoFar: number): boolean {
  return attemptsSoFar < MAX_ATTEMPTS;
}

// ---------------------------------------------------------------------------
// G6 — normal queue cap 200 + HTTP 429
// ---------------------------------------------------------------------------

export const QUEUE_CAP = 200;
export const RETRY_AFTER_MIN_SECONDS = 60;
export const RETRY_AFTER_STEP_ITEMS = 8;
/** Advisory lock key used around the G6 check + insert. */
export const SUBMIT_ADVISORY_LOCK = 7006;

/** Retry-After = max(60, ceil((P + n − 200) / 8) × 60), integer arithmetic only. */
export function retryAfterSeconds(pending: number, n: number): number {
  const over = pending + n - QUEUE_CAP;
  const steps = over > 0 ? Math.floor((over + RETRY_AFTER_STEP_ITEMS - 1) / RETRY_AFTER_STEP_ITEMS) : 0;
  return Math.max(RETRY_AFTER_MIN_SECONDS, steps * 60);
}

export type QueueCheck = { ok: true } | { ok: false; status: 429; retryAfter: number; message: string };

/**
 * G6. `pending` = normal items QUEUED + PROCESSING system-wide.
 * Urgent batches are neither counted nor rejected by this rule.
 */
export function checkQueueCap(pending: number, n: number, urgent: boolean): QueueCheck {
  if (urgent) return { ok: true };
  if (pending + n <= QUEUE_CAP) return { ok: true };
  const retryAfter = retryAfterSeconds(pending, n);
  return {
    ok: false,
    status: 429,
    retryAfter,
    message: `คิวงานปกติเต็ม กรุณาลองใหม่ใน ${retryAfter} วินาที`,
  };
}

// ---------------------------------------------------------------------------
// G8 — override reason
// ---------------------------------------------------------------------------

export const MIN_REASON_LENGTH = 10;

/** Number of Unicode code points after trimming leading/trailing whitespace. */
export function reasonLength(reason: string): number {
  return [...String(reason ?? '').trim()].length;
}

export function isReasonOk(reason: string): boolean {
  return reasonLength(reason) >= MIN_REASON_LENGTH;
}

export type OverrideCheck = { ok: true; status: Status; reason: string } | { ok: false; message: string };

/** G8 input validation (role checks live in access.ts). */
export function validateOverride(status: unknown, reason: unknown): OverrideCheck {
  if (!isStatus(status)) return { ok: false, message: 'สถานะไม่ถูกต้อง' };
  if (typeof reason !== 'string' || !isReasonOk(reason)) {
    return { ok: false, message: `เหตุผลต้องยาวอย่างน้อย ${MIN_REASON_LENGTH} ตัวอักษร` };
  }
  return { ok: true, status, reason: reason.trim() };
}

// ---------------------------------------------------------------------------
// G9 · G10 — daily OK rate and red flag
// ---------------------------------------------------------------------------

export const RED_RATE10 = 900;

/**
 * OK rate × 10, rounded half-up: floor((2000·OK + D) / (2·D)), D = OK + WARN + ALERT.
 * Returns null when D = 0.
 */
export function okRate10(ok: number, warn: number, alert: number): number | null {
  const d = ok + warn + alert;
  if (d <= 0) return null;
  return Math.floor((2000 * ok + d) / (2 * d));
}

/** G9: "NA" or one decimal place, e.g. "90.0". */
export function formatRate10(rate10: number | null): string {
  if (rate10 === null) return 'NA';
  return `${Math.floor(rate10 / 10)}.${rate10 % 10}`;
}

export function okRate(ok: number, warn: number, alert: number): string {
  return formatRate10(okRate10(ok, warn, alert));
}

/** G10: red when the rounded rate is below 90.0; NA is never red. */
export function rateAlert(rate10: number | null): 'red' | 'none' {
  return rate10 !== null && rate10 < RED_RATE10 ? 'red' : 'none';
}

// ---------------------------------------------------------------------------
// G11 — CSV columns
// ---------------------------------------------------------------------------

export const CSV_COLUMNS = ['date', 'unit', 'total', 'ok', 'warn', 'alert', 'invalid', 'error', 'ok_rate'] as const;

// ---------------------------------------------------------------------------
// Values the client may display (the server stays authoritative)
// ---------------------------------------------------------------------------

export function clientLimits() {
  return {
    minBatch: MIN_BATCH_SIZE,
    maxBatch: MAX_BATCH_SIZE,
    maxUrgentBatch: MAX_URGENT_BATCH,
    maxFileBytes: MAX_FILE_BYTES,
    minReasonLength: MIN_REASON_LENGTH,
  };
}
