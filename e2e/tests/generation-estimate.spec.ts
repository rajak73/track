import { test, expect } from "@playwright/test";
import { demoLogin, waitForHeading } from "./helpers";

/**
 * §18/§56. The render button used to quote the format's base credits — a number that ignores
 * premium footage and can understate the real charge several times over — while the endpoint
 * that computes the true cost sat unused. The owner learned the price after the money was gone.
 */
test("the owner sees what a reel will actually cost before creating it", async ({ page }) => {
  const brandId = await demoLogin(page);
  await page.goto(`/app/b/${brandId}/studio`);
  await waitForHeading(page, /Create content|Content Studio/);

  // Find a creative that still needs rendering; published ones are locked.
  const hrefs = (
    await page
      .locator('a[href*="/studio/"]')
      .evaluateAll((as) => as.map((a) => a.getAttribute("href")))
  ).filter((h): h is string => Boolean(h));

  let opened = false;
  const estimateCalls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/estimate")) estimateCalls.push(r.url());
  });

  for (const href of hrefs.slice(0, 8)) {
    await page.goto(href);
    const render = page.getByTestId("render-final");
    if (await render.isVisible().catch(() => false)) {
      await render.click();
      opened = true;
      break;
    }
  }
  test.skip(!opened, "no creative awaiting a final render in the demo workspace");

  // The estimate must come from the server, not from a constant in the button label.
  await expect(page.getByTestId("render-estimate")).toBeVisible({ timeout: 60_000 });
  expect(estimateCalls.length, "the estimate endpoint must be called").toBeGreaterThan(0);

  // Credits and premium seconds are both stated before anything is charged.
  await expect(page.getByTestId("estimate-credits")).toBeVisible();
  await expect(page.getByTestId("estimate-premium-seconds")).toBeVisible();

  // With no video provider configured the owner is told it will fall back — and that she is
  // not paying premium for it.
  const premium = await page.getByTestId("estimate-premium-seconds").innerText();
  expect(premium.toLowerCase()).toMatch(/own photos|none|left in your plan/);

  // Nothing is spent by looking.
  await page.getByRole("button", { name: /^cancel$/i }).click();
  await expect(page.getByTestId("render-estimate")).toHaveCount(0);
});
