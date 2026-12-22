// C1 (phase serve): send the first 10 ORDER items of hidden_eval through the local web in AI_MODE=gpu.
const { test, expect } = require("@playwright/test");
const path = require("node:path");
const ORDER10 = ["bce86afc","667e817d","bbf10730","26e0727d","3a5d910e","116f4358","86da41ea","62bbd8db","77e8d8d4","fab2bbcb"];
const DIR = process.env.HIDDEN_DIR || "/workspace/hw9a/hidden_eval";
test.use({ baseURL: process.env.BASE_URL || "http://127.0.0.1:3430", video: { mode: "on", size: { width: 960, height: 540 } }, viewport: { width: 960, height: 540 } });
test.setTimeout(300_000);
test("C1 gpu e2e: 10 ORDER items via web", async ({ page }) => {
  await page.goto("/login");
  await page.getByTestId("login-username").fill("staff1");
  await page.getByTestId("login-password").fill(process.env.SEED_PASSWORD || "Hw-test-pass");
  await page.getByTestId("login-submit").click();
  await page.waitForURL(/\/(submit|results|report|telemetry)?(?:\?.*)?$/);
  await page.goto("/submit");
  await page.getByTestId("submit-files").setInputFiles(ORDER10.map(id => path.join(DIR, id + ".jpg")));
  await page.getByTestId("submit-send").click();
  await page.waitForTimeout(1500);
  await page.goto("/results");
  for (let i = 0; i < 90; i++) {
    const pending = await page.locator("[data-testid=\"result-row\"][data-status=\"PENDING\"], [data-testid=\"result-row\"][data-status=\"QUEUED\"], [data-testid=\"result-row\"][data-status=\"PROCESSING\"]").count();
    const rows = await page.getByTestId("result-row").count();
    if (rows >= 10 && pending === 0) break;
    await page.waitForTimeout(2000); await page.reload();
  }
  await expect(page.getByTestId("build-stamp")).toBeVisible();
  await page.waitForTimeout(2500);
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByTestId("login-username").fill("admin1");
  await page.getByTestId("login-password").fill(process.env.SEED_PASSWORD || "Hw-test-pass");
  await page.getByTestId("login-submit").click();
  await page.waitForTimeout(800);
  await page.goto("/telemetry");
  await page.waitForTimeout(4000);
});
