import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Pool } from 'pg';
import { SESSION_COOKIE, hashSessionToken, toPrincipal } from '../../lib/auth';
import { can } from '../../lib/access';
import SubmitForm from './submit-form';

const g = globalThis as typeof globalThis & { __sitegatePgPool?: Pool };

export default async function Submit() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect('/login');
  const { rows } = await (g.__sitegatePgPool ??= new Pool({ connectionString: process.env.DATABASE_URL })).query(
    'SELECT u.id,u.username,u.role,u.unit_code FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',
    [hashSessionToken(token)],
  );
  if (!can(rows[0] && toPrincipal(rows[0]), 'submit')) redirect('/login');
  return <SubmitForm />;
}
