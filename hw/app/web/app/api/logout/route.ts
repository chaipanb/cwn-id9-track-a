import {cookies} from 'next/headers';import {SESSION_COOKIE,hashSessionToken,clearedCookieOptions} from '../../../lib/auth';import {Pool} from 'pg';
const g=globalThis as typeof globalThis&{__sitegatePgPool?:Pool};
export async function POST(){const jar=await cookies(),token=jar.get(SESSION_COOKIE)?.value;if(token)await (g.__sitegatePgPool??=new Pool({connectionString:process.env.DATABASE_URL})).query('DELETE FROM sessions WHERE token_hash=$1',[hashSessionToken(token)]);jar.set(SESSION_COOKIE,'',clearedCookieOptions());return Response.redirect(new URL('/login','http://localhost'),303)}
