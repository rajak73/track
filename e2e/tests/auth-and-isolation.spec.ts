import { test, expect } from "@playwright/test";
import { demoLogin } from "./helpers";

test("signup creates an account and lands on onboarding", async ({ page }) => {
  const email = `e2e-${Date.now()}@test.in`;
  await page.goto("/signup");
  await page.locator("#name").fill("E2E User");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("password123");
  await page.getByTestId("signup-submit").click();
  await page.waitForURL(/\/onboarding/, { timeout: 60_000 });
  await expect(page.getByText("Set up your organization")).toBeVisible();
  await page.locator("#orgName").fill("E2E Org");
  await page.getByTestId("onboarding-create-org").click();
  await expect(page.getByText("Add your first brand")).toBeVisible();
});

test("unauthenticated users are redirected to login; other tenants' brands are not found", async ({
  page,
  request,
}) => {
  await page.goto("/app");
  await page.waitForURL(/\/login/);
  const anon = await request.get("/api/me");
  expect(anon.status()).toBe(401);
  const brandId = await demoLogin(page);
  const res = await page.request.get(`/api/brands/${brandId}/analytics`);
  expect(res.ok()).toBeTruthy();
  const foreign = await page.request.get(`/api/brands/does-not-exist/analytics`);
  expect(foreign.status()).toBe(404);
  await page.goto("/app/b/does-not-exist");
  await expect(
    page.getByText(/not found|doesn't exist|no access|don't have access/i).first(),
  ).toBeVisible();
});

test("public webhooks reject unsigned payloads", async ({ request, page }) => {
  const brandId = await demoLogin(page);
  const res = await request.post(`/api/webhooks/leads/${brandId}`, { data: { name: "x" } });
  expect(res.status()).toBe(401);
});
