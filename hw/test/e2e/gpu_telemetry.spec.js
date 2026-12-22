// GPU scenes (load / failover): keep web traffic flowing through the dispatcher and record /telemetry.
const { test } = require("@playwright/test");
const fs = require("node:fs"); const path = require("node:path");
const DIR = process.env.HIDDEN_DIR || "/workspace/hw9a/hidden_eval";
const DURATION = Number(process.env.DURATION_S || 60) * 1000;
test.use({ baseURL: process.env.BASE_URL || "http://127.0.0.1:3430", video: { mode: "on", size: { width: 960, height: 540 } }, viewport: { width: 960, height: 540 } });
test.setTimeout(DURATION + 120_000);
async function login(page, user) {
  await page.goto("/login");
  await page.getByTestId("login-username").fill(user);
  await page.getByTestId("login-password").fill(process.env.SEED_PASSWORD || "Hw-test-pass");
  await page.getByTestId("login-submit").click();
  await page.waitForURL(/\/(submit|results|report|telemetry)?(?:\?.*)?$/);
}
test("gpu telemetry scene", async ({ page, browser }) => {
  const staffCtx = await browser.newContext({ baseURL: process.env.BASE_URL || "http://127.0.0.1:3430" });
  const staff = await staffCtx.newPage(); await login(staff, "staff1"); const context = staffCtx;
  await page.goto("/login");
  await page.getByTestId("login-username").fill("admin1");
  await page.getByTestId("login-password").fill(process.env.SEED_PASSWORD || "Hw-test-pass");
  await page.getByTestId("login-submit").click();
  await page.waitForURL(/\/(submit|results|report|telemetry)?(?:\?.*)?$/);
  const files = fs.readdirSync(DIR).filter(f => f.endsWith(".jpg")).sort();
  const t0 = Date.now(); console.log("SCENE_START_MS", t0);
  await page.goto("/telemetry");
  let i = 0; let stop = false;
  const pump = (async () => { while (!stop) {
    const batch = Array.from({ length: 6 }, () => files[(i++) % files.length]);
    const multipart = {}; batch.forEach((f, k) => { multipart["files" + (k ? "_" + k : "")] = { name: f, mimeType: "image/jpeg", buffer: fs.readFileSync(path.join(DIR, f)) }; });
    try { await context.request.post("/api/submit", { multipart }); } catch (e) {}
    await new Promise(r => setTimeout(r, 1500)); } })();
  while (Date.now() - t0 < DURATION) await page.waitForTimeout(1000);
  stop = true; await pump; await staffCtx.close();
});
