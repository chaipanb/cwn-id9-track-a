/**
 * Daily report per unit (G9 · G10 · G11). Pure module; numbers come from rules.ts.
 * `report-row` and the CSV must be built from the same ReportRow values.
 */
import { CSV_COLUMNS, okRate10, formatRate10, rateAlert } from './rules';
import type { FinalStatus } from './rules';
import { UNITS } from './access';

export const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000; // Asia/Bangkok, no DST

/** YYYY-MM-DD of `d` in Asia/Bangkok. */
export function bangkokDate(d: Date = new Date()): string {
  return new Date(d.getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
}

export function isIsoDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(s + 'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
}

export interface StatusCounts {
  ok: number;
  warn: number;
  alert: number;
  invalid: number;
  error: number;
}

export interface ReportRow extends StatusCounts {
  date: string;
  unit: string;
  /** OK + WARN + ALERT + INVALID + ERROR (final statuses only). */
  total: number;
  /** "NA" or one decimal place. */
  okRate: string;
  alertFlag: 'red' | 'none';
}

const KEY: Readonly<Record<FinalStatus, keyof StatusCounts>> = {
  OK: 'ok',
  WARN: 'warn',
  ALERT: 'alert',
  INVALID: 'invalid',
  ERROR: 'error',
};

export function emptyCounts(): StatusCounts {
  return { ok: 0, warn: 0, alert: 0, invalid: 0, error: 0 };
}

/** Build one row from counts of the current (post-override) status. */
export function buildReportRow(date: string, unit: string, c: StatusCounts): ReportRow {
  const rate10 = okRate10(c.ok, c.warn, c.alert);
  return {
    date,
    unit,
    ...c,
    total: c.ok + c.warn + c.alert + c.invalid + c.error,
    okRate: formatRate10(rate10),
    alertFlag: rateAlert(rate10),
  };
}

export interface ReportItem {
  unit: string;
  /** Current status (after overrides). QUEUED / PROCESSING are ignored. */
  status: string;
  count?: number;
}

/**
 * Aggregate items (or `GROUP BY unit, status` rows with `count`) of one day
 * into one row per unit (always U1 and U2, in that order).
 */
export function summarize(date: string, items: readonly ReportItem[], units: readonly string[] = UNITS): ReportRow[] {
  const by = new Map<string, StatusCounts>(units.map((u) => [u, emptyCounts()]));
  for (const it of items) {
    const key = KEY[it.status as FinalStatus];
    const c = by.get(it.unit);
    if (!key || !c) continue;
    c[key] += it.count === undefined ? 1 : Number(it.count);
  }
  return units.map((u) => buildReportRow(date, u, by.get(u)!));
}

/** `data-*` attributes of `report-row`. */
export function reportRowAttrs(r: ReportRow): Record<string, string> {
  return {
    'data-unit': r.unit,
    'data-ok-rate': r.okRate,
    'data-alert': r.alertFlag,
    'data-total': String(r.total),
    'data-n-ok': String(r.ok),
    'data-n-warn': String(r.warn),
    'data-n-alert': String(r.alert),
    'data-n-invalid': String(r.invalid),
    'data-n-error': String(r.error),
  };
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** G11: header `date,unit,total,ok,warn,alert,invalid,error,ok_rate` + one line per row. */
export function toCsv(rows: readonly ReportRow[]): string {
  const lines = [CSV_COLUMNS.join(',')];
  for (const r of rows) {
    lines.push(
      [r.date, r.unit, r.total, r.ok, r.warn, r.alert, r.invalid, r.error, r.okRate].map(csvCell).join(','),
    );
  }
  return lines.join('\n') + '\n';
}

export function csvFilename(date: string): string {
  return `sitegate-report-${date}.csv`;
}
