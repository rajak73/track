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
  // Drop any customer session first: /login redirects a signed-in user straight back into the
  // app, so without this the form we are about to fill in is never rendered.
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel(/email/i).fill("operator@growthos.in");
  await page.getByLabel(/password/i).fill(process.env.DEMO_PASSWORD ?? "demo1234");
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await page.waitForURL(/\/(app|admin)/, { timeout: 120_000 });
}

export async function waitForHeading(page: Page, text: string | RegExp) {
  await expect(page.locator("h1").filter({ hasText: text }).first()).toBeVisible({
    timeout: 60_000,
  });
}
