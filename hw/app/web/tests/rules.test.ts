/**
 * Unit tests for web/lib/rules.ts · access.ts · report.ts · auth.ts
 *
 * Run (from web/):
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/rules.test.ts
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

type RulesModule = typeof import('../lib/rules.ts');

// Load the correct rule set first (BUG_MODE unset), then a second instance with BUG_MODE=1.
delete process.env.BUG_MODE;
const R: RulesModule = await import('../lib/rules.ts?mode=0');
const access = await import('../lib/access.ts');
const report = await import('../lib/report.ts');
const auth = await import('../lib/auth.ts');
process.env.BUG_MODE = '1';
const B: RulesModule = await import('../lib/rules.ts?mode=1');
delete process.env.BUG_MODE;

const st = (m: RulesModule, name: string) => m.evaluateStatus(m.parseMockFilename(name + '.jpg'));

// ---------------------------------------------------------------------------
// Boundary table of spec/07_sitegate.md §5 (+ §9 minimum test cases)
// ---------------------------------------------------------------------------

const BOUNDARY_TABLE: [string, string, string][] = [
  // rule line, filename, expected
  ['R1 NH=1 below', 'p5_nh0_nm0_nv0', 'OK'],
  ['R1 NH=1 at', 'p5_nh1_nm0_nv0', 'ALERT'],
  ['R1 NH=1 above', 'p5_nh2_nm0_nv0', 'ALERT'],
  ['R2 NM=1 below', 'p5_nh0_nm0_nv0', 'OK'],
  ['R2 NM=1 at', 'p5_nh0_nm1_nv0', 'WARN'],
  ['R2 NM=1 above', 'p5_nh0_nm2_nv0', 'ALERT'],
  ['R2 NM=2 below', 'p5_nh0_nm1_nv0', 'WARN'],
  ['R2 NM=2 at', 'p5_nh0_nm2_nv0', 'ALERT'],
  ['R2 NM=2 above', 'p5_nh0_nm3_nv0', 'ALERT'],
  ['R3 50% below (25%)', 'p4_nh0_nm0_nv1', 'WARN'],
  ['R3 50% at (50%)', 'p4_nh0_nm0_nv2', 'WARN'],
  ['R3 50% above (75%)', 'p4_nh0_nm0_nv3', 'ALERT'],
  ['R3 NV=1 below', 'p4_nh0_nm0_nv0', 'OK'],
  ['R4 P=1 below', 'p0_nh0_nm0_nv0', 'INVALID'],
  ['R4 P=1 at', 'p1_nh0_nm0_nv0', 'OK'],
  ['R4 P=1 above', 'p2_nh0_nm0_nv0', 'OK'],
  ['R4 P=16 below', 'p15_nh0_nm0_nv0', 'OK'],
  ['R4 P=16 at', 'p16_nh0_nm0_nv0', 'INVALID'],
  ['R4 P=16 above', 'p17_nh0_nm0_nv0', 'INVALID'],
  ['G7 TC-PRI-1', 'p16_nh1_nm0_nv0', 'INVALID'],
  ['G7 ALERT over WARN', 'p5_nh0_nm1_nv3', 'ALERT'],
  ['G7 WARN + WARN', 'p5_nh0_nm1_nv1', 'WARN'],
  ['TC-MOCK-1 gate.jpg', 'gate', 'OK'],
];

describe('R1–R4 + G7 boundary table (BUG_MODE unset)', () => {
  for (const [label, file, expected] of BOUNDARY_TABLE) {
    test(`${label}: ${file} → ${expected}`, () => {
      assert.equal(st(R, file), expected);
    });
  }

  test('TC-R1-1..3 NH = 0 · 1 · 2', () => {
    assert.deepEqual([0, 1, 2].map((NH) => R.evaluate(5, NH, 0, 0)), ['OK', 'ALERT', 'ALERT']);
  });
  test('TC-R2-1..4 NM = 0 · 1 · 2 · 3', () => {
    assert.deepEqual([0, 1, 2, 3].map((NM) => R.evaluate(5, 0, NM, 0)), ['OK', 'WARN', 'ALERT', 'ALERT']);
  });
  test('TC-R3-1..3 P = 4, NV = 1 · 2 · 3', () => {
    assert.deepEqual([1, 2, 3].map((NV) => R.evaluate(4, 0, 0, NV)), ['WARN', 'WARN', 'ALERT']);
  });
  test('TC-R4-1..6 P = 0 · 1 · 2 · 15 · 16 · 17', () => {
    assert.deepEqual(
      [0, 1, 2, 15, 16, 17].map((P) => R.evaluate(P, 0, 0, 0)),
      ['INVALID', 'OK', 'OK', 'OK', 'INVALID', 'INVALID'],
    );
  });

  test('R3 integer comparison on odd P (no float rounding)', () => {
    // P = 3: 1/3 = 33% WARN · 2/3 = 67% ALERT
    assert.equal(R.evaluate(3, 0, 0, 1), 'WARN');
    assert.equal(R.evaluate(3, 0, 0, 2), 'ALERT');
    // P = 15: 7/15 WARN · 8/15 ALERT
    assert.equal(R.evaluate(15, 0, 0, 7), 'WARN');
    assert.equal(R.evaluate(15, 0, 0, 8), 'ALERT');
    // P = 1, NV = 1 → 100% ALERT
    assert.equal(R.evaluate(1, 0, 0, 1), 'ALERT');
  });

  test('G7 priority: INVALID beats everything, ALERT beats WARN', () => {
    assert.equal(R.evaluate(0, 3, 3, 3), 'INVALID');
    assert.equal(R.evaluate(20, 1, 1, 1), 'INVALID');
    assert.equal(R.evaluate(5, 1, 1, 1), 'ALERT');
    assert.equal(R.evaluate(10, 0, 1, 5), 'WARN');
    assert.equal(R.mostSevere(['OK', 'WARN', 'ALERT']), 'ALERT');
    assert.equal(R.mostSevere(['WARN', 'INVALID', 'ALERT']), 'INVALID');
    assert.equal(R.mostSevere([]), 'OK');
    assert.deepEqual(['OK', 'INVALID', 'WARN', 'ALERT'].sort(R.compareSeverity as any), ['INVALID', 'ALERT', 'WARN', 'OK']);
  });

  test('evaluate rejects non-integer / negative counts', () => {
    assert.throws(() => R.evaluate(1.5, 0, 0, 0), RangeError);
    assert.throws(() => R.evaluate(5, -1, 0, 0), RangeError);
    assert.throws(() => R.evaluateStatus({ P: 5, NH: 0, NM: 0, NV: NaN }), RangeError);
  });
});

describe('BUG_MODE=1', () => {
  // Every boundary check of the rules (R1–R4, G1–G10), grouped by rule.
  function checks(m: RulesModule): [string, boolean][] {
    const out: [string, boolean][] = BOUNDARY_TABLE.map(([label, file, expected]) => [
      label.split(' ')[0],
      st(m, file) === expected,
    ]);
    const g = (rule: string, ok: boolean) => out.push([rule, ok]);
    g('G1', !m.validateBatch([], false).ok && m.validateBatch(jpgs(30), false).ok && !m.validateBatch(jpgs(31), false).ok);
    g('G2', m.validateBatch(jpgs(1, 5_242_880), false).ok && !m.validateBatch(jpgs(1, 5_242_881), false).ok);
    for (const n of [4, 5, 6]) g('G3', m.validateBatch(jpgs(n), true).ok === n <= 5);
    g('G4', m.nextPickKind({ consecutiveUrgent: 4, urgentWaiting: true, normalWaiting: true }) === 'normal');
    g('G5', m.canRetry(2) && !m.canRetry(3));
    g('G6', m.checkQueueCap(190, 10, false).ok && m.retryAfterSeconds(200, 1) === 60 && m.retryAfterSeconds(200, 9) === 120);
    g('G8', !m.isReasonOk('123456789') && m.isReasonOk('1234567890'));
    g('G9', m.okRate(1799, 201, 0) === '90.0' && m.okRate(0, 0, 0) === 'NA');
    g('G10', m.rateAlert(m.okRate10(899, 101, 0)) === 'red' && m.rateAlert(m.okRate10(9, 1, 0)) === 'none');
    return out;
  }
  const failedRules = (m: RulesModule) => [...new Set(checks(m).filter(([, ok]) => !ok).map(([r]) => r))];

  test('unset → every boundary check passes', () => {
    assert.deepEqual(failedRules(R), []);
  });
  test('=1 → exactly 3 rules of R1–R4 / G3–G6 fail; G1 · G2 · G8 · G9 · G10 intact', () => {
    const failed = failedRules(B);
    assert.equal(failed.filter((r) => /^(R[1-4]|G[3-6])$/.test(r)).length, 3);
    for (const r of ['G1', 'G2', 'G8', 'G9', 'G10', 'TC-MOCK-1']) assert.ok(!failed.includes(r), r);
  });
  test('=1 → each failing rule still passes most of its boundary points', () => {
    const all = checks(B);
    for (const r of failedRules(B)) {
      const pts = all.filter(([x]) => x === r);
      assert.ok(pts.filter(([, ok]) => ok).length > pts.filter(([, ok]) => !ok).length);
    }
  });
  test('=1 → an ordinary image is still OK', () => {
    assert.equal(st(B, 'gate'), 'OK');
  });
});

// ---------------------------------------------------------------------------
// FR-06 counting · mock filename
// ---------------------------------------------------------------------------

describe('countAnswer / parseMockFilename', () => {
  test('counts boxes with conf >= conf_threshold for the 4 classes only', () => {
    const raw = {
      conf_threshold: 0.25,
      boxes: [
        { cls: 'Person', conf: 0.9 },
        { cls: 'Person', conf: 0.25 },
        { cls: 'Person', conf: 0.2499 },
        { cls: 'NO-Hardhat', conf: 0.5 },
        { cls: 'NO-Mask', conf: 0.3 },
        { cls: 'NO-Mask', conf: 0.1 },
        { cls: 'NO-Safety Vest', conf: 0.99 },
        { cls: 'Hardhat', conf: 0.99 },
        { cls: 'machinery', conf: 0.99 },
      ],
    };
    assert.deepEqual(R.countAnswer(raw), { P: 2, NH: 1, NM: 1, NV: 1 });
  });
  test('mock filenames', () => {
    assert.deepEqual(R.parseMockFilename('p6_nh0_nm1_nv3.jpg'), { P: 6, NH: 0, NM: 1, NV: 3 });
    assert.deepEqual(R.parseMockFilename('/tmp/up/p6_nh0_nm1_nv3_a.jpg'), { P: 6, NH: 0, NM: 1, NV: 3 });
    assert.deepEqual(R.parseMockFilename('gate.jpg'), { P: 3, NH: 0, NM: 0, NV: 0 });
    assert.deepEqual(R.parseMockFilename('x_p6_nh0_nm1_nv3.jpg'), { P: 3, NH: 0, NM: 0, NV: 0 });
  });
});

// ---------------------------------------------------------------------------
// G1 · G2 · G3
// ---------------------------------------------------------------------------

const JPG = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0];
function jpgs(n: number, size = 1000) {
  return Array.from({ length: n }, (_, i) => ({ name: `p5_nh0_nm0_nv0_u${i + 1}.jpg`, size, head: JPG }));
}

describe('G1 batch size 1–30', () => {
  test('0 → reject · 1 · 2 → accept', () => {
    assert.equal(R.validateBatch([], false).ok, false);
    assert.equal(R.validateBatch(jpgs(1), false).ok, true);
    assert.equal(R.validateBatch(jpgs(2), false).ok, true);
  });
  test('29 · 30 → accept · 31 → reject', () => {
    assert.equal(R.validateBatch(jpgs(29), false).ok, true);
    assert.equal(R.validateBatch(jpgs(30), false).ok, true);
    const r = R.validateBatch(jpgs(31), false);
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.code, 'BATCH_TOO_LARGE');
  });
});

describe('G2 file type and size (5,242,880 bytes)', () => {
  test('size line', () => {
    assert.equal(R.MAX_FILE_BYTES, 5_242_880);
    assert.equal(R.validateBatch(jpgs(1, 5_242_879), false).ok, true);
    assert.equal(R.validateBatch(jpgs(1, 5_242_880), false).ok, true);
    const r = R.validateBatch([...jpgs(2), ...jpgs(1, 5_242_881)], false);
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.code, 'FILE_TOO_LARGE');
  });
  test('JPG and PNG accepted by magic bytes; one other type rejects the whole batch', () => {
    assert.equal(R.detectImageType(JPG), 'image/jpeg');
    assert.equal(R.detectImageType(PNG), 'image/png');
    assert.equal(R.detectImageType(GIF), null);
    assert.equal(R.detectImageType([0xff, 0xd8]), null);
    assert.equal(R.validateBatch([{ name: 'a.png', size: 10, head: PNG }, ...jpgs(1)], false).ok, true);
    const r = R.validateBatch([...jpgs(3), { name: 'x.jpg', size: 10, head: GIF }], false);
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.code, 'FILE_TYPE');
  });
});

describe('G3 urgent batch 1–5', () => {
  test('4 · 5 → accept · 6 → reject whole batch', () => {
    assert.equal(R.MAX_URGENT_BATCH, 5);
    assert.equal(R.validateBatch(jpgs(4), true).ok, true);
    assert.equal(R.validateBatch(jpgs(5), true).ok, true);
    const r = R.validateBatch(jpgs(6), true);
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.code, 'URGENT_TOO_LARGE');
  });
  test('same 6 files as a normal batch are accepted', () => {
    assert.equal(R.validateBatch(jpgs(6), false).ok, true);
  });
  test('clientLimits exposes the server value', () => {
    assert.equal(R.clientLimits().maxUrgentBatch, 5);
  });
});

// ---------------------------------------------------------------------------
// G4 · G5
// ---------------------------------------------------------------------------

describe('G4 urgent 4 : normal 1', () => {
  test('3 consecutive urgent → urgent may follow · 4 → normal must follow', () => {
    assert.equal(R.nextPickKind({ consecutiveUrgent: 3, urgentWaiting: true, normalWaiting: true }), 'urgent');
    assert.equal(R.nextPickKind({ consecutiveUrgent: 4, urgentWaiting: true, normalWaiting: true }), 'normal');
  });
  test('no normal waiting → urgent without limit', () => {
    assert.equal(R.nextPickKind({ consecutiveUrgent: 9, urgentWaiting: true, normalWaiting: false }), 'urgent');
    assert.equal(R.nextPickKind({ consecutiveUrgent: 0, urgentWaiting: false, normalWaiting: false }), null);
  });
  test('V9 sequence: 10 normal + 10 urgent', () => {
    let u = 10;
    let n = 10;
    let c = 0;
    const seq: string[] = [];
    while (u + n > 0) {
      const k = R.nextPickKind({ consecutiveUrgent: c, urgentWaiting: u > 0, normalWaiting: n > 0 })!;
      seq.push(k === 'urgent' ? 'U' : 'N');
      if (k === 'urgent') u--;
      else n--;
      c = R.nextConsecutiveUrgent(c, k);
    }
    assert.equal(seq.join(''), 'UUUUNUUUUNUUNNNNNNNN');
  });
});

describe('G5 retries', () => {
  test('max 3 attempts; only HTTP 200 is success', () => {
    assert.equal(R.MAX_ATTEMPTS, 3);
    assert.equal(R.canRetry(1), true);
    assert.equal(R.canRetry(2), true);
    assert.equal(R.canRetry(3), false);
    assert.equal(R.isAttemptSuccess(200), true);
    assert.equal(R.isAttemptSuccess(500), false);
    assert.equal(R.isAttemptSuccess(null), false);
    assert.equal(R.ATTEMPT_TIMEOUT_MS, 60_000);
  });
});

// ---------------------------------------------------------------------------
// G6
// ---------------------------------------------------------------------------

describe('G6 queue cap 200 + Retry-After', () => {
  test('P + n = 199 · 200 → accept · 201 → 429 Retry-After 60', () => {
    assert.equal(R.checkQueueCap(190, 9, false).ok, true);
    assert.equal(R.checkQueueCap(190, 10, false).ok, true);
    const r = R.checkQueueCap(200, 1, false);
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.status, 429);
    assert.equal(!r.ok && r.retryAfter, 60);
  });
  test('Retry-After formula (line 8): 208 → 60 · 209 → 120 · 217 → 180', () => {
    assert.equal(R.retryAfterSeconds(200, 8), 60);
    assert.equal(R.retryAfterSeconds(200, 9), 120);
    assert.equal(R.retryAfterSeconds(190, 27), 180);
    assert.equal(R.retryAfterSeconds(0, 201), 60);
    assert.equal(R.retryAfterSeconds(200, 16), 120);
    assert.equal(R.retryAfterSeconds(200, 17), 180);
  });
  test('urgent batches are never rejected by G6', () => {
    assert.equal(R.checkQueueCap(200, 5, true).ok, true);
    assert.equal(R.checkQueueCap(10_000, 5, true).ok, true);
  });
});

// ---------------------------------------------------------------------------
// G8
// ---------------------------------------------------------------------------

describe('G8 override reason ≥ 10 code points after trim', () => {
  test('9 → reject · 10 → accept · 11 → accept', () => {
    assert.equal(R.isReasonOk('123456789'), false);
    assert.equal(R.isReasonOk('1234567890'), true);
    assert.equal(R.isReasonOk('12345678901'), true);
  });
  test('surrounding whitespace not counted', () => {
    assert.equal(R.isReasonOk('   123456789   '), false);
    assert.equal(R.isReasonOk('\n\t1234567890 '), true);
    assert.equal(R.isReasonOk('12345 6789'), true);
  });
  test('Thai and emoji counted as code points', () => {
    assert.equal(R.isReasonOk('ผ่าน'), false);
    assert.equal(R.reasonLength('ผ่าน'), 4);
    assert.equal(R.reasonLength('😀😀😀😀😀😀😀😀😀'), 9);
    assert.equal(R.isReasonOk('😀😀😀😀😀😀😀😀😀'), false);
    assert.equal(R.isReasonOk('😀😀😀😀😀😀😀😀😀😀'), true);
    assert.equal(R.isReasonOk('คนยืนไกลมองไม่ชัด'), true);
  });
  test('validateOverride checks status and returns trimmed reason', () => {
    assert.deepEqual(R.validateOverride('OK', '  ตรวจซ้ำแล้วใส่หมวกครบ  '), {
      ok: true,
      status: 'OK',
      reason: 'ตรวจซ้ำแล้วใส่หมวกครบ',
    });
    assert.equal(R.validateOverride('ERROR', '1234567890').ok, false);
    assert.equal(R.validateOverride('QUEUED', '1234567890').ok, false);
    assert.equal(R.validateOverride('WARN', '123456789').ok, false);
    assert.equal(R.validateOverride('WARN', 12345678901).ok, false);
  });
});

// ---------------------------------------------------------------------------
// G9 · G10 · G11
// ---------------------------------------------------------------------------

describe('G9 OK rate (half-up, 1 decimal)', () => {
  test('denominator: D = 0 → NA · D = 1 (OK 1) → 100.0 · D = 2 (OK 1) → 50.0', () => {
    assert.equal(R.okRate(0, 0, 0), 'NA');
    assert.equal(R.okRate(1, 0, 0), '100.0');
    assert.equal(R.okRate(1, 1, 0), '50.0');
    assert.equal(R.okRate(0, 1, 1), '0.0');
  });
  test('rounding: 89.94 → 89.9 · 89.95 → 90.0 · 89.96 → 90.0', () => {
    assert.equal(R.okRate(8994, 1006, 0), '89.9');
    assert.equal(R.okRate(1799, 201, 0), '90.0'); // exactly 89.95
    assert.equal(R.okRate(8996, 0, 1004), '90.0');
    assert.equal(R.okRate(2, 1, 0), '66.7'); // 66.666…
    assert.equal(R.okRate(1, 2, 0), '33.3');
    assert.equal(R.okRate(1, 7, 0), '12.5'); // exactly 12.5
    assert.equal(R.okRate(1, 15, 0), '6.3'); // 6.25 → 6.3
  });
});

describe('G10 red below 90.0', () => {
  const flag = (ok: number, warn: number, alert: number) => R.rateAlert(R.okRate10(ok, warn, alert));
  test('89.9 → red · 90.0 → none · 90.1 → none', () => {
    assert.equal(flag(899, 101, 0), 'red');
    assert.equal(flag(9, 1, 0), 'none');
    assert.equal(flag(901, 99, 0), 'none');
  });
  test('89.95 rounds to 90.0 → none · 89.94 → red · NA → none', () => {
    assert.equal(flag(1799, 201, 0), 'none');
    assert.equal(flag(8994, 1006, 0), 'red');
    assert.equal(flag(0, 0, 0), 'none');
  });
});

describe('report.ts (G9 · G10 · G11)', () => {
  test('summarize: rows for U1 and U2, INVALID / ERROR excluded from rate, QUEUED ignored', () => {
    const rows = report.summarize('2026-12-21', [
      { unit: 'U1', status: 'OK' },
      { unit: 'U1', status: 'OK' },
      { unit: 'U1', status: 'WARN' },
      { unit: 'U1', status: 'INVALID' },
      { unit: 'U1', status: 'ERROR' },
      { unit: 'U1', status: 'QUEUED' },
      { unit: 'U2', status: 'INVALID', count: 3 },
    ]);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], {
      date: '2026-12-21',
      unit: 'U1',
      ok: 2,
      warn: 1,
      alert: 0,
      invalid: 1,
      error: 1,
      total: 5,
      okRate: '66.7',
      alertFlag: 'red',
    });
    assert.equal(rows[1].unit, 'U2');
    assert.equal(rows[1].okRate, 'NA');
    assert.equal(rows[1].alertFlag, 'none');
    assert.equal(rows[1].total, 3);
  });
  test('report-row attrs and CSV carry the same numbers', () => {
    const rows = report.summarize('2026-12-21', [
      { unit: 'U1', status: 'OK', count: 9 },
      { unit: 'U1', status: 'ALERT', count: 1 },
    ]);
    const attrs = report.reportRowAttrs(rows[0]);
    assert.equal(attrs['data-ok-rate'], '90.0');
    assert.equal(attrs['data-alert'], 'none');
    assert.equal(attrs['data-total'], '10');
    const csv = report.toCsv(rows).trim().split('\n');
    assert.equal(csv[0], 'date,unit,total,ok,warn,alert,invalid,error,ok_rate');
    assert.equal(csv[1], '2026-12-21,U1,10,9,0,1,0,0,90.0');
    assert.equal(csv[2], '2026-12-21,U2,0,0,0,0,0,0,NA');
  });
  test('Bangkok date (UTC+7)', () => {
    assert.equal(report.bangkokDate(new Date('2026-12-21T16:59:59Z')), '2026-12-21');
    assert.equal(report.bangkokDate(new Date('2026-12-21T17:00:00Z')), '2026-12-22');
    assert.equal(report.isIsoDate('2026-12-21'), true);
    assert.equal(report.isIsoDate('2026-02-30'), false);
    assert.equal(report.isIsoDate('21/12/2026'), false);
  });
});

// ---------------------------------------------------------------------------
// G12 RBAC
// ---------------------------------------------------------------------------

describe('access.ts (G12)', () => {
  const staff1 = { username: 'staff1', role: 'staff' as const, unit: 'U1' };
  const staff2 = { username: 'staff2', role: 'staff' as const, unit: 'U2' };
  const reviewer1 = { username: 'reviewer1', role: 'reviewer' as const, unit: null };
  const admin1 = { username: 'admin1', role: 'admin' as const, unit: null };

  test('staff2 does not see U1 items; reviewer sees both; admin sees none', () => {
    assert.equal(access.canSeeUnit(staff2, 'U1'), false);
    assert.deepEqual(access.visibleUnits(staff2), ['U2']);
    assert.deepEqual(access.visibleUnits(staff1), ['U1']);
    assert.deepEqual(access.visibleUnits(reviewer1), ['U1', 'U2']);
    assert.deepEqual(access.visibleUnits(admin1), []);
    assert.deepEqual(access.visibleUnits(null), []);
  });
  test('admin1 cannot submit or override; only reviewer overrides', () => {
    assert.equal(access.can(admin1, 'submit'), false);
    assert.equal(access.can(admin1, 'override'), false);
    assert.equal(access.can(staff1, 'override'), false);
    assert.equal(access.can(reviewer1, 'override'), true);
    assert.equal(access.can(reviewer1, 'submit'), false);
    assert.equal(access.submitUnit(staff1), 'U1');
    assert.equal(access.submitUnit(reviewer1), null);
  });
  test('staff1 cannot open /telemetry; admin only sees /telemetry', () => {
    assert.equal(access.pageAccess('/telemetry', staff1), 'forbidden');
    assert.equal(access.pageAccess('/telemetry', reviewer1), 'forbidden');
    assert.equal(access.pageAccess('/telemetry', admin1), 'allow');
    assert.equal(access.pageAccess('/submit', admin1), 'forbidden');
    assert.equal(access.pageAccess('/results', admin1), 'forbidden');
    assert.equal(access.pageAccess('/report', admin1), 'forbidden');
    assert.equal(access.pageAccess('/report', staff1), 'forbidden');
    assert.equal(access.pageAccess('/report', reviewer1), 'allow');
    assert.equal(access.pageAccess('/submit', staff1), 'allow');
    assert.equal(access.pageAccess('/results', staff2), 'allow');
  });
  test('anonymous users are sent to /login; /login is public', () => {
    assert.equal(access.pageAccess('/results', null), 'login');
    assert.equal(access.pageAccess('/', null), 'login');
    assert.equal(access.pageAccess('/login', null), 'allow');
  });
  test('API guard: 401 anonymous · 403 wrong role · public routes open', () => {
    assert.equal(access.apiAccess('/api/health', null), 200);
    assert.equal(access.apiAccess('/api/test/reset', null), 200);
    assert.equal(access.apiAccess('/api/submit', null), 401);
    assert.equal(access.apiAccess('/api/submit', admin1), 403);
    assert.equal(access.apiAccess('/api/submit', staff1), 200);
    assert.equal(access.apiAccess('/api/items/abc/override', admin1), 403);
    assert.equal(access.apiAccess('/api/items/abc/override', staff1), 403);
    assert.equal(access.apiAccess('/api/items/abc/override', reviewer1), 200);
    assert.equal(access.apiAccess('/api/report/csv', staff1), 403);
    assert.equal(access.apiAccess('/api/report/csv', reviewer1), 200);
    assert.equal(access.apiAccess('/api/telemetry', staff1), 403);
    assert.equal(access.apiAccess('/api/telemetry', admin1), 200);
  });
  test('homePath per role', () => {
    assert.equal(access.homePath(staff1), '/submit');
    assert.equal(access.homePath(reviewer1), '/results');
    assert.equal(access.homePath(admin1), '/telemetry');
  });
});

// ---------------------------------------------------------------------------
// auth.ts
// ---------------------------------------------------------------------------

describe('auth.ts', () => {
  test('password hash verifies only the right password', () => {
    const h = auth.hashPassword('Hw-test-pass');
    assert.match(h, /^scrypt\$/);
    assert.equal(auth.verifyPassword('Hw-test-pass', h), true);
    assert.equal(auth.verifyPassword('hw-test-pass', h), false);
    assert.equal(auth.verifyPassword('Hw-test-pass', 'garbage'), false);
  });
  test('session token is random; only its hash is stored', () => {
    const a = auth.newSessionToken();
    const b = auth.newSessionToken();
    assert.notEqual(a, b);
    assert.match(auth.hashSessionToken(a), /^[0-9a-f]{64}$/);
    assert.equal(auth.sessionCookieOptions().httpOnly, true);
  });
  test('test API needs ENABLE_TEST_API=1 and matching key', () => {
    process.env.ENABLE_TEST_API = '1';
    process.env.TEST_KEY = 'hw-test-key';
    assert.equal(auth.testApiAllowed('hw-test-key'), true);
    assert.equal(auth.testApiAllowed('wrong'), false);
    assert.equal(auth.testApiAllowed(null), false);
    process.env.ENABLE_TEST_API = '0';
    assert.equal(auth.testApiAllowed('hw-test-key'), false);
  });
  test('seed accounts match DESIGN §7', () => {
    assert.deepEqual(
      auth.SEED_ACCOUNTS.map((a) => `${a.username}:${a.role}:${a.unit}`),
      ['staff1:staff:U1', 'staff2:staff:U2', 'reviewer1:reviewer:null', 'admin1:admin:null'],
    );
  });
});
