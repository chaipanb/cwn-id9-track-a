/**
 * POST /api/submit — FR-02 / FR-03 (G1 · G2 · G3 · G6 · G12).
 *
 * Flow (DESIGN.md §6):
 *   1. G12: session → principal; only `staff` with a unit may submit (401 / 403).
 *      The unit always comes from the session, never from the client.
 *   2. G1 · G2 · G3 on the whole batch (rules.validateBatch) → 400, nothing saved.
 *      G2 uses magic bytes (JPEG FF D8 FF · PNG 89 50 4E 47 0D 0A 1A 0A) and
 *      size ≤ MAX_FILE_BYTES (5,242,880); the browser MIME type is ignored.
 *   3. One transaction: pg_advisory_xact_lock(SUBMIT_ADVISORY_LOCK) → for a
 *      normal batch count P (normal QUEUED + PROCESSING system-wide) → G6
 *      (rules.checkQueueCap) → 429 + Retry-After + ROLLBACK, nothing saved.
 *      Urgent batches are neither counted nor rejected by G6.
 *   4. INSERT batches + items (status QUEUED, attempts 0, seq NULL, urgent,
 *      unit of the submitter, submit_date = Bangkok date) → COMMIT → 201.
 *
 * Every number comes from web/lib/rules.ts so BUG_MODE=1 is honoured.
 * Images are stored in items.image_bytes (bytea) inside the same transaction,
 * so a rejected batch never leaves files behind.
 */
import { Pool, type PoolClient } from 'pg';
import {
  SUBMIT_ADVISORY_LOCK,
  checkQueueCap,
  validateBatch,
  type SubmittedFile,
} from '../../../lib/rules';
import { apiAccess, submitUnit, type Principal } from '../../../lib/access';
import { SESSION_COOKIE, hashSessionToken, toPrincipal } from '../../../lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ---------------------------------------------------------------------------
// DB pool (shared across hot reloads / route modules through globalThis)
// ---------------------------------------------------------------------------

const globalForPg = globalThis as unknown as { __sitegatePgPool?: Pool };

function pool(): Pool {
  if (!globalForPg.__sitegatePgPool) {
    globalForPg.__sitegatePgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.PG_POOL_MAX) || 10,
    });
  }
  return globalForPg.__sitegatePgPool;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function json(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() !== name) continue;
    const raw = part.slice(i + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

/** Resolve the session cookie to a principal (null = not logged in / expired). */
async function sessionPrincipal(req: Request): Promise<Principal | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const { rows } = await pool().query(
    `SELECT u.id, u.username, u.role, u.unit_code
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashSessionToken(token)],
  );
  return rows[0] ? toPrincipal(rows[0]) : null;
}

/** Checkbox / JSON-ish truthy values for the urgent flag. */
function parseUrgent(v: FormDataEntryValue | null): boolean {
  if (v === null || typeof v !== 'string') return false;
  return ['1', 'true', 'on', 'yes'].includes(v.trim().toLowerCase());
}

/** File name without any client-side path (data-item shows this value). */
function baseName(name: string): string {
  const base = String(name ?? '').split(/[\\/]/).pop() ?? '';
  return base.trim() || 'image';
}

function isFile(v: FormDataEntryValue): v is File {
  return typeof v === 'object' && v !== null && typeof (v as File).arrayBuffer === 'function';
}

async function rollback(client: PoolClient): Promise<void> {
  try {
    await client.query('ROLLBACK');
  } catch {
    /* connection is released (and discarded) by the caller */
  }
}

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------

export async function POST(req: Request): Promise<Response> {
  // 1. G12 — staff only, unit from the session.
  let principal: Principal | null;
  try {
    principal = await sessionPrincipal(req);
  } catch (err) {
    console.error('[api/submit] session lookup failed', err);
    return json({ error: 'ระบบฐานข้อมูลไม่พร้อม' }, 503);
  }
  const decision = apiAccess('/api/submit', principal);
  if (decision === 401) return json({ error: 'กรุณาเข้าสู่ระบบ' }, 401);
  const unit = submitUnit(principal);
  if (decision === 403 || !unit || principal?.userId === undefined) {
    return json({ error: 'ไม่มีสิทธิ์ส่งงาน' }, 403);
  }

  // Parse multipart body. Every File entry counts (field name `files` from the UI).
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: 'รูปแบบคำขอไม่ถูกต้อง (ต้องเป็น multipart/form-data)', code: 'BAD_REQUEST' }, 400);
  }
  const urgent = parseUrgent(form.get('urgent'));
  const uploads: File[] = [];
  for (const [, value] of form.entries()) {
    if (isFile(value)) uploads.push(value);
  }

  // 2. G1 · G2 · G3 — whole batch on the real bytes, before touching the database.
  const bodies = await Promise.all(uploads.map(async (f) => Buffer.from(await f.arrayBuffer())));
  const submitted: SubmittedFile[] = uploads.map((f, i) => ({
    name: baseName(f.name),
    size: bodies[i].length,
    head: bodies[i].subarray(0, 8),
  }));
  const check = validateBatch(submitted, urgent);
  if (!check.ok) {
    return json({ error: check.message, code: check.code, ...(check.file ? { file: check.file } : {}) }, 400);
  }
  const n = submitted.length;

  // 3–4. One transaction: advisory lock → G6 → INSERT.
  let client: PoolClient;
  try {
    client = await pool().connect();
  } catch (err) {
    console.error('[api/submit] cannot connect to database', err);
    return json({ error: 'ระบบฐานข้อมูลไม่พร้อม' }, 503);
  }
  let broken = false;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [SUBMIT_ADVISORY_LOCK]);

    if (!urgent) {
      const { rows } = await client.query<{ p: number }>(
        `SELECT count(*)::int AS p FROM items
          WHERE urgent = false AND status IN ('QUEUED', 'PROCESSING')`,
      );
      const pending = rows[0]?.p ?? 0;
      const cap = checkQueueCap(pending, n, urgent);
      if (!cap.ok) {
        await rollback(client);
        return json(
          { error: cap.message, code: 'QUEUE_FULL', retry_after: cap.retryAfter, pending },
          cap.status,
          { 'Retry-After': String(cap.retryAfter) },
        );
      }
    }

    const batch = await client.query<{ id: string }>(
      `INSERT INTO batches (unit_code, submitted_by, urgent, item_count)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [unit, principal!.userId, urgent, n],
    );
    const batchId = batch.rows[0].id;

    // One multi-row INSERT keeps enqueue_order in file order.
    const values: unknown[] = [];
    const tuples: string[] = [];
    for (let i = 0; i < n; i++) {
      const b = values.length;
      values.push(batchId, unit, submitted[i].name, check.mimes[i], bodies[i].length, bodies[i], urgent);
      tuples.push(
        `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7}, 'QUEUED', 0, NULL, ` +
          `(now() AT TIME ZONE 'Asia/Bangkok')::date)`,
      );
    }
    const inserted = await client.query<{ id: string; filename: string; enqueue_order: string }>(
      `INSERT INTO items (batch_id, unit_code, filename, mime_type, size_bytes, image_bytes, urgent,
                          status, attempts, seq, submit_date)
       VALUES ${tuples.join(', ')}
       RETURNING id, filename, enqueue_order`,
      values,
    );
    // Wake the dispatcher (delivered on COMMIT; harmless if nobody listens).
    await client.query(`SELECT pg_notify('sitegate_outbox', $1)`, [batchId]);
    await client.query('COMMIT');

    const items = inserted.rows
      .sort((a, b) => Number(a.enqueue_order) - Number(b.enqueue_order))
      .map((r) => ({ id: r.id, filename: r.filename, status: 'QUEUED' }));
    return json({ ok: true, batch_id: batchId, unit, urgent, count: n, items }, 201);
  } catch (err) {
    broken = true;
    await rollback(client);
    console.error('[api/submit] transaction failed', err);
    return json({ error: 'บันทึกงานไม่สำเร็จ กรุณาลองใหม่' }, 500);
  } finally {
    client.release(broken ? true : undefined);
  }
}

/** Other methods are not supported on this route. */
export function GET(): Response {
  return json({ error: 'Method Not Allowed' }, 405, { Allow: 'POST' });
}
