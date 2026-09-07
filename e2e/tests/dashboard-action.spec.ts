import { test, expect } from "@playwright/test";
import { demoLogin } from "./helpers";

/**
 * §10/§11. The dashboard used to open with efficiency ratios — approval rate,
 * approved-to-published — which answer a growth team's questions, not an owner's. She opens the
 * app between clients and needs one sentence: what needs me right now.
 */
test("the dashboard leads with one thing to do, then business outcomes", async ({ page }) => {
  const brandId = await demoLogin(page);
  await page.goto(`/app/b/${brandId}`, { waitUntil: "networkidle" });

  // Exactly one action dominates, and it is an instruction with a way to act on it.
  const action = page.getByTestId("next-best-action");
  const caughtUp = page.getByTestId("all-caught-up");
  expect(
    (await action.count()) + (await caughtUp.count()),
    "the owner must be told either what to do or that she is up to date",
  ).toBe(1);

  if (await action.count()) {
    await expect(action).toBeVisible();
    await expect(page.getByTestId("next-best-action-cta")).toBeVisible();
    // It must read as an instruction, not a metric.
    const text = await action.innerText();
    expect(text.toLowerCase()).toContain("needs you now");
  }

  // Money leads the metrics; the efficiency ratios are a second read.
  // StatCard labels are uppercased in CSS, so innerText casing differs from the source.
  const body = (await page.locator("body").innerText()).toLowerCase();
  const revenueAt = body.indexOf("revenue from content");
  const ratioAt = body.indexOf("ideas approved");
  expect(revenueAt, "revenue must appear").toBeGreaterThan(-1);
  if (ratioAt > -1)
    expect(revenueAt, "business outcomes come before efficiency ratios").toBeLessThan(ratioAt);
});
