/**
 * /results — FR-04 · G8 · G12 (DESIGN.md §7 ส่วนที่ 4).
 *
 * - One `result-row` per item the user may see (staff → own unit, reviewer → all),
 *   newest first, on a single page (no paging, ≥300 rows).
 * - `override-open` only for users who may override (reviewer1), only on items with a
 *   final, overridable status (OK · WARN · ALERT · INVALID). The dialog
 *   (`override-status` · `override-reason` · `override-submit` · `override-error`) is
 *   server-rendered from `?override=<id>` and posts to a Server Action, so it works
 *   with or without client JS. `original_status` is never touched (G8).
 * - Auto-refresh: a small client script reloads the page (3 s while items are still
 *   QUEUED/PROCESSING, 10 s otherwise) unless the override dialog is open or the
 *   user is interacting with a form.
 * - Not logged in → redirect /login · logged in without `view_results` → redirect /login.
 * - `build-stamp` footer: STUDENT_TAG · AI_MODE · short commit · server UTC time
 *   (+ Vast.ai instance id when AI_MODE=gpu).
 *
 * Self-contained: reads the DB directly with the shared pg Pool
 * (`globalThis.__sitegatePgPool`, same as /api/submit).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import Link from 'next/link';
import Script from 'next/script';
import { redirect } from 'next/navigation';
import { Pool } from 'pg';
import { can, visibleUnits, type Principal } from '../../lib/access';
import { SESSION_COOKIE, hashSessionToken, toPrincipal } from '../../lib/auth';
import { OVERRIDE_STATUSES, clientLimits, validateOverride } from '../../lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const metadata = { title: 'ผลการตรวจ · SiteGate' };

// ---------------------------------------------------------------------------
// DB + session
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

async function currentPrincipal(): Promise<Principal | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const { rows } = await pool().query(
    `SELECT u.id, u.username, u.role, u.unit_code
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashSessionToken(token)],
  );
  return rows[0] ? toPrincipal(rows[0]) : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OVERRIDABLE: readonly string[] = OVERRIDE_STATUSES; // OK · WARN · ALERT · INVALID
const PENDING = ['QUEUED', 'PROCESSING'];
/** Safety cap only; far above the ≥300 rows the page must show at once. */
const MAX_ROWS = Number(process.env.RESULTS_MAX_ROWS) || 20000;

interface ItemRow {
  id: string;
  filename: string;
  unit_code: string;
  urgent: boolean;
  status: string;
  original_status: string | null;
  seq: number | null;
  attempts: number;
  cnt_p: number;
  cnt_nh: number;
  cnt_nm: number;
  cnt_nv: number;
  x_upstream: string | null;
  x_request_id: string | null;
  last_error: string | null;
  created_at: Date;
  finished_at: Date | null;
  override_count: number;
}

async function loadItems(units: string[]): Promise<ItemRow[]> {
  if (units.length === 0) return [];
  const { rows } = await pool().query(
    `SELECT i.id, i.filename, i.unit_code, i.urgent, i.status, i.original_status, i.seq,
            i.attempts, i.cnt_p, i.cnt_nh, i.cnt_nm, i.cnt_nv, i.x_upstream, i.x_request_id,
            i.last_error, i.created_at, i.finished_at,
            (SELECT count(*)::int FROM overrides o WHERE o.item_id = i.id) AS override_count
       FROM items i
      WHERE i.unit_code = ANY($1::text[])
      ORDER BY i.created_at DESC, i.enqueue_order DESC
      LIMIT $2`,
    [units, MAX_ROWS],
  );
  return rows as ItemRow[];
}

// ---------------------------------------------------------------------------
// G8 — override (Server Action)
// ---------------------------------------------------------------------------

type OverrideResult = { ok: true } | { ok: false; message: string };

async function applyOverride(itemId: string, status: unknown, reason: unknown): Promise<OverrideResult> {
  const p = await currentPrincipal();
  if (!p) return { ok: false, message: 'กรุณาเข้าสู่ระบบใหม่' };
  if (!can(p, 'override')) return { ok: false, message: 'ไม่มีสิทธิ์แก้ผล (403)' };
  if (!UUID_RE.test(itemId)) return { ok: false, message: 'ไม่พบรายการ' };
  const check = validateOverride(status, reason);
  if (!check.ok) return { ok: false, message: check.message };

  const client = await pool().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT status, unit_code FROM items WHERE id = $1 FOR UPDATE',
      [itemId],
    );
    const item = rows[0] as { status: string; unit_code: string } | undefined;
    if (!item || !visibleUnits(p).includes(item.unit_code)) {
      await client.query('ROLLBACK');
      return { ok: false, message: 'ไม่พบรายการ' };
    }
    if (!OVERRIDABLE.includes(item.status)) {
      await client.query('ROLLBACK');
      return { ok: false, message: `แก้ผลได้เฉพาะรายการที่มีผลแล้ว (${OVERRIDABLE.join(' · ')})` };
    }
    await client.query(
      `INSERT INTO overrides (item_id, edited_by, status_before, status_after, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [itemId, p.userId, item.status, check.status, check.reason],
    );
    // Only `status` changes; `original_status` stays as first decided (G8).
    await client.query('UPDATE items SET status = $2 WHERE id = $1', [itemId, check.status]);
    await client.query('COMMIT');
    return { ok: true };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('[results] override failed', err);
    return { ok: false, message: 'บันทึกการแก้ผลไม่สำเร็จ ลองใหม่อีกครั้ง' };
  } finally {
    client.release();
  }
}

async function overrideAction(formData: FormData): Promise<void> {
  'use server';
  const itemId = String(formData.get('item_id') ?? '');
  const status = formData.get('status');
  const rawReason = formData.get('reason');
  const reason = typeof rawReason === 'string' ? rawReason : '';
  const result = await applyOverride(itemId, status, reason);
  if (result.ok) redirect(`/results?saved=${encodeURIComponent(itemId)}`);
  const qs = new URLSearchParams({
    override: itemId,
    err: result.message,
    status: typeof status === 'string' ? status : '',
    reason: reason.slice(0, 2000),
  });
  redirect(`/results?${qs.toString()}`);
}

// ---------------------------------------------------------------------------
// build-stamp
// ---------------------------------------------------------------------------

let commitCache: string | undefined;

function shortCommit(): string {
  if (commitCache !== undefined) return commitCache;
  const env =
    process.env.GIT_COMMIT ||
    process.env.COMMIT_SHA ||
    process.env.SOURCE_COMMIT ||
    process.env.BUILD_COMMIT ||
    process.env.NEXT_PUBLIC_GIT_COMMIT ||
    '';
  let sha = env.trim();
  if (!sha) {
    for (const f of ['.git-commit', 'COMMIT', 'BUILD_COMMIT']) {
      try {
        sha = readFileSync(path.join(process.cwd(), f), 'utf8').trim();
        if (sha) break;
      } catch {
        /* not present */
      }
    }
  }
  if (!sha) {
    try {
      sha = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
        cwd: process.cwd(),
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 2000,
      })
        .toString()
        .trim();
    } catch {
      /* no git in the image */
    }
  }
  commitCache = /^[0-9a-f]{4,40}$/i.test(sha) ? sha.slice(0, 7).toLowerCase() : sha ? sha.slice(0, 12) : 'unknown';
  return commitCache;
}

function BuildStamp() {
  const tag = process.env.STUDENT_TAG || 'hw-9a-3j9y6x';
  const mode = process.env.AI_MODE || 'mock';
  const commit = shortCommit();
  const utc = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const instance = mode === 'gpu' ? process.env.VAST_INSTANCE_ID || 'unknown' : '';
  return (
    <footer
      className="sg-stamp"
      data-testid="build-stamp"
      data-student-tag={tag}
      data-ai-mode={mode}
      data-commit={commit}
      data-utc={utc}
      data-instance-id={instance || undefined}
    >
      <span>{tag}</span> · <span>AI_MODE={mode}</span> · <span>commit {commit}</span> ·{' '}
      <span>{utc} UTC</span>
      {mode === 'gpu' ? (
        <>
          {' '}
          · <span>vast instance {instance}</span>
        </>
      ) : null}
    </footer>
  );
}

// ---------------------------------------------------------------------------
// View helpers
// ---------------------------------------------------------------------------

const STATUS_LABEL: Record<string, string> = {
  QUEUED: 'รอคิว',
  PROCESSING: 'กำลังตรวจ',
  OK: 'ผ่าน',
  WARN: 'เตือน',
  ALERT: 'อันตราย',
  INVALID: 'ภาพใช้ไม่ได้',
  ERROR: 'ผิดพลาด',
};

const bkkTime = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function fmtTime(d: Date | null): string {
  return d ? bkkTime.format(d) : '';
}

function one(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? '') : (v ?? '');
}

function StatusBadge({ status }: { status: string | null }) {
  if (!status) return <span className="sg-muted">—</span>;
  return (
    <span className={`sg-badge sg-${status.toLowerCase()}`} title={STATUS_LABEL[status] ?? status}>
      {status}
    </span>
  );
}

function Nav({ p }: { p: Principal }) {
  const links: [string, string, boolean][] = [
    ['/submit', 'ส่งงาน', can(p, 'submit')],
    ['/results', 'ผลการตรวจ', can(p, 'view_results')],
    ['/report', 'รายงานรายวัน', can(p, 'view_report')],
    ['/telemetry', 'สถานะระบบ', can(p, 'view_telemetry')],
  ];
  return (
    <header className="sg-header">
      <a href="/results" className="sg-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="SiteGate" width={36} height={36} />
        <span>SiteGate</span>
      </a>
      <nav className="sg-nav">
        {links
          .filter(([, , ok]) => ok)
          .map(([href, label]) => (
            <a key={href} href={href} className={href === '/results' ? 'sg-active' : undefined}>
              {label}
            </a>
          ))}
      </nav>
      <div className="sg-user">
        <span>
          {p.username} · {p.role}
          {p.unit ? ` · ${p.unit}` : ''}
        </span>
        <form method="post" action="/api/logout">
          <button type="submit" className="sg-link-btn">
            ออกจากระบบ
          </button>
        </form>
      </div>
    </header>
  );
}

function OverrideDialog({
  item,
  error,
  status,
  reason,
}: {
  item: ItemRow | null;
  error: string;
  status: string;
  reason: string;
}) {
  const overridable = !!item && OVERRIDABLE.includes(item.status);
  const fallback = item ? OVERRIDABLE.find((s) => s !== item.status) ?? OVERRIDABLE[0] : OVERRIDABLE[0];
  const selected = OVERRIDABLE.includes(status) ? status : fallback;
  const message = error || (!item ? 'ไม่พบรายการ' : !overridable ? `รายการนี้ยังแก้ผลไม่ได้ (สถานะ ${item.status})` : '');
  const minLen = clientLimits().minReasonLength;
  return (
    <div className="sg-overlay">
      <div
        className="sg-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="override-title"
        data-testid="override-dialog"
      >
        <h2 id="override-title">แก้ผลการตรวจ</h2>
        {item ? (
          <p className="sg-dialog-meta">
            <strong>{item.filename}</strong> · {item.unit_code} · สถานะปัจจุบัน <StatusBadge status={item.status} /> ·
            ผลเดิมจากระบบ <StatusBadge status={item.original_status} />
          </p>
        ) : null}
        <form action={overrideAction} className="sg-form">
          <input type="hidden" name="item_id" value={item?.id ?? ''} />
          <label>
            สถานะใหม่
            <select name="status" data-testid="override-status" defaultValue={selected}>
              {OVERRIDABLE.map((s) => (
                <option key={s} value={s}>
                  {s} · {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label>
            เหตุผล (อย่างน้อย {minLen} ตัวอักษร)
            <textarea
              name="reason"
              data-testid="override-reason"
              rows={3}
              defaultValue={reason}
              placeholder="เช่น ตรวจภาพซ้ำแล้ว ผู้ปฏิบัติงานสวมหน้ากากครบ"
            />
          </label>
          {message ? (
            <p className="sg-error" role="alert" data-testid="override-error">
              {message}
            </p>
          ) : null}
          <div className="sg-dialog-actions">
            <Link href="/results" scroll={false} prefetch={false} className="sg-btn sg-btn-ghost">
              ยกเลิก
            </Link>
            <button type="submit" className="sg-btn" data-testid="override-submit" disabled={!overridable}>
              บันทึกการแก้ผล
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Auto-refresh (installed once per document; survives client-side navigation).
 * Reloads only while on /results, the override dialog is closed, the tab is
 * visible and the user has not just interacted with the page.
 */
const AUTO_REFRESH_JS = `(function(){
  if (window.__sgResultsRefresh) return;
  window.__sgResultsRefresh = true;
  var stamp = null, since = Date.now(), busyUntil = 0;
  function busy(){ busyUntil = Date.now() + 4000; }
  document.addEventListener('pointerdown', busy, true);
  document.addEventListener('keydown', busy, true);
  setInterval(function(){
    if (location.pathname !== '/results') return;
    var t = document.querySelector('[data-testid="results-table"]');
    if (!t) return;
    var s = t.getAttribute('data-rendered-at');
    if (s !== stamp) { stamp = s; since = Date.now(); }
    if (document.querySelector('[data-testid="override-dialog"]')) return;
    if (document.visibilityState === 'hidden') return;
    var a = document.activeElement;
    if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) return;
    if (Date.now() < busyUntil) return;
    var period = Number(t.getAttribute('data-pending')) > 0 ? 3000 : 10000;
    if (Date.now() - since >= period) { since = Date.now(); location.reload(); }
  }, 1000);
})();`;

const CSS = `
.sg-page{font-family:system-ui,-apple-system,"Segoe UI","Noto Sans Thai",sans-serif;color:#1d2330;background:#f5f6f8;min-height:100vh;display:flex;flex-direction:column}
.sg-header{display:flex;align-items:center;gap:24px;padding:10px 24px;background:#14213d;color:#fff}
.sg-brand{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font-weight:700;font-size:18px}
.sg-brand img{border-radius:6px;background:#fff}
.sg-nav{display:flex;gap:4px;flex:1}
.sg-nav a{color:#cfd6e4;text-decoration:none;padding:6px 12px;border-radius:6px}
.sg-nav a:hover{background:rgba(255,255,255,.08);color:#fff}
.sg-nav a.sg-active{background:#fca311;color:#14213d;font-weight:600}
.sg-user{display:flex;align-items:center;gap:12px;font-size:14px;color:#cfd6e4}
.sg-link-btn{background:none;border:1px solid rgba(255,255,255,.3);color:#fff;border-radius:6px;padding:4px 10px;cursor:pointer}
.sg-main{flex:1;padding:20px 24px;max-width:1600px;width:100%;margin:0 auto;box-sizing:border-box}
.sg-title{display:flex;align-items:baseline;gap:16px;flex-wrap:wrap;margin-bottom:12px}
.sg-title h1{font-size:22px;margin:0}
.sg-summary{display:flex;gap:8px;flex-wrap:wrap;font-size:13px}
.sg-chip{background:#fff;border:1px solid #dde1e8;border-radius:999px;padding:2px 10px}
.sg-notice{background:#e8f5e9;border:1px solid #a5d6a7;color:#1b5e20;padding:8px 12px;border-radius:6px;margin-bottom:12px}
.sg-table-wrap{background:#fff;border:1px solid #dde1e8;border-radius:8px;overflow:auto}
.sg-table{border-collapse:collapse;width:100%;font-size:13px}
.sg-table th{position:sticky;top:0;background:#eef1f5;text-align:left;font-weight:600;padding:8px;border-bottom:1px solid #dde1e8;white-space:nowrap}
.sg-table td{padding:6px 8px;border-bottom:1px solid #eef0f3;vertical-align:middle}
.sg-table tr.sg-saved td{background:#fff8e1}
.sg-file{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}
.sg-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#4a5263}
.sg-num{text-align:right;font-variant-numeric:tabular-nums}
.sg-muted{color:#8a93a3}
.sg-badge{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:600;letter-spacing:.02em}
.sg-ok{background:#e3f6e8;color:#1e7b34}.sg-warn{background:#fff4d6;color:#8a5a00}.sg-alert{background:#fde2e1;color:#b3261e}
.sg-invalid{background:#ece9f7;color:#5b3fa8}.sg-error{color:#b3261e}.sg-badge.sg-error{background:#f3e0e0;color:#8c1d18}
.sg-queued{background:#eef1f5;color:#4a5263}.sg-processing{background:#e1efff;color:#1d5bbf}
.sg-urgent{background:#b3261e;color:#fff;border-radius:4px;padding:0 6px;font-size:11px;font-weight:700}
.sg-btn{display:inline-block;background:#14213d;color:#fff;border:0;border-radius:6px;padding:6px 14px;font-size:14px;cursor:pointer;text-decoration:none}
.sg-btn[disabled]{opacity:.5;cursor:not-allowed}
.sg-btn-sm{padding:3px 10px;font-size:12px}
.sg-btn-ghost{background:#fff;color:#14213d;border:1px solid #c4cad6}
.sg-empty{padding:32px;text-align:center;color:#6b7385}
.sg-overlay{position:fixed;inset:0;background:rgba(20,33,61,.45);display:flex;align-items:center;justify-content:center;z-index:50;padding:16px}
.sg-dialog{background:#fff;border-radius:10px;padding:20px 24px;width:min(520px,100%);box-shadow:0 12px 40px rgba(0,0,0,.25)}
.sg-dialog h2{margin:0 0 8px;font-size:18px}
.sg-dialog-meta{font-size:13px;color:#4a5263;margin:0 0 12px;line-height:1.8}
.sg-form{display:flex;flex-direction:column;gap:12px}
.sg-form label{display:flex;flex-direction:column;gap:4px;font-size:14px;font-weight:600}
.sg-form select,.sg-form textarea{font:inherit;font-weight:400;padding:6px 8px;border:1px solid #c4cad6;border-radius:6px}
.sg-form p.sg-error{margin:0;font-size:14px;background:#fdecea;border:1px solid #f5c2c0;padding:6px 10px;border-radius:6px}
.sg-dialog-actions{display:flex;justify-content:flex-end;gap:8px}
.sg-stamp{padding:10px 24px;font-size:12px;color:#6b7385;border-top:1px solid #dde1e8;background:#fff;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
`;

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ResultsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const p = await currentPrincipal();
  if (!p) redirect('/login?next=/results');
  if (!can(p, 'view_results')) redirect('/login?error=forbidden&next=/results');

  const sp = (await searchParams) ?? {};
  const canOverride = can(p, 'override');
  const items = await loadItems(visibleUnits(p));

  const overrideId = canOverride ? one(sp.override) : '';
  const dialogItem = overrideId ? (items.find((r) => r.id === overrideId) ?? null) : null;
  const savedId = one(sp.saved);

  const counts: Record<string, number> = {};
  for (const r of items) counts[r.status] = (counts[r.status] ?? 0) + 1;
  const pending = items.filter((r) => PENDING.includes(r.status)).length;
  const renderedAt = Date.now();

  return (
    <div className="sg-page">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <Nav p={p} />
      <main className="sg-main">
        <div className="sg-title">
          <h1>ผลการตรวจ</h1>
          <div className="sg-summary" data-testid="results-summary">
            <span className="sg-chip">ทั้งหมด {items.length}</span>
            <span className="sg-chip">รอผล {pending}</span>
            {['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'].map((s) => (
              <span key={s} className="sg-chip">
                {s} {counts[s] ?? 0}
              </span>
            ))}
            <span className="sg-chip sg-muted">
              {p.role === 'reviewer' ? 'ทุกหน่วยงาน' : `หน่วยงาน ${p.unit}`} · อัปเดตอัตโนมัติ
            </span>
          </div>
        </div>

        {savedId ? (
          <div className="sg-notice" role="status" data-testid="override-saved">
            บันทึกการแก้ผลแล้ว (ผลเดิมจากระบบยังเก็บไว้)
          </div>
        ) : null}

        <div className="sg-table-wrap">
          <table
            className="sg-table"
            data-testid="results-table"
            data-pending={pending}
            data-rendered-at={renderedAt}
          >
            <thead>
              <tr>
                <th>เวลาส่ง</th>
                <th>ไฟล์</th>
                <th>หน่วยงาน</th>
                <th>ด่วน</th>
                <th>สถานะ</th>
                <th>ผลเดิม</th>
                <th className="sg-num">seq</th>
                <th className="sg-num">ครั้งที่ส่ง</th>
                <th className="sg-num">P</th>
                <th className="sg-num">NH</th>
                <th className="sg-num">NM</th>
                <th className="sg-num">NV</th>
                <th>upstream</th>
                <th>request id</th>
                {canOverride ? <th>แก้ผล</th> : null}
              </tr>
            </thead>
            <tbody>
              {items.map((r) => {
                const final = !PENDING.includes(r.status);
                return (
                  <tr
                    key={r.id}
                    data-testid="result-row"
                    data-id={r.id}
                    data-item={r.filename}
                    data-unit={r.unit_code}
                    data-urgent={r.urgent ? 'true' : 'false'}
                    data-status={r.status}
                    data-original-status={r.original_status ?? ''}
                    data-seq={r.seq === null || r.seq === undefined ? '' : String(r.seq)}
                    data-attempts={String(r.attempts ?? 0)}
                    data-upstream={r.x_upstream ?? ''}
                    data-request-id={r.x_request_id ?? ''}
                    className={r.id === savedId ? 'sg-saved' : undefined}
                  >
                    <td className="sg-mono">{fmtTime(r.created_at)}</td>
                    <td className="sg-file" title={r.last_error ?? undefined}>
                      {r.filename}
                    </td>
                    <td>{r.unit_code}</td>
                    <td>{r.urgent ? <span className="sg-urgent">ด่วน</span> : <span className="sg-muted">—</span>}</td>
                    <td>
                      <StatusBadge status={r.status} />
                      {r.override_count > 0 ? <span className="sg-muted"> (แก้ผล)</span> : null}
                    </td>
                    <td>
                      <StatusBadge status={r.original_status} />
                    </td>
                    <td className="sg-num">{r.seq ?? ''}</td>
                    <td className="sg-num">{r.attempts}</td>
                    <td className="sg-num">{final && r.status !== 'ERROR' ? r.cnt_p : ''}</td>
                    <td className="sg-num">{final && r.status !== 'ERROR' ? r.cnt_nh : ''}</td>
                    <td className="sg-num">{final && r.status !== 'ERROR' ? r.cnt_nm : ''}</td>
                    <td className="sg-num">{final && r.status !== 'ERROR' ? r.cnt_nv : ''}</td>
                    <td className="sg-mono">{r.x_upstream ?? ''}</td>
                    <td className="sg-mono">{r.x_request_id ?? ''}</td>
                    {canOverride ? (
                      <td>
                        {OVERRIDABLE.includes(r.status) ? (
                          <Link
                            href={`/results?override=${r.id}`}
                            scroll={false}
                            prefetch={false}
                            className="sg-btn sg-btn-sm"
                            data-testid="override-open"
                          >
                            แก้ผล
                          </Link>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {items.length === 0 ? <div className="sg-empty">ยังไม่มีรายการ</div> : null}
        </div>
      </main>

      {canOverride && overrideId ? (
        <OverrideDialog item={dialogItem} error={one(sp.err)} status={one(sp.status)} reason={one(sp.reason)} />
      ) : null}

      <BuildStamp />
      <Script id="sg-results-autorefresh" strategy="afterInteractive">
        {AUTO_REFRESH_JS}
      </Script>
    </div>
  );
}
