import { test, expect } from "@playwright/test";
import { demoLogin } from "./helpers";

test("signup creates an account and lands on onboarding", async ({ page }) => {
  const email = `e2e-${Date.now()}@test.in`;
  await page.goto("/signup");
  await page.locator("#name").fill("E2E User");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("password123");
  await page.getByTestId("signup-submit").click();
  // Setup opens by asking which product they are here for, because everything it asks after
  // that is decided by the answer. Wait on the wizard rather than on the load event: signup is a
  // server action, so the move to /onboarding is a client navigation with no second document.
  await expect(page.getByTestId("onboarding-wizard")).toBeVisible({ timeout: 120_000 });
  expect(page.url()).toMatch(/\/onboarding/);
  await expect(page.locator("h1")).toContainText(/what brings you here/i);
  await expect(page.getByTestId("mode-BUSINESS")).toBeVisible();
  await expect(page.getByTestId("mode-CREATOR")).toBeVisible();

  // And answering it as a business reaches the vertical question it always did.
  await page.getByTestId("mode-BUSINESS").click();
  await page.getByTestId("onboarding-next").click();
  await expect(page.locator("h1")).toContainText(/what kind of business/i);
  await expect(page.getByTestId("vertical-SALON")).toBeVisible();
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

test("customer media is private: no session, no bytes", async ({ page, request }) => {
  const brandId = await demoLogin(page);

  // A 1x1 PNG, uploaded exactly the way a salon uploads a before/after photo.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const upload = await page.request.post(`/api/brands/${brandId}/assets`, {
    multipart: { file: { name: "private.png", mimeType: "image/png", buffer: png } },
  });
  expect(upload.status()).toBe(201);
  const { data } = (await upload.json()) as { data: { url: string } };
  const path = new URL(data.url).pathname;
  expect(path).toContain("/media/org/");

  // The owner's session reads it.
  const authed = await page.request.get(path);
  expect(authed.status()).toBe(200);

  // With no session there are no bytes, and no error page leaks the content either.
  const anon = await request.get(path);
  expect([401, 404]).toContain(anon.status());
  expect((await anon.body()).length).toBeLessThan(200);

  // A forged signature does not help.
  const forged = await request.get(
    `${path}?exp=${Math.floor(Date.now() / 1000) + 600}&sig=${"a".repeat(43)}`,
  );
  expect([401, 404]).toContain(forged.status());
});
