import { expect, type Page } from "@playwright/test";

export async function demoLogin(page: Page): Promise<string> {
  await page.goto("/login");
  await page.getByTestId("demo-login").click();
  await page.waitForURL(/\/app\/b\//, { timeout: 120_000 });
  const brandId = page.url().match(/\/app\/b\/([^/?]+)/)?.[1];
  expect(brandId).toBeTruthy();
  return brandId!;
}

export async function waitForHeading(page: Page, text: string | RegExp) {
  await expect(page.locator("h1").filter({ hasText: text }).first()).toBeVisible({
    timeout: 60_000,
  });
}
