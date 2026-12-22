import { cookies } from 'next/headers';
import { Pool } from 'pg';
import { apiAccess, type Principal } from '../../../lib/access';
import { SESSION_COOKIE, hashSessionToken, toPrincipal } from '../../../lib/auth';
import { bangkokDate, csvFilename, summarize, toCsv } from '../../../lib/report';

export const dynamic = 'force-dynamic';
const g = globalThis as typeof globalThis & { __sitegatePgPool?: Pool };

export async function GET() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return new Response('Unauthorized', { status: 401 });
  const pool = g.__sitegatePgPool ??= new Pool({ connectionString: process.env.DATABASE_URL });
  const { rows: users } = await pool.query('SELECT u.id,u.username,u.role,u.unit_code FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()', [hashSessionToken(token)]);
  const principal: Principal | null = users[0] ? toPrincipal(users[0]) : null;
  if (apiAccess('/api/report', principal) !== 200) return new Response('Forbidden', { status: principal ? 403 : 401 });
  const date = bangkokDate();
  const { rows } = await pool.query("SELECT unit_code AS unit,status,count(*)::int AS count FROM items WHERE submit_date=$1 AND status IN ('OK','WARN','ALERT','INVALID','ERROR') GROUP BY unit_code,status", [date]);
  return new Response(toCsv(summarize(date, rows)), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${csvFilename(date)}"` } });
}
