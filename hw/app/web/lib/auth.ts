/**
 * Authentication helpers (FR-01): password hashing, session tokens, cookie options.
 * Node runtime only (uses node:crypto) — middleware should use access.ts and only
 * check for the cookie; route handlers / server components resolve the session.
 *
 * Sessions: the cookie carries a random token; the DB stores only sha256(token)
 * in `sessions.token_hash` together with `user_id` and `expires_at`.
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Principal, Role } from './access';

export const SESSION_COOKIE = 'sitegate_session';
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 32;

/** Format: scrypt$N$r$p$saltB64$hashB64 */
export function hashPassword(password: string, salt: Buffer = randomBytes(16)): string {
  const hash = scryptSync(password.normalize('NFC'), salt, KEY_LEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return ['scrypt', SCRYPT_N, SCRYPT_R, SCRYPT_P, salt.toString('base64'), hash.toString('base64')].join('$');
}

export function verifyPassword(password: string, stored: string): boolean {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const N = Number(n);
  const R = Number(r);
  const P = Number(p);
  if (![N, R, P].every((x) => Number.isInteger(x) && x > 0)) return false;
  const expected = Buffer.from(hashB64, 'base64');
  if (expected.length === 0) return false;
  let actual: Buffer;
  try {
    actual = scryptSync(password.normalize('NFC'), Buffer.from(saltB64, 'base64'), expected.length, {
      N,
      r: R,
      p: P,
      maxmem: 64 * 1024 * 1024,
    });
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** New random session token (goes into the cookie only). */
export function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Value stored in `sessions.token_hash`. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function sessionExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
}

/** Options for `cookies().set(SESSION_COOKIE, token, options)` (HttpOnly). */
export function sessionCookieOptions(secure = process.env.COOKIE_SECURE === '1') {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}

/** Options that clear the session cookie on logout. */
export function clearedCookieOptions() {
  return { ...sessionCookieOptions(), maxAge: 0 };
}

/** Constant-time compare for header secrets such as X-Test-Key. */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb) && a.length === b.length;
}

/** Test API gate: ENABLE_TEST_API=1 and matching X-Test-Key. */
export function testApiAllowed(headerKey: string | null | undefined): boolean {
  if (process.env.ENABLE_TEST_API?.trim() !== '1') return false;
  const expected = process.env.TEST_KEY;
  if (!expected) return false;
  return safeEqual(headerKey, expected);
}

export interface SeedAccount {
  username: string;
  role: Role;
  unit: string | null;
}

/** Test accounts (DESIGN.md §7 part 2). Password comes from {@link seedPassword}. */
export const SEED_ACCOUNTS: readonly SeedAccount[] = [
  { username: 'staff1', role: 'staff', unit: 'U1' },
  { username: 'staff2', role: 'staff', unit: 'U2' },
  { username: 'reviewer1', role: 'reviewer', unit: null },
  { username: 'admin1', role: 'admin', unit: null },
];

/** Password for seeded accounts; the documented default applies to mock mode only. */
export function seedPassword(): string {
  return process.env.SEED_PASSWORD || 'Hw-test-pass';
}

/** Build a Principal from a DB user row. */
export function toPrincipal(row: { id?: number; username: string; role: string; unit_code?: string | null }): Principal | null {
  if (row.role !== 'staff' && row.role !== 'reviewer' && row.role !== 'admin') return null;
  return { userId: row.id, username: row.username, role: row.role, unit: row.unit_code ?? null };
}
