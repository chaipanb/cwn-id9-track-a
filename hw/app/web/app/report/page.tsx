import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Pool } from 'pg';
import { can, type Principal } from '../../lib/access';
import { SESSION_COOKIE, hashSessionToken, toPrincipal } from '../../lib/auth';
import { bangkokDate, reportRowAttrs, summarize } from '../../lib/report';
import Script from 'next/script';

export const dynamic = 'force-dynamic';
const g = globalThis as typeof globalThis & { __sitegatePgPool?: Pool };

export default async function Report() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect('/login');
  const pool = g.__sitegatePgPool ??= new Pool({ connectionString: process.env.DATABASE_URL });
  const { rows: users } = await pool.query('SELECT u.id,u.username,u.role,u.unit_code FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()', [hashSessionToken(token)]);
  const principal = users[0] ? toPrincipal(users[0]) : null;
  if (!can(principal, 'view_report')) redirect('/login');
  const date = bangkokDate();
  const { rows } = await pool.query("SELECT unit_code AS unit,status,count(*)::int AS count FROM items WHERE submit_date=$1 AND status IN ('OK','WARN','ALERT','INVALID','ERROR') GROUP BY unit_code,status", [date]);
  const reportRows = summarize(date, rows);
  const pending = await pool.query("SELECT EXISTS(SELECT 1 FROM items WHERE submit_date=$1 AND status IN ('QUEUED','PROCESSING')) AS value", [date]);
  return <section><h1>รายงานประจำวัน</h1><table><thead><tr><th>หน่วยงาน</th><th>ทั้งหมด</th><th>ผ่าน</th><th>เตือน</th><th>เตือนแดง</th><th>ไม่ถูกต้อง</th><th>ผิดพลาด</th><th>อัตราผ่าน</th></tr></thead><tbody>{reportRows.map((r) => <tr key={r.unit} data-testid="report-row" {...reportRowAttrs(r)}><td>{r.unit}</td><td>{r.total}</td><td>{r.ok}</td><td>{r.warn}</td><td>{r.alert}</td><td>{r.invalid}</td><td>{r.error}</td><td>{r.okRate}%</td></tr>)}</tbody></table><a data-testid="report-export-csv" href="/api/report.csv">ดาวน์โหลด CSV</a>
    {pending.rows[0]?.value && <Script id="report-refresh" strategy="afterInteractive">{`setTimeout(() => location.reload(), 1500)`}</Script>}
  </section>;
}
