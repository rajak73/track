/**
 * Authenticated browser audit of a running GrowthOS build.
 *
 *   BASE=http://localhost:3100 node e2e/crawl.mjs
 *
 * Walks every operator-facing page as a logged-in user and reports what a screenshot cannot:
 * console errors, page exceptions, failed network calls, and mobile layout overflow. Exits
 * non-zero when it finds any, so it can gate a release rather than just inform one.
 *
 * Screenshots land in a GrowthOS-managed temp directory, which `pnpm clean:temp` reclaims.
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = process.env.BASE ?? "http://localhost:3000";
// One stable directory, refreshed each run: screenshots are output worth keeping until the
// next audit, but a new directory per run would quietly accumulate them forever.
const OUT = process.env.CRAWL_OUT ?? path.join(os.tmpdir(), "growthos-e2e-audit-latest");
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const issues = [];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await ctx.newPage();
page.setDefaultTimeout(120000);
page.setDefaultNavigationTimeout(120000);

page.on("console", (m) => {
  if (m.type() === "error")
    issues.push({ page: page.url(), type: "console", text: m.text().slice(0, 300) });
});
page.on("pageerror", (e) =>
  issues.push({ page: page.url(), type: "pageerror", text: String(e).slice(0, 300) }),
);
page.on("response", (r) => {
  // _next/ assets 404 harmlessly during client navigation; everything else is a real failure.
  if (r.status() >= 400 && !r.url().includes("_next/"))
    issues.push({ page: page.url(), type: `http ${r.status()}`, text: r.url() });
});

await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.getByTestId("demo-login").click();
await page.waitForURL(/\/app\/b\//, { timeout: 90000 });
await page.waitForLoadState("networkidle");
const brandId = page.url().match(/\/app\/b\/([^/?]+)/)?.[1];
console.log("logged in →", page.url());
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
  `${b}/salon`,
  `${b}/integrations`,
  `/app/brands`,
  `/app/team`,
  `/app/billing`,
  `/app/settings`,
  `/admin`,
  `/admin/pilot`,
];

const shot = (name) => `${OUT}/${name.replace(/[^a-z0-9]+/gi, "_").slice(0, 80)}.png`;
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
  await page.screenshot({ path: shot(p) });
}

// Detail pages are where server/client boundaries and heavy media actually get exercised.
await page.goto(`${BASE}${b}/trends`, { waitUntil: "networkidle" });
const trendHref = await page.locator(`a[href*="/trends/"]`).first().getAttribute("href");
if (trendHref) {
  const t = Date.now();
  const r = await page.goto(`${BASE}${trendHref}`, { waitUntil: "networkidle" });
  timings.push({ p: trendHref, status: r?.status(), ms: Date.now() - t });
  await page.screenshot({ path: shot("trend_detail") });
}
await page.goto(`${BASE}${b}/studio`, { waitUntil: "networkidle" });
const contentHref = await page.locator(`a[href*="/studio/"]`).first().getAttribute("href");
if (contentHref) {
  const t = Date.now();
  const r = await page.goto(`${BASE}${contentHref}`, { waitUntil: "networkidle" });
  timings.push({ p: contentHref, status: r?.status(), ms: Date.now() - t });
  await page.screenshot({ path: shot("content_detail"), fullPage: true });
}

// Mobile: a phone is the pilot's actual device, so overflow here is a real defect.
await page.setViewportSize({ width: 390, height: 844 });
const mobilePages = [`${b}`, `${b}/opportunities`, `${b}/leads`, `${b}/revenue`, `${b}/studio`];
for (const p of mobilePages) {
  await page.goto(`${BASE}${p}`, { waitUntil: "networkidle" });
  // globalThis.document, not a bare `document`: this callback is serialised into the browser,
  // but eslint still parses it as Node source, where `document` is undefined.
  const overflow = await page.evaluate(() => {
    const d = globalThis.document.documentElement;
    return { scrollW: d.scrollWidth, clientW: d.clientWidth };
  });
  // A couple of pixels is rounding; more than that is a layout that does not fit the screen.
  if (overflow.scrollW > overflow.clientW + 2)
    issues.push({
      page: p,
      type: "mobile-overflow",
      text: `scrollWidth ${overflow.scrollW} > viewport ${overflow.clientW}`,
    });
  await page.screenshot({ path: shot(`mobile_${p}`) });
}

console.table(timings);
const slow = timings.filter((t) => (t.ms ?? 0) > 10000);
if (slow.length) console.log("SLOW (>10s):", slow.map((s) => `${s.p} ${s.ms}ms`).join(", "));
console.log(`screenshots: ${OUT}`);
console.log("ISSUES", JSON.stringify(issues, null, 1));
await browser.close();
process.exit(issues.length ? 1 : 0);
