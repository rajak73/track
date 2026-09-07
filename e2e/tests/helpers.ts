import { expect, type Page } from "@playwright/test";

export async function demoLogin(page: Page): Promise<string> {
  await page.goto("/login");
  await page.getByTestId("demo-login").click();
  await page.waitForURL(/\/app\/b\//, { timeout: 120_000 });
  const brandId = page.url().match(/\/app\/b\/([^/?]+)/)?.[1];
  expect(brandId).toBeTruthy();
  return brandId!;
}

/**
 * Signs in as the operator, not as a customer.
 *
 * The demo account is deliberately NOT a super-admin: a customer login must never reach the
 * operator console. Anything under /admin therefore needs this instead of demoLogin.
 */
export async function operatorLogin(page: Page): Promise<void> {
  // Let any in-flight client navigation settle first. Clearing cookies does not cancel a
  // redirect that is already on its way, so without this the app's own "you are signed in, go
  // to your brand" navigation wins the race and the login form we are about to fill in never
  // renders — which reads as a 3-minute timeout on an unrelated assertion.
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.context().clearCookies();

  const email = page.getByLabel(/email/i);
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    if (await email.isVisible().catch(() => false)) break;
  }
  await expect(email).toBeVisible({ timeout: 30_000 });

  await email.fill("operator@growthos.in");
  await page.getByLabel(/password/i).fill(process.env.DEMO_PASSWORD ?? "demo1234");
  await page.getByRole("button", { name: /^log in$/i }).click();
  await page.waitForURL(/\/(app|admin)/, { timeout: 120_000 });
}

export async function waitForHeading(page: Page, text: string | RegExp) {
  await expect(page.locator("h1").filter({ hasText: text }).first()).toBeVisible({
    timeout: 60_000,
  });
}
