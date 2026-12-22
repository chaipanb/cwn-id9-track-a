/**
 * G12 — role-based access control. Pure module (edge-safe): usable from
 * middleware, server components, API routes and tests.
 *
 * staff    → submit + view results of own unit only
 * reviewer → view all units, override results, daily report (+ CSV)
 * admin    → /telemetry only
 */

export type Role = 'staff' | 'reviewer' | 'admin';
export const ROLES: readonly Role[] = ['staff', 'reviewer', 'admin'];
export const UNITS = ['U1', 'U2'] as const;
export type Unit = (typeof UNITS)[number];

export interface Principal {
  userId?: number;
  username: string;
  role: Role;
  /** Unit of a staff user; null for reviewer / admin. */
  unit: string | null;
}

export type Action = 'submit' | 'view_results' | 'override' | 'view_report' | 'view_telemetry';

const MATRIX: Readonly<Record<Role, readonly Action[]>> = {
  staff: ['submit', 'view_results'],
  reviewer: ['view_results', 'override', 'view_report'],
  admin: ['view_telemetry'],
};

export function isRole(v: unknown): v is Role {
  return typeof v === 'string' && (ROLES as readonly string[]).includes(v);
}

export function can(p: Principal | null | undefined, action: Action): boolean {
  if (!p || !isRole(p.role)) return false;
  if (p.role === 'staff' && !p.unit) return false;
  return MATRIX[p.role].includes(action);
}

/** Units whose items `p` may see on /results ([] = none). */
export function visibleUnits(p: Principal | null | undefined): string[] {
  if (!can(p, 'view_results')) return [];
  if (p!.role === 'reviewer') return [...UNITS];
  return [p!.unit as string];
}

export function canSeeUnit(p: Principal | null | undefined, unit: string): boolean {
  return visibleUnits(p).includes(unit);
}

/** Unit a staff user submits for — always from the session, never from the client. */
export function submitUnit(p: Principal | null | undefined): string | null {
  return can(p, 'submit') ? (p!.unit as string) : null;
}

/** Landing page after login. */
export function homePath(p: Principal): string {
  switch (p.role) {
    case 'staff':
      return '/submit';
    case 'reviewer':
      return '/results';
    case 'admin':
      return '/telemetry';
  }
}

export type PageDecision = 'allow' | 'login' | 'forbidden';

const PAGE_ACTIONS: readonly [string, Action][] = [
  ['/submit', 'submit'],
  ['/results', 'view_results'],
  ['/report', 'view_report'],
  ['/telemetry', 'view_telemetry'],
];

function matchPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + '/') || pathname.startsWith(prefix + '?');
}

/** Page guard: 'login' → redirect to /login · 'forbidden' → 403 (or redirect). */
export function pageAccess(pathname: string, p: Principal | null | undefined): PageDecision {
  if (matchPrefix(pathname, '/login')) return 'allow';
  if (!p) return 'login';
  for (const [prefix, action] of PAGE_ACTIONS) {
    if (matchPrefix(pathname, prefix)) return can(p, action) ? 'allow' : 'forbidden';
  }
  return 'allow';
}

export type ApiDecision = 200 | 401 | 403;

/** Public API routes (no session needed). /api/test/* is guarded by X-Test-Key instead. */
const PUBLIC_API = ['/api/health', '/api/login', '/api/logout', '/api/auth', '/api/test', '/api/limits'];

const API_ACTIONS: readonly [string, Action][] = [
  ['/api/submit', 'submit'],
  ['/api/override', 'override'],
  ['/api/overrides', 'override'],
  ['/api/results', 'view_results'],
  ['/api/report', 'view_report'],
  ['/api/telemetry', 'view_telemetry'],
];

/**
 * API guard. Routes under /api/items/<id>/override need `override`,
 * other /api/items routes need `view_results` (plus a per-item unit check).
 */
export function apiAccess(pathname: string, p: Principal | null | undefined): ApiDecision {
  if (PUBLIC_API.some((prefix) => matchPrefix(pathname, prefix))) return 200;
  if (!p) return 401;
  if (/^\/api\/items\/[^/]+\/override\/?$/.test(pathname)) return can(p, 'override') ? 200 : 403;
  if (matchPrefix(pathname, '/api/items')) return can(p, 'view_results') ? 200 : 403;
  for (const [prefix, action] of API_ACTIONS) {
    if (matchPrefix(pathname, prefix)) return can(p, action) ? 200 : 403;
  }
  return 200;
}
