import { test, expect } from "@playwright/test";
import { demoLogin } from "./helpers";

/**
 * §46. Every screen a salon owner actually uses, at the two widths that matter, checked for two
 * things: it does not scroll sideways, and it does not leak our plumbing at her.
 *
 * The second is the one that regresses quietly. Provider states change wording as credentials come
 * and go, and the temptation is always to render the operator's sentence — which names environment
 * variables — because it is already on the object.
 */
const SURFACES = [
  ["Home", ""],
  ["Ideas", "/opportunities"],
  ["Studio", "/studio"],
  ["Leads", "/leads"],
  ["Revenue", "/revenue"],
  ["Analytics", "/analytics"],
  ["Connections", "/integrations"],
  ["Setup", "/salon"],
] as const;

/** Things that are true about our infrastructure and none of her business. */
const PLUMBING = [
  /[A-Z][A-Z0-9_]{6,}_(KEY|SECRET|TOKEN|ID|URL)\b/, // env var names
  /process\.env/,
  /\bundefined\b/,
  /\[object Object\]/,
  /\bNaN\b/,
  /Prisma|ECONNREFUSED|ETIMEDOUT|stack trace/i,
  /\bmock publisher\b/i,
];

for (const width of [390, 1440]) {
  test(`customer surfaces stay usable and honest at ${width}px`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const brandId = await demoLogin(page);

    for (const [name, path] of SURFACES) {
      await page.goto(`/app/b/${brandId}${path}`, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle").catch(() => undefined);

      const overflow = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(overflow.scroll, `${name} scrolls sideways at ${width}px`).toBeLessThanOrEqual(
        overflow.client + 2,
      );

      const body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      for (const pattern of PLUMBING) {
        expect(body, `${name} leaks ${pattern} at ${width}px`).not.toMatch(pattern);
      }
    }
  });
}

test("Connections explains each capability in her words, not ours", async ({ page }) => {
  const brandId = await demoLogin(page);
  await page.goto(`/app/b/${brandId}/integrations`);

  // The five states a customer-facing card may report. Anything else is an enum leaking.
  await expect(
    page.getByText(/Not connected|Connected|Test mode|Waiting on approval|Needs attention/).first(),
  ).toBeVisible();

  // Instagram is blocked externally, and she is told what she can still do about it.
  await expect(page.getByText(/post it yourself|export/i).first()).toBeVisible();

  // What each thing is FOR, in business terms.
  await expect(page.getByText(/Emails you a link if you forget your password/i)).toBeVisible();
  await expect(page.getByText(/Tracks which customers came from which post/i)).toBeVisible();
});
