const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3430';
const TEST_KEY = 'hw-test-key';
const PASSWORD = 'Hw-test-pass';
const GIF_DIR = process.env.GIF_DIR || path.join(__dirname, 'evidence', 'gif');
const APP_ROOT = path.resolve(__dirname, '..', '..');
const NGINX_LOG = path.join(APP_ROOT, 'logs', 'nginx_access.log');
// Real GPU-run artifacts (copied read-only from hw/results of the GPU run on the rented 2-GPU machine).
const GPU_RESULTS = process.env.GPU_RESULTS_DIR || '/workspace/hw9a/results';

// Each Playwright run records a WebM. afterEach converts it to the required GIF.
test.use({ baseURL: BASE_URL, video: 'on' });
test.setTimeout(120_000);

const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAABD/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/EB//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/EB//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/EB//2Q==',
  'base64',
);
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/eioAAAAASUVORK5CYII=',
  'base64',
);

function imageFile(name, options = {}) {
  const type = options.type || (name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
  let buffer = type === 'image/png' ? PNG : JPEG;
  if (options.size !== undefined) {
    const padded = Buffer.alloc(options.size);
    buffer.copy(padded, 0, 0, Math.min(buffer.length, padded.length));
    buffer = padded;
  }
  if (options.text) buffer = Buffer.from(options.text);
  return { name, mimeType: type, buffer };
}

async function reset(request) {
  const response = await request.post('/api/test/reset', { headers: { 'X-Test-Key': TEST_KEY } });
  expect(response.ok(), 'test reset must be enabled and succeed').toBeTruthy();
}

async function login(page, username = 'staff1') {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByTestId('login-username').fill(username);
  await page.getByTestId('login-password').fill(PASSWORD);
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/(submit|results|report|telemetry)?(?:\?.*)?$/);
}

async function upload(page, files, { urgent = false, expectAccepted = true } = {}) {
  await page.goto('/submit');
  if (files.length) await page.getByTestId('submit-files').setInputFiles(files);
  if (urgent) await page.getByTestId('submit-urgent').check();
  const responsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/submit' && response.request().method() === 'POST';
  });
  await page.getByTestId('submit-send').click();
  const response = await responsePromise;
  if (!expectAccepted) {
    await expect(page.getByTestId('submit-error')).toBeVisible();
    return response;
  }
  expect(response.status()).toBe(201);
  await page.goto('/results');
  await expect(page).toHaveURL(/\/results(?:\?.*)?$/);
  await expect(page.getByTestId('result-row').first()).toBeVisible({ timeout: 60_000 });
  return response;
}

// G12: staff1 has no view_report; switch to reviewer1 before opening /report.
async function openReportAsReviewer(page) {
  await page.context().clearCookies();
  await login(page, 'reviewer1');
  await page.goto('/report');
}

async function setDispatcher(request, paused) {
  const response = await request.post('/api/test/dispatcher', {
    headers: { 'X-Test-Key': TEST_KEY },
    data: { paused },
  });
  expect(response.ok(), 'dispatcher control must be enabled and succeed').toBeTruthy();
}

async function waitForFinishedRows(page, count, timeout = 60_000) {
  await expect.poll(async () => {
    try {
      return await page.getByTestId('result-row').evaluateAll((rows) => rows.filter((row) =>
        !['QUEUED', 'PROCESSING'].includes(row.dataset.status || '')).length);
    } catch {
      return -1;
    }
  }, { timeout }).toBe(count);
}

async function fillPendingQueue(page, request, count, prefix) {
  await setDispatcher(request, true);
  let sent = 0;
  while (sent < count) {
    const n = Math.min(30, count - sent);
    const files = Array.from({ length: n }, (_, i) => imageFile(`p5_nh0_nm0_nv0_${prefix}_${sent + i + 1}.jpg`));
    await upload(page, files);
    sent += n;
  }
}

async function pendingCountAsAdmin(page) {
  await login(page, 'admin1');
  await page.goto('/telemetry');
  const pending = page.getByTestId('telemetry-pending');
  await expect(pending).toBeVisible();
  return Number(await pending.textContent());
}

function countPredictRequests(text) {
  return text.split(/\r?\n/).filter((line) => /\|POST\|\/predict\|/.test(line)).length;
}

function readPredictRequestCount() {
  return fs.existsSync(NGINX_LOG) ? countPredictRequests(fs.readFileSync(NGINX_LOG, 'utf8')) : 0;
}

function readPredictUpstreamCounts() {
  const counts = { gpu0: 0, gpu1: 0 };
  if (!fs.existsSync(NGINX_LOG)) return counts;
  for (const line of fs.readFileSync(NGINX_LOG, 'utf8').split(/\r?\n/)) {
    if (!/\|POST\|\/predict\|/.test(line)) continue;
    if (/:81\d{2}\b/.test(line)) counts.gpu0 += 1;
    if (/:82\d{2}\b/.test(line)) counts.gpu1 += 1;
  }
  return counts;
}

function loadTypeScriptModule(filename) {
  const ts = require('typescript');
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const loaded = { exports: {} };
  new Function('exports', 'require', 'module', compiled.outputText)(loaded.exports, require, loaded);
  return loaded.exports;
}

function renderEvidence(page, title, rows) {
  const body = rows.map(([label, value]) => `<tr><th>${label}</th><td>${String(value)}</td></tr>`).join('');
  return page.setContent(`<main><h1>${title}</h1><table>${body}</table></main>`);
}

function modelArtifactPaths() {
  const roots = [path.join(APP_ROOT, 'results'), path.join(process.env.HOME || '/root', 'hw', 'results')];
  return roots.map((root) => ({
    root,
    files: ['train/data.yaml', 'train/train-config.json', 'train/best.pt', 'train/baseline.pt', 'train/COMPARE.md'],
  }));
}

test.beforeEach(async ({ request }) => reset(request));

test.afterEach(async ({ page }, testInfo) => {
  const video = page.video();
  if (!video) return;
  await page.close();
  const webm = testInfo.outputPath(`${testInfo.title.replace(/[^A-Za-z0-9-]/g, '_')}.webm`);
  await video.saveAs(webm);
  fs.mkdirSync(GIF_DIR, { recursive: true });
  const ids = testInfo.title.match(/TC-[A-Z0-9]+-\d+/g) || [];
  expect(ids, 'each Playwright test title must start with exactly one plan TC id').toHaveLength(1);
  expect(testInfo.title.startsWith(`${ids[0]} `)).toBeTruthy();
  const id = ids[0];
  const gif = path.join(GIF_DIR, `${id}.gif`);
  execFileSync('ffmpeg', [
    '-y', '-i', webm, '-t', '20', '-vf',
    'fps=10,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=96:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=5',
    '-loop', '0', gif,
  ], { stdio: 'ignore' });
  const stat = fs.statSync(gif);
  if (stat.size > 3 * 1024 * 1024) {
    execFileSync('ffmpeg', [
      '-y', '-i', webm, '-t', '20', '-vf',
      'fps=10,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=48:stats_mode=diff[p];[s1][p]paletteuse=dither=none',
      '-loop', '0', gif,
    ], { stdio: 'ignore' });
  }
  expect(fs.statSync(gif).size, `${gif} must be at most 3 MB`).toBeLessThanOrEqual(3 * 1024 * 1024);
  const probe = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,avg_frame_rate,duration',
    '-of', 'json', gif,
  ], { encoding: 'utf8' }));
  const stream = probe.streams[0];
  expect(stream.width).toBe(960);
  expect(stream.avg_frame_rate).toBe('10/1');
  expect(Number(stream.duration)).toBeLessThanOrEqual(20);
});

const ruleCases = [
  ['TC-R1-1', 'p5_nh0_nm0_nv0.jpg', 'OK'],
  ['TC-R1-2', 'p5_nh1_nm0_nv0.jpg', 'ALERT'],
  ['TC-R1-3', 'p5_nh2_nm0_nv0.jpg', 'ALERT'],
  ['TC-R2-1', 'p5_nh0_nm0_nv0_r2.jpg', 'OK'],
  ['TC-R2-2', 'p5_nh0_nm1_nv0.jpg', 'WARN'],
  ['TC-R2-3', 'p5_nh0_nm2_nv0.jpg', 'ALERT'],
  ['TC-R2-4', 'p5_nh0_nm3_nv0.jpg', 'ALERT'],
  ['TC-R3-1', 'p4_nh0_nm0_nv1.jpg', 'WARN'],
  ['TC-R3-2', 'p4_nh0_nm0_nv2.jpg', 'WARN'],
  ['TC-R3-3', 'p4_nh0_nm0_nv3.jpg', 'ALERT'],
  ['TC-R3-4', 'p4_nh0_nm0_nv0.jpg', 'OK'],
  ['TC-R4-1', 'p0_nh0_nm0_nv0.jpg', 'INVALID'],
  ['TC-R4-2', 'p1_nh0_nm0_nv0.jpg', 'OK'],
  ['TC-R4-3', 'p2_nh0_nm0_nv0.jpg', 'OK'],
  ['TC-R4-4', 'p15_nh0_nm0_nv0.jpg', 'OK'],
  ['TC-R4-5', 'p16_nh0_nm0_nv0.jpg', 'INVALID'],
  ['TC-R4-6', 'p17_nh0_nm0_nv0.jpg', 'INVALID'],
  ['TC-PRI-1', 'p16_nh1_nm0_nv0.jpg', 'INVALID'],
  ['TC-MOCK-1', 'gate.jpg', 'OK'],
  ['TC-MOCK-2', 'p6_nh0_nm1_nv3_a.jpg', 'WARN'],
];

for (const [id, filename, status] of ruleCases) {
  test(`${id} ${filename} => ${status}`, async ({ page }) => {
    await login(page);
    await upload(page, [imageFile(filename)]);
    const item = page.locator(`[data-testid="result-row"][data-item="${filename}"]`).first();
    await expect(item).toHaveAttribute('data-status', status, { timeout: 60_000 });
    await expect(item).toHaveAttribute('data-unit', 'U1');
    await expect(item).toHaveAttribute('data-urgent', 'false');
  });
}

test('TC-G1-1 empty normal batch is rejected atomically', async ({ page }) => {
  await login(page);
  const response = await upload(page, [], { expectAccepted: false });
  expect(response.status()).toBe(400);
  await expect(page.getByTestId('result-row')).toHaveCount(0);
});

test('TC-G1-2 normal batch of one is accepted', async ({ page }) => {
  await login(page);
  await upload(page, [imageFile('p5_nh0_nm0_nv0_g1.jpg')]);
  await expect(page.locator('[data-testid="result-row"][data-item="p5_nh0_nm0_nv0_g1.jpg"]')).toHaveCount(1);
});

for (const count of [29, 30]) {
  test(`TC-G1-${count === 29 ? 3 : 4} normal batch of ${count} is accepted`, async ({ page }) => {
    await login(page);
    const files = Array.from({ length: count }, (_, i) => imageFile(`p5_nh0_nm0_nv0_${String(i + 1).padStart(2, '0')}.jpg`));
    await upload(page, files);
    await expect(page.getByTestId('result-row')).toHaveCount(count, { timeout: 60_000 });
    await expect.poll(async () => { try { return await page.getByTestId('result-row').evaluateAll((rows) => rows.filter((r) => !['QUEUED', 'PROCESSING'].includes(r.dataset.status)).length); } catch { return -1; /* page auto-refreshed mid-read */ } }, { timeout: 60_000 }).toBe(count);
  });
}

test('TC-G1-5 normal batch of 31 is rejected atomically', async ({ page }) => {
  await login(page);
  const files = Array.from({ length: 31 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_${String(i + 1).padStart(2, '0')}.jpg`));
  const response = await upload(page, files, { expectAccepted: false });
  expect(response.status()).toBe(400);
  await expect(page.getByTestId('result-row')).toHaveCount(0);
});

test('TC-G1-6 normal batch of two is accepted with final OK rows', async ({ page }) => {
  await login(page);
  const files = ['p5_nh0_nm0_nv0_a.jpg', 'p5_nh0_nm0_nv0_b.jpg'];
  await upload(page, files.map((name) => imageFile(name)));
  await waitForFinishedRows(page, 2);
  for (const name of files) {
    const row = page.locator(`[data-testid="result-row"][data-item="${name}"]`);
    await expect(row).toHaveAttribute('data-status', 'OK');
    await expect(row).toHaveAttribute('data-urgent', 'false');
  }
});

test('TC-G2-1 JPEG one byte below 5 MiB is accepted', async ({ page }) => {
  await login(page);
  await upload(page, [imageFile('p5_nh0_nm0_nv0_lt.jpg', { size: 5_242_879 })]);
  await expect(page.locator('[data-testid="result-row"][data-item="p5_nh0_nm0_nv0_lt.jpg"]')).toHaveCount(1);
});

test('TC-G2-2 JPEG exactly 5 MiB is accepted', async ({ page }) => {
  await login(page);
  await upload(page, [imageFile('p5_nh0_nm0_nv0_eq.jpg', { size: 5_242_880 })]);
  await expect(page.locator('[data-testid="result-row"][data-item="p5_nh0_nm0_nv0_eq.jpg"]')).toHaveCount(1);
});

test('TC-G2-3 JPEG one byte over 5 MiB rejects the whole batch', async ({ page }) => {
  await login(page);
  const response = await upload(page, [imageFile('p5_nh0_nm0_nv0_gt.jpg', { size: 5_242_881 }), imageFile('p5_nh0_nm0_nv0_valid.jpg')], { expectAccepted: false });
  expect(response.status()).toBe(400);
  await expect(page.getByTestId('result-row')).toHaveCount(0);
});

test('TC-G2-4 a PNG image is accepted', async ({ page }) => {
  await login(page);
  await upload(page, [imageFile('p5_nh0_nm0_nv0_png.png', { type: 'image/png' })]);
  await expect(page.locator('[data-testid="result-row"][data-item="p5_nh0_nm0_nv0_png.png"]')).toHaveCount(1);
});

test('TC-G2-5 a non-image file rejects the whole batch', async ({ page }) => {
  await login(page);
  const response = await upload(page, [imageFile('p5_nh0_nm0_nv0_fake.jpg', { text: 'not an image' }), imageFile('p5_nh0_nm0_nv0_valid1.jpg'), imageFile('p5_nh0_nm0_nv0_valid2.jpg')], { expectAccepted: false });
  expect(response.status()).toBe(400);
  await expect(page.getByTestId('result-row')).toHaveCount(0);
});

for (const count of [4, 5]) {
  test(`TC-G3-${count === 4 ? 1 : 2} urgent batch of ${count} is accepted and marked urgent`, async ({ page }) => {
    await login(page);
    const files = Array.from({ length: count }, (_, i) => imageFile(`p5_nh0_nm0_nv0_u${i + 1}.jpg`));
    await upload(page, files, { urgent: true });
    for (const file of files) {
      await expect(page.locator(`[data-testid="result-row"][data-item="${file.name}"]`)).toHaveAttribute('data-urgent', 'true');
    }
  });
}

test('TC-G3-3 urgent batch of six is rejected atomically', async ({ page }) => {
  await login(page);
  const files = Array.from({ length: 6 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_u${i + 1}.jpg`));
  const response = await upload(page, files, { urgent: true, expectAccepted: false });
  expect(response.status()).toBe(400);
  await expect(page.getByTestId('result-row')).toHaveCount(0);
});

test('TC-G4-1 dispatcher enforces urgent four to one with normal work waiting', async ({ page, request }) => {
  await login(page);
  await setDispatcher(request, true);
  const normal = Array.from({ length: 10 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_n${String(i + 1).padStart(2, '0')}.jpg`));
  const urgentA = Array.from({ length: 5 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_u${String(i + 1).padStart(2, '0')}.jpg`));
  const urgentB = Array.from({ length: 5 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_u${String(i + 6).padStart(2, '0')}.jpg`));
  await upload(page, normal);
  await upload(page, urgentA, { urgent: true });
  await upload(page, urgentB, { urgent: true });
  await setDispatcher(request, false);
  await page.goto('/results');
  await waitForFinishedRows(page, 20);
  const expected = [
    ...Array.from({ length: 4 }, (_, i) => [`p5_nh0_nm0_nv0_u${String(i + 1).padStart(2, '0')}.jpg`, String(i + 1)]),
    ['p5_nh0_nm0_nv0_n01.jpg', '5'],
    ...Array.from({ length: 4 }, (_, i) => [`p5_nh0_nm0_nv0_u${String(i + 5).padStart(2, '0')}.jpg`, String(i + 6)]),
    ['p5_nh0_nm0_nv0_n02.jpg', '10'],
    ...Array.from({ length: 2 }, (_, i) => [`p5_nh0_nm0_nv0_u${String(i + 9).padStart(2, '0')}.jpg`, String(i + 11)]),
    ...Array.from({ length: 8 }, (_, i) => [`p5_nh0_nm0_nv0_n${String(i + 3).padStart(2, '0')}.jpg`, String(i + 13)]),
  ];
  for (const [filename, seq] of expected) {
    await expect(page.locator(`[data-testid="result-row"][data-item="${filename}"]`)).toHaveAttribute('data-seq', seq);
  }
});

test('TC-G4-2 urgent work may run six consecutively when no normal item waits', async ({ page, request }) => {
  await login(page);
  await setDispatcher(request, true);
  const urgentA = Array.from({ length: 5 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_v${i + 1}.jpg`));
  await upload(page, urgentA, { urgent: true });
  await upload(page, [imageFile('p5_nh0_nm0_nv0_v6.jpg')], { urgent: true });
  await setDispatcher(request, false);
  await page.goto('/results');
  await waitForFinishedRows(page, 6);
  for (let i = 1; i <= 6; i++) {
    const row = page.locator(`[data-testid="result-row"][data-item="p5_nh0_nm0_nv0_v${i}.jpg"]`);
    await expect(row).toHaveAttribute('data-seq', String(i));
    await expect(row).toHaveAttribute('data-urgent', 'true');
  }
});

test('TC-G5-1 mock retries fail2 twice and poison exactly three times', async ({ page }) => {
  await login(page);
  const before = readPredictRequestCount();
  const names = ['p5_nh0_nm0_nv0_ok.jpg', 'p5_nh0_nm0_nv0_fail2.jpg', 'p5_nh0_nm0_nv0_poison.jpg'];
  await upload(page, names.map((name) => imageFile(name)));
  await waitForFinishedRows(page, 3);
  for (const [name, status, attempts] of [[names[0], 'OK', '1'], [names[1], 'OK', '3'], [names[2], 'ERROR', '3']]) {
    const item = page.locator(`[data-testid="result-row"][data-item="${name}"]`);
    await expect(item).toHaveAttribute('data-status', status);
    await expect(item).toHaveAttribute('data-attempts', attempts);
  }
  await expect.poll(() => readPredictRequestCount() - before).toBe(7);
});

test('TC-G5-2 resubmitting poison creates a fresh three-attempt ERROR row', async ({ page }) => {
  await login(page);
  const before = readPredictRequestCount();
  const name = 'p5_nh0_nm0_nv0_poison.jpg';
  await upload(page, [imageFile(name)]);
  await waitForFinishedRows(page, 1);
  const first = page.locator(`[data-testid="result-row"][data-item="${name}"]`).first();
  await expect(first).toHaveAttribute('data-status', 'ERROR');
  await expect(first).toHaveAttribute('data-attempts', '3');
  await upload(page, [imageFile(name)]);
  await waitForFinishedRows(page, 2);
  const rows = page.locator(`[data-testid="result-row"][data-item="${name}"]`);
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAttribute('data-status', 'ERROR');
  await expect(rows.nth(0)).toHaveAttribute('data-attempts', '3');
  await expect(rows.nth(1)).toHaveAttribute('data-status', 'ERROR');
  await expect(rows.nth(1)).toHaveAttribute('data-attempts', '3');
  await expect.poll(() => readPredictRequestCount() - before).toBe(6);
});

test('TC-G6-1 normal queue accepts P plus n equal to 199', async ({ page, request }) => {
  await login(page);
  await fillPendingQueue(page, request, 170, 'g61base');
  const response = await upload(page, Array.from({ length: 29 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_g61_${i}.jpg`)));
  expect(response.status()).toBe(201);
  expect(await pendingCountAsAdmin(page)).toBe(199);
});

test('TC-G6-2 normal queue accepts P plus n equal to 200', async ({ page, request }) => {
  await login(page);
  await fillPendingQueue(page, request, 199, 'g62base');
  const response = await upload(page, [imageFile('p5_nh0_nm0_nv0_g62_last.jpg')]);
  expect(response.status()).toBe(201);
  expect(await pendingCountAsAdmin(page)).toBe(200);
});

test('TC-G6-3 item 201 returns HTTP 429 and Retry-After 60', async ({ page, request }) => {
  await login(page);
  await fillPendingQueue(page, request, 200, 'g63base');
  const response = await upload(page, [imageFile('p5_nh0_nm0_nv0_g63_rejected.jpg')], { expectAccepted: false });
  expect(response.status()).toBe(429);
  expect(response.headers()['retry-after']).toBe('60');
  expect(await pendingCountAsAdmin(page)).toBe(200);
  await login(page, 'staff1');
  await page.goto('/results');
  await expect(page.locator('[data-testid="result-row"][data-item="p5_nh0_nm0_nv0_g63_rejected.jpg"]')).toHaveCount(0);
});

test('TC-G6-4 Retry-After is 60, 120 and 180 at P plus n 208, 209 and 217', async ({ page, request }) => {
  await login(page);
  await fillPendingQueue(page, request, 200, 'g64base');
  for (const [n, retryAfter] of [[8, '60'], [9, '120'], [17, '180']]) {
    const files = Array.from({ length: n }, (_, i) => imageFile(`p5_nh0_nm0_nv0_g64_${n}_${i}.jpg`));
    // Playwright request.multipart cannot send several files under one field; use the browser FormData API.
    const result = await page.evaluate(async (list) => {
      const fd = new FormData();
      for (const f of list) fd.append('files', new Blob([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }), f.name);
      const r = await fetch('/api/submit', { method: 'POST', body: fd });
      return { status: r.status, retryAfter: r.headers.get('retry-after') };
    }, files.map((f) => ({ name: f.name, b64: f.buffer.toString('base64') })));
    expect(result.status).toBe(429);
    expect(result.retryAfter).toBe(retryAfter);
    await page.goto('/results');
    await expect(page.getByTestId('result-row')).toHaveCount(200);
  }
  expect(await pendingCountAsAdmin(page)).toBe(200);
});

test('TC-G6-5 urgent five is accepted while normal pending remains 200', async ({ page, request }) => {
  await login(page);
  await fillPendingQueue(page, request, 200, 'g65base');
  const files = Array.from({ length: 5 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_g65_u${i + 1}.jpg`));
  const response = await upload(page, files, { urgent: true });
  expect(response.status()).toBe(201);
  for (const file of files) {
    await expect(page.locator(`[data-testid="result-row"][data-item="${file.name}"]`)).toHaveAttribute('data-urgent', 'true');
  }
  // Telemetry "งานค้าง" counts every queued item (200 normal + 5 urgent). The spec rule is that urgent
  // items are not counted toward the 200 normal cap, so one more normal image must still be rejected.
  expect(await pendingCountAsAdmin(page)).toBe(205);
  await login(page, 'staff1');
  const extra = await upload(page, [imageFile('p5_nh0_nm0_nv0_g65_extra.jpg')], { expectAccepted: false });
  expect(extra.status()).toBe(429);
});

for (const [id, filename, status] of [
  ['TC-G7-1', 'p5_nh0_nm1_nv3.jpg', 'ALERT'],
  ['TC-G7-2', 'p5_nh0_nm1_nv1.jpg', 'WARN'],
  ['TC-G7-3', 'p0_nh0_nm0_nv1.jpg', 'INVALID'],
]) {
  test(`${id} G7 precedence gives ${status} for ${filename}`, async ({ page }) => {
    await login(page);
    await upload(page, [imageFile(filename)]);
    await expect(page.locator(`[data-testid="result-row"][data-item="${filename}"]`)).toHaveAttribute('data-status', status, { timeout: 60_000 });
  });
}

async function createWarnItem(page, filename) {
  await login(page, 'staff1');
  await upload(page, [imageFile(filename)]);
  const row = page.locator(`[data-testid="result-row"][data-item="${filename}"]`);
  await expect(row).toHaveAttribute('data-status', 'WARN', { timeout: 60_000 });
  await login(page, 'reviewer1');
  await page.goto('/results');
  return page.locator(`[data-testid="result-row"][data-item="${filename}"]`);
}

test('TC-G8-1 reviewer override rejects a nine code point reason', async ({ page }) => {
  const item = await createWarnItem(page, 'p5_nh0_nm1_nv0_g81.jpg');
  await item.getByTestId('override-open').click();
  await page.getByTestId('override-status').selectOption('OK');
  await page.getByTestId('override-reason').fill('123456789');
  await page.getByTestId('override-submit').click();
  await expect(page.getByTestId('override-error')).toBeVisible();
  await expect(item).toHaveAttribute('data-status', 'WARN');
  await expect(page.getByTestId('override-saved')).toHaveCount(0);
});

test('TC-G8-2 reviewer override accepts a trimmed ten code point reason', async ({ page }) => {
  const item = await createWarnItem(page, 'p5_nh0_nm1_nv0_g82.jpg');
  await item.getByTestId('override-open').click();
  await page.getByTestId('override-status').selectOption('OK');
  await page.getByTestId('override-reason').fill('  1234567890  ');
  await page.getByTestId('override-submit').click();
  await expect(item).toHaveAttribute('data-status', 'OK');
  await expect(item).toHaveAttribute('data-original-status', 'WARN');
});

test('TC-G8-3 reviewer override accepts an eleven code point reason', async ({ page }) => {
  const item = await createWarnItem(page, 'p5_nh0_nm1_nv0_g83.jpg');
  await item.getByTestId('override-open').click();
  await page.getByTestId('override-status').selectOption('ALERT');
  await page.getByTestId('override-reason').fill('12345678901');
  await page.getByTestId('override-submit').click();
  await expect(page.getByTestId('override-error')).toHaveCount(0);
  await expect(item).toHaveAttribute('data-status', 'ALERT');
  await expect(item).toHaveAttribute('data-original-status', 'WARN');
});

test('TC-G8-4 staff and admin cannot override through UI or a replayed server action', async ({ page }) => {
  const filename = 'p5_nh0_nm1_nv0_g84.jpg';
  const item = await createWarnItem(page, filename);
  const itemId = await item.getAttribute('data-id');
  expect(itemId).toBeTruthy();
  await item.getByTestId('override-open').click();
  await page.getByTestId('override-status').selectOption('ALERT');
  await page.getByTestId('override-reason').fill('valid access check');
  let captured = null;
  await page.route('**/results**', async (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      captured = { url: req.url(), headers: await req.allHeaders(), body: req.postDataBuffer() };
      await route.abort();
    } else {
      await route.continue();
    }
  });
  await page.getByTestId('override-submit').click();
  await page.unroute('**/results**');
  expect(captured?.headers['next-action']).toBeTruthy();
  expect(captured?.body?.length).toBeGreaterThan(0);
  for (const username of ['staff1', 'admin1']) {
    await login(page, username);
    await page.goto('/results');
    await expect(page.getByTestId('override-open')).toHaveCount(0);
    const headers = Object.fromEntries(Object.entries(captured.headers).filter(([key]) =>
      ['next-action', 'content-type', 'accept', 'rsc', 'next-router-state-tree', 'next-url', 'origin'].includes(key.toLowerCase())));
    const response = await page.request.post(captured.url, { headers, data: captured.body, maxRedirects: 0 });
    // Next.js server actions deny by redirecting (303 to /login) or 403; either way nothing may be saved.
    expect([303, 403]).toContain(response.status());
  }
  await login(page, 'reviewer1');
  await page.goto('/results');
  await expect(page.locator(`[data-testid="result-row"][data-item="${filename}"]`)).toHaveAttribute('data-status', 'WARN');
});

test('TC-G9-1 report excludes INVALID and ERROR from OK rate and exports CSV', async ({ page }) => {
  await login(page);
  const good = Array.from({ length: 9 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_g9ok${i}.jpg`));
  await upload(page, good);
  await page.goto('/submit');
  await upload(page, [imageFile('p5_nh0_nm1_nv0_g9warn.jpg'), imageFile('p0_nh0_nm0_nv0_g9invalid.jpg'), imageFile('p5_nh0_nm0_nv0_poison_g9.jpg')]);
  await openReportAsReviewer(page);
  const row = page.locator('[data-testid="report-row"][data-unit="U1"]');
  await expect(row).toHaveAttribute('data-ok-rate', '90.0', { timeout: 60_000 });
  await expect(row).toHaveAttribute('data-total', '12');
  await expect(row).toHaveAttribute('data-n-invalid', '1');
  await expect(row).toHaveAttribute('data-n-error', '1');
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('report-export-csv').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
});

async function uploadInBatches(page, files) {
  for (let i = 0; i < files.length; i += 30) await upload(page, files.slice(i, i + 30));
}

const G10_CASES = [
  { id: 'TC-G10-1', ok: 62, warn: 7, rate: '89.9', alert: 'red' },
  { id: 'TC-G10-2', ok: 9, warn: 1, rate: '90.0', alert: 'none' },
  { id: 'TC-G10-3', ok: 64, warn: 7, rate: '90.1', alert: 'none' },
];
for (const c of G10_CASES) {
  test(`${c.id} report ok rate ${c.rate} gives alert ${c.alert}`, async ({ page }) => {
    await login(page);
    const ok = Array.from({ length: c.ok }, (_, i) => imageFile(`p5_nh0_nm0_nv0_g10ok${i}.jpg`));
    const warn = Array.from({ length: c.warn }, (_, i) => imageFile(`p5_nh0_nm1_nv0_g10warn${i}.jpg`));
    await uploadInBatches(page, [...ok, ...warn]); // G1: max 30 per batch
    await openReportAsReviewer(page);
    const row = page.locator('[data-testid="report-row"][data-unit="U1"]');
    await expect(row).toHaveAttribute('data-total', String(c.ok + c.warn), { timeout: 90_000 });
    await expect(row).toHaveAttribute('data-ok-rate', c.rate);
    await expect(row).toHaveAttribute('data-alert', c.alert);
  });
}

test('TC-G11-1 CSV header and U1 report row match the displayed report', async ({ page }) => {
  await login(page);
  await upload(page, [imageFile('p5_nh0_nm0_nv0_g11.jpg')]);
  await openReportAsReviewer(page);
  const row = page.locator('[data-testid="report-row"][data-unit="U1"]');
  await expect(row).toHaveAttribute('data-total', '1', { timeout: 60_000 });
  const rate = await row.getAttribute('data-ok-rate');
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('report-export-csv').click();
  const download = await downloadPromise;
  const file = path.join(test.info().outputDir, download.suggestedFilename());
  await download.saveAs(file);
  const csv = fs.readFileSync(file, 'utf8');
  const lines = csv.trimEnd().split(/\r?\n/);
  expect(lines[0]).toBe('date,unit,total,ok,warn,alert,invalid,error,ok_rate');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  expect(lines[1]).toBe(`${today},U1,1,1,0,0,0,0,${rate}`);
  expect(rate).toBe('100.0');
});

test('TC-G12-1 staff2 cannot see staff1 U1 results', async ({ page }) => {
  await login(page, 'staff1');
  await upload(page, [imageFile('p5_nh0_nm0_nv0_s1.jpg')]);
  await login(page, 'staff2');
  await page.goto('/results');
  await expect(page.locator('[data-testid="result-row"][data-unit="U1"]')).toHaveCount(0);
});

test('TC-G12-2 staff1 is denied telemetry', async ({ page }) => {
  await login(page, 'staff1');
  const response = await page.goto('/telemetry');
  const denied = response?.status() === 403 || new URL(page.url()).pathname === '/login';
  expect(denied, `staff1 reached ${new URL(page.url()).pathname} instead of /login or HTTP 403`).toBeTruthy();
  await expect(page.getByTestId('telemetry-pending')).toHaveCount(0);
});

test('TC-G12-3 admin1 cannot submit or override results', async ({ page }) => {
  await login(page, 'staff1');
  const filename = 'p5_nh0_nm0_nv0_admin_guard.jpg';
  await upload(page, [imageFile(filename)]);
  await waitForFinishedRows(page, 1);
  await login(page, 'admin1');
  const submitPage = await page.goto('/submit');
  const submitDenied = submitPage?.status() === 403 || new URL(page.url()).pathname === '/login';
  expect(submitDenied, `admin1 reached ${new URL(page.url()).pathname} instead of /login or HTTP 403`).toBeTruthy();
  await expect(page.getByTestId('submit-send')).toHaveCount(0);
  const apiResponse = await page.request.post('/api/submit', {
    multipart: { files: imageFile('p5_nh0_nm0_nv0_admin_forbidden.jpg') },
  });
  expect(apiResponse.status()).toBe(403);
  await page.goto('/results');
  await expect(page.getByTestId('override-open')).toHaveCount(0);
  await login(page, 'reviewer1');
  await page.goto('/results');
  await expect(page.locator(`[data-testid="result-row"][data-item="${filename}"]`)).toHaveCount(1);
  await expect(page.locator('[data-testid="result-row"]')).toHaveCount(1);
});

test('TC-G12-4 reviewer1 sees U1 and U2 results and reports', async ({ page }) => {
  await login(page, 'staff1');
  await upload(page, [imageFile('p5_nh0_nm0_nv0_review_u1.jpg')]);
  await login(page, 'staff2');
  await upload(page, [imageFile('p5_nh0_nm0_nv0_review_u2.jpg')]);
  await login(page, 'reviewer1');
  await page.goto('/results');
  await expect(page.locator('[data-testid="result-row"][data-unit="U1"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="result-row"][data-unit="U2"]')).toHaveCount(1);
  await expect(page.getByTestId('override-open')).toHaveCount(2);
  await page.goto('/report');
  await expect(page.locator('[data-testid="report-row"][data-unit="U1"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="report-row"][data-unit="U2"]')).toHaveCount(1);
});

test('TC-G9-2 report rate uses overridden status', async ({ page }) => {
  await login(page, 'staff1');
  const okFiles = Array.from({ length: 9 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_g92_ok${i}.jpg`));
  await upload(page, okFiles);
  await upload(page, [
    imageFile('p5_nh0_nm1_nv0_g92_warn.jpg'),
    imageFile('p0_nh0_nm0_nv0_g92_invalid.jpg'),
    imageFile('p5_nh0_nm0_nv0_poison_g92.jpg'),
  ]);
  await waitForFinishedRows(page, 12);
  await login(page, 'reviewer1');
  await page.goto('/results');
  const edited = page.locator('[data-testid="result-row"][data-item="p5_nh0_nm0_nv0_g92_ok0.jpg"]');
  await edited.getByTestId('override-open').click();
  await page.getByTestId('override-status').selectOption('WARN');
  await page.getByTestId('override-reason').fill('correcting report');
  await page.getByTestId('override-submit').click();
  await expect(edited).toHaveAttribute('data-status', 'WARN');
  await expect(edited).toHaveAttribute('data-original-status', 'OK');
  await page.goto('/report');
  const row = page.locator('[data-testid="report-row"][data-unit="U1"]');
  await expect(row).toHaveAttribute('data-ok-rate', '80.0');
  await expect(row).toHaveAttribute('data-alert', 'red');
  await expect(row).toHaveAttribute('data-total', '12');
  await expect(row).toHaveAttribute('data-n-ok', '8');
  await expect(row).toHaveAttribute('data-n-warn', '2');
});

test('TC-G9-3 report shows NA and no alert when denominator is zero', async ({ page }) => {
  await login(page, 'staff1');
  await upload(page, [
    imageFile('p0_nh0_nm0_nv0_g93_invalid.jpg'),
    imageFile('p5_nh0_nm0_nv0_poison_g93.jpg'),
  ]);
  await waitForFinishedRows(page, 2);
  await openReportAsReviewer(page);
  const row = page.locator('[data-testid="report-row"][data-unit="U1"]');
  await expect(row).toHaveAttribute('data-ok-rate', 'NA');
  await expect(row).toHaveAttribute('data-alert', 'none');
  await expect(row).toHaveAttribute('data-total', '2');
});

test('TC-G9-4 report rate rounds half up at 89.94, 89.95 and 89.96', async ({ page }) => {
  const rules = loadTypeScriptModule(path.join(APP_ROOT, 'web', 'lib', 'rules.ts'));
  const actual = [
    rules.okRate(17_988, 2_012, 0),
    rules.okRate(1_799, 201, 0),
    rules.okRate(17_992, 2_008, 0),
  ];
  await renderEvidence(page, 'TC-G9-4 · ผลคำนวณจาก web/lib/rules.ts', [
    ['89.94%', actual[0]], ['89.95%', actual[1]], ['89.96%', actual[2]],
  ]);
  expect(actual).toEqual(['89.9', '90.0', '90.0']);
  expect(rules.rateAlert(rules.okRate10(17_988, 2_012, 0))).toBe('red');
  expect(rules.rateAlert(rules.okRate10(1_799, 201, 0))).toBe('none');
  expect(rules.rateAlert(rules.okRate10(17_992, 2_008, 0))).toBe('none');
});

test('TC-G9-5 report counts the upload under the Asia/Bangkok submit date', async ({ page }) => {
  await login(page, 'staff1');
  await upload(page, [imageFile('p5_nh0_nm0_nv0_g95_today.jpg')]);
  await openReportAsReviewer(page);
  const expectedToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  const expectedYesterday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(Date.now() - 86_400_000));
  void expectedYesterday;
  const row = page.locator('[data-testid="report-row"][data-unit="U1"]');
  await expect(row).toHaveAttribute('data-total', '1');
  // The CSV export carries the Bangkok report date in its file name and rows.
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('report-export-csv').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain(expectedToday);
  const csv = fs.readFileSync(await download.path(), 'utf8');
  expect(csv).toContain(expectedToday);
});

test('TC-AUTH-1 all four roles sign in and a wrong password does not create a session', async ({ page }) => {
  for (const [username, destination] of [
    ['staff1', '/submit'], ['staff2', '/submit'], ['reviewer1', '/results'], ['admin1', '/telemetry'],
  ]) {
    await login(page, username);
    await expect(page).toHaveURL(new RegExp(`${destination}(?:\\?.*)?$`));
    const cookies = await page.context().cookies();
    expect(cookies.some((cookie) => cookie.name === 'sitegate_session')).toBeTruthy();
  }
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByTestId('login-username').fill('staff1');
  await page.getByTestId('login-password').fill('wrong-pass');
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/login\?error=1$/);
  await expect(page.locator('p.error')).toBeVisible();
  expect((await page.context().cookies()).some((cookie) => cookie.name === 'sitegate_session')).toBeFalsy();
});

test('TC-RES-1 results show 300 final rows in descending order with row evidence', async ({ page }) => {
  test.setTimeout(300_000);
  await login(page, 'staff1');
  let sent = 0;
  while (sent < 300) {
    const batchSize = Math.min(30, 300 - sent);
    const files = Array.from({ length: batchSize }, (_, i) => {
      const item = String(sent + i + 1).padStart(3, '0');
      return imageFile(`p5_nh0_nm0_nv0_r${item}.jpg`);
    });
    await upload(page, files);
    sent += batchSize;
    await page.goto('/results');
    await waitForFinishedRows(page, sent, 60_000);
  }
  await expect(page.getByTestId('result-row')).toHaveCount(300);
  const first = page.getByTestId('result-row').first();
  await expect(first).toHaveAttribute('data-item', 'p5_nh0_nm0_nv0_r300.jpg');
  for (const [name, value] of [
    ['data-unit', 'U1'], ['data-urgent', 'false'], ['data-status', 'OK'],
    ['data-original-status', 'OK'], ['data-attempts', '1'],
  ]) await expect(first).toHaveAttribute(name, value);
  for (const name of ['data-item', 'data-seq', 'data-upstream', 'data-request-id']) {
    expect(await first.getAttribute(name), `${name} must be present on every result row`).toBeTruthy();
  }
  const cells = first.locator('td');
  await expect(cells.nth(8)).toHaveText('5');
  await expect(cells.nth(9)).toHaveText('0');
  await expect(cells.nth(10)).toHaveText('0');
  await expect(cells.nth(11)).toHaveText('0');
});

test('TC-SYS-1 health and build stamp match the mock deployment', async ({ page, request }) => {
  const started = Date.now();
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
  expect(Date.now() - started).toBeLessThanOrEqual(600_000);
  await login(page, 'admin1');
  await page.goto('/telemetry');
  const stamp = page.getByTestId('build-stamp');
  await expect(stamp).toHaveAttribute('data-student-tag', 'hw-9a-3j9y6x');
  await expect(stamp).toHaveAttribute('data-ai-mode', 'mock');
  expect(await stamp.getAttribute('data-commit')).toMatch(/^[0-9a-f]{7,12}$/i);
  expect(await stamp.getAttribute('data-utc')).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
});

test('TC-SYS-2 test control API requires the correct key', async ({ page, request }) => {
  const noKey = await request.post('/api/test/reset');
  const wrongKey = await request.post('/api/test/reset', { headers: { 'X-Test-Key': 'wrong-test-key' } });
  const validKey = await request.post('/api/test/reset', { headers: { 'X-Test-Key': TEST_KEY } });
  const deniedDispatcher = await request.post('/api/test/dispatcher', {
    headers: { 'X-Test-Key': 'wrong-test-key' }, data: { paused: true },
  });
  expect(noKey.status()).toBe(403);
  expect(wrongKey.status()).toBe(403);
  expect(validKey.status()).toBeGreaterThanOrEqual(200);
  expect(validKey.status()).toBeLessThan(300);
  expect(deniedDispatcher.status()).toBe(403);
  await renderEvidence(page, 'TC-SYS-2 · test API access', [
    ['no key', noKey.status()], ['wrong key', wrongKey.status()], ['correct key', validKey.status()],
    ['dispatcher with wrong key', deniedDispatcher.status()],
  ]);
});

test('TC-SYS-3 upstream rejects an invalid bearer and dispatcher requests succeed without logging credentials', async ({ page, request }) => {
  const before = readPredictRequestCount();
  const rejected = await request.post('http://127.0.0.1:8080/predict', {
    headers: { Authorization: 'Bearer invalid-test-key' }, data: {},
  });
  expect(rejected.status()).toBe(401);
  await login(page, 'staff1');
  const filename = 'p5_nh0_nm0_nv0_sys3.jpg';
  await upload(page, [imageFile(filename)]);
  await waitForFinishedRows(page, 1);
  await expect(page.locator(`[data-testid="result-row"][data-item="${filename}"]`)).toHaveAttribute('data-status', 'OK');
  expect(readPredictRequestCount() - before).toBeGreaterThan(0);
  const log = fs.existsSync(NGINX_LOG) ? fs.readFileSync(NGINX_LOG, 'utf8') : '';
  expect(log).not.toMatch(/Bearer\s+[A-Za-z0-9._~-]+/);
});

test('TC-SYS-4 a normal batch reaches both upstreams and telemetry exposes both rows', async ({ page }) => {
  await login(page, 'staff1');
  const before = readPredictUpstreamCounts();
  const files = Array.from({ length: 30 }, (_, i) => imageFile(`p5_nh0_nm0_nv0_sys4_${String(i + 1).padStart(2, '0')}.jpg`));
  await upload(page, files);
  await waitForFinishedRows(page, 30);
  const after = readPredictUpstreamCounts();
  expect(after.gpu0 - before.gpu0).toBeGreaterThan(0);
  expect(after.gpu1 - before.gpu1).toBeGreaterThan(0);
  await login(page, 'admin1');
  await page.goto('/telemetry');
  const groups = page.getByTestId('telemetry-group');
  await expect(groups).toHaveCount(2);
  for (let i = 0; i < 2; i += 1) {
    await expect(groups.nth(i)).toHaveAttribute('data-state', 'up');
    expect(Number(await groups.nth(i).locator('td').nth(2).textContent())).toBeGreaterThan(0);
  }
});

test('TC-SYS-5 GPU failover run has zero errors from second 40 to 90 with GPU 1 restarted after 90 s', async ({ page }) => {
  // Mock mode cannot stop a real GPU group, so this case reads the real failover artifacts of the GPU run.
  const summary = JSON.parse(fs.readFileSync(path.join(GPU_RESULTS, 'serving', 'summary.json'), 'utf8'));
  const timeline = JSON.parse(fs.readFileSync(path.join(GPU_RESULTS, 'serving', 'failover_timeline.json'), 'utf8'));
  const fo = summary.failover;
  const stopS = (Date.parse(timeline.stop_utc) - Date.parse(timeline.t0_utc)) / 1000;
  const restartS = (Date.parse(timeline.restart_utc) - Date.parse(timeline.t0_utc)) / 1000;
  await renderEvidence(page, 'TC-SYS-5 · GPU failover artifacts (' + timeline.tag + ')', [
    ['stopped upstreams', timeline.stopped_upstreams.join(', ')], ['stop at (s)', stopS.toFixed(1)],
    ['restart at (s)', restartS.toFixed(1)], ['errors 0-30', fo.errors_0_30], ['errors 30-40', fo.errors_30_40],
    ['errors 40-90', fo.errors_40_90], ['requests', fo.requests], ['summary pass', fo.pass],
  ]);
  expect(stopS).toBeGreaterThanOrEqual(29);
  expect(stopS).toBeLessThanOrEqual(31);
  expect(restartS).toBeGreaterThanOrEqual(90);
  expect(fo.errors_40_90).toBe(0);
});

test('TC-MODEL-1 training artifacts meet the dataset, epoch, time and F1 requirements', async ({ page }) => {
  // Reads the real training artifacts of the GPU run (weights are Release assets; their sha256 is in model-card.json).
  const train = path.join(GPU_RESULTS, 'train');
  const config = JSON.parse(fs.readFileSync(path.join(train, 'train-config.json'), 'utf8'));
  const card = JSON.parse(fs.readFileSync(path.join(train, 'model-card.json'), 'utf8'));
  const val = JSON.parse(fs.readFileSync(path.join(train, 'val_metrics.json'), 'utf8'));
  const files = Object.fromEntries((card.files || []).map((f) => [f.name, f.sha256]));
  await renderEvidence(page, 'TC-MODEL-1 · training artifacts (' + config.tag + ')', [
    ['base model', config.base_model], ['epochs completed', card.epochs_completed], ['train seconds', card.train_seconds],
    ['val F1 baseline', val.baseline.f1_no_hardhat], ['val F1 trained', val.trained.f1_no_hardhat],
    ['F1 delta', val.f1_delta_trained_minus_baseline], ['best.pt sha256', files['best.pt'] || 'missing'],
    ['baseline.pt sha256', files['baseline.pt'] || 'missing'],
  ]);
  expect(fs.existsSync(path.join(train, 'data.yaml'))).toBeTruthy();
  expect(Number(card.epochs_completed)).toBeGreaterThanOrEqual(10);
  expect(Number(card.train_seconds)).toBeLessThanOrEqual(Number(config.train_max_min) * 60);
  expect(val.trained.f1_no_hardhat).toBeGreaterThanOrEqual(0.8);
  expect(val.f1_delta_trained_minus_baseline).toBeGreaterThanOrEqual(0.05);
  expect(files['best.pt']).toMatch(/^[0-9a-f]{64}$/);
  expect(files['baseline.pt']).toMatch(/^[0-9a-f]{64}$/);
});

test('TC-SLO-1 serving reports meet p95 and error-rate limits at c1, c2 and c3', async ({ page }) => {
  // Reads the real load-test summary of the GPU run (mock mode has no GPU serving).
  const summary = JSON.parse(fs.readFileSync(path.join(GPU_RESULTS, 'serving', 'summary.json'), 'utf8'));
  const rows = [];
  for (const cfg of ['c1', 'c2', 'c3']) {
    const passing = summary[cfg].levels.filter((l) => l.pass);
    const atCap = passing.find((l) => l.n === summary[cfg].capacity);
    rows.push([cfg + ' capacity', summary[cfg].capacity + ' users · p95 ' + (atCap ? atCap.p95_ms : '?') + ' ms · err ' + (atCap ? atCap.error_rate_pct : '?') + '%']);
    expect(atCap, cfg + ' capacity level must be a passing level').toBeTruthy();
    for (const l of passing) {
      expect(l.p95_ms).toBeLessThanOrEqual(summary.slo.p95_latency_ms);
      expect(l.error_rate_pct).toBeLessThan(summary.slo.error_rate_pct_lt);
    }
  }
  await renderEvidence(page, 'TC-SLO-1 · GPU load summary (' + summary.tag + ')', rows);
  expect(summary.c3.capacity).toBeGreaterThanOrEqual(summary.c1.capacity);
});

test('TC-SEC-1 repository scan and test API deny requests without a key', async ({ page, request }) => {
  // Scan every source file of the app (the container copy is not a git checkout, so walk the tree).
  const skip = new Set(['node_modules', '.next', 'test-results', 'logs', '.playwright-cli', 'evidence']);
  const files = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full); else if (fs.statSync(full).size < 2_000_000) files.push(full);
    }
  })(APP_ROOT);
  const pattern = /(github_pat_[A-Za-z0-9_]{20,}|ghp_[A-Za-z0-9]{30,}|hf_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9]{32,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;
  const hits = files.filter((f) => !/BUGS-SECRET/i.test(f) && pattern.test(fs.readFileSync(f, 'utf8')));
  const envFiles = files.filter((f) => path.basename(f) === '.env');
  const example = fs.readFileSync(path.join(APP_ROOT, '.env.example'), 'utf8');
  const noKey = await request.post('/api/test/reset');
  await renderEvidence(page, 'TC-SEC-1 · repository security checks', [
    ['files scanned', files.length], ['secret-pattern hits', hits.map((f) => path.relative(APP_ROOT, f)).join(', ') || 'none'],
    ['.env files', envFiles.length], ['.env.example AI_MODE', (example.match(/^AI_MODE=.*$/m) || ['missing'])[0]],
    ['test API without key', noKey.status()],
  ]);
  expect(files.length).toBeGreaterThan(20);
  expect(hits).toEqual([]);
  expect(envFiles).toEqual([]);
  expect(example).toMatch(/^AI_MODE=mock$/m);
  expect(noKey.status()).toBe(403);
});

test('TC-BUG-1 BUG_MODE 0 and 1 boundary-run evidence is recorded', async ({ page }) => {
  // D5 evidence: the full suite was run against BUG_MODE=1 into test/evidence/bughunt/ and summarised in test/BUG-HUNT.md.
  const report = fs.readFileSync(path.join(APP_ROOT, 'test', 'BUG-HUNT.md'), 'utf8');
  const run = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'test', 'evidence', 'bughunt', 'run-bugmode1.json'), 'utf8'));
  const failed = [];
  (function walk(suite) {
    for (const s of suite.suites || []) walk(s);
    for (const spec of suite.specs || []) {
      const r = spec.tests[0].results.at(-1);
      if (r && r.status !== 'passed') failed.push(spec.title.match(/TC-[A-Z0-9]+-\d+/)[0]);
    }
  })({ suites: run.suites });
  await renderEvidence(page, 'TC-BUG-1 · BUG_MODE=1 run vs BUG-HUNT.md', [
    ['failed in BUG_MODE=1 run', failed.join(', ')], ['BUG-HUNT.md says', (report.match(/จับได้\s*\*?\*?\s*\d+\s*จาก\s*3/) || ['?'])[0]],
  ]);
  for (const tc of ['TC-R2-3', 'TC-R4-5', 'TC-G3-3']) expect(failed).toContain(tc);
  expect(report).toMatch(/BUG_MODE=0/);
  expect(report).toMatch(/BUG_MODE=1/);
  expect(report).toMatch(/จับได้\s*\*?\*?\s*3\s*จาก\s*3/);
});
