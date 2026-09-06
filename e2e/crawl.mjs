import { chromium } from "@playwright/test";
const BASE = process.env.BASE ?? "http://localhost:3000";
const OUT =
  "/private/tmp/claude-501/-Users-rajakumar-track/629cca93-cabe-4424-a554-d9d69eb23624/scratchpad/shots";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await ctx.newPage();
page.setDefaultTimeout(120000);
page.setDefaultNavigationTimeout(120000);
const issues = [];
page.on("console", (m) => {
  if (m.type() === "error")
    issues.push({ page: page.url(), type: "console", text: m.text().slice(0, 300) });
});
page.on("pageerror", (e) =>
  issues.push({ page: page.url(), type: "pageerror", text: String(e).slice(0, 300) }),
);
page.on("response", (r) => {
  if (r.status() >= 400 && !r.url().includes("_next/"))
    issues.push({ page: page.url(), type: `http ${r.status()}`, text: r.url() });
});

await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.getByTestId("demo-login").click();
await page.waitForURL(/\/app\/b\//, { timeout: 90000 });
await page.waitForLoadState("networkidle");
const brandUrl = page.url();
const brandId = brandUrl.match(/\/app\/b\/([^/?]+)/)?.[1];
console.log("logged in →", brandUrl);
const b = `/app/b/${brandId}`;
const pages = [
  `${b}`,
  `${b}/brain`,
  `${b}/trends`,
  `${b}/competitors`,
  `${b}/opportunities`,
  `${b}/studio`,
  `${b}/calendar`,
  `${b}/calendar?view=list`,
  `${b}/analytics`,
  `${b}/leads`,
  `${b}/revenue`,
  `${b}/integrations`,
  `/app/brands`,
  `/app/team`,
  `/app/billing`,
  `/app/settings`,
  `/admin`,
];
const timings = [];
for (const p of pages) {
  const t = Date.now();
  const res = await page.goto(`${BASE}${p}`, { waitUntil: "networkidle", timeout: 120000 });
  await page
    .locator("h1")
    .first()
    .waitFor({ state: "visible", timeout: 60000 })
    .catch(() => undefined);
  timings.push({ p, status: res?.status(), ms: Date.now() - t });
  await page.screenshot({ path: `${OUT}/${p.replace(/[^a-z0-9]+/gi, "_")}.png`, fullPage: false });
}
// drill into first trend + first content
await page.goto(`${BASE}${b}/trends`, { waitUntil: "networkidle" });
const trendHref = await page.locator(`a[href*="/trends/"]`).first().getAttribute("href");
if (trendHref) {
  const t = Date.now();
  const r = await page.goto(`${BASE}${trendHref}`, { waitUntil: "networkidle" });
  timings.push({ p: trendHref, status: r?.status(), ms: Date.now() - t });
  await page.screenshot({ path: `${OUT}/trend_detail.png` });
}
await page.goto(`${BASE}${b}/studio`, { waitUntil: "networkidle" });
const contentHref = await page.locator(`a[href*="/studio/"]`).first().getAttribute("href");
if (contentHref) {
  const t = Date.now();
  const r = await page.goto(`${BASE}${contentHref}`, { waitUntil: "networkidle" });
  timings.push({ p: contentHref, status: r?.status(), ms: Date.now() - t });
  await page.screenshot({ path: `${OUT}/content_detail.png`, fullPage: true });
}
// mobile viewport check
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${BASE}${b}`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${OUT}/mobile_dashboard.png` });
await page.goto(`${BASE}${b}/opportunities`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${OUT}/mobile_blitz.png` });
console.table(timings);
console.log("ISSUES", JSON.stringify(issues, null, 1));
await browser.close();
