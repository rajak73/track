import { test, expect } from "@playwright/test";

/**
 * §3/§52. Losing a password must not mean losing the business account. This walks the whole
 * recovery the way an owner would: ask for a link, follow it, choose a new password, and find
 * that the old one no longer works.
 */
test.describe.serial("password reset", () => {
  const suffix = Date.now().toString(36);
  const email = `reset-${suffix}@salon.in`;
  const original = "original-password";
  const replacement = "replacement-password";

  test("an owner can sign up", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel(/name/i).fill("Reset Tester");
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(original);
    await page.getByRole("button", { name: /sign up|create account/i }).click();
    await page.waitForURL(/\/(onboarding|app)/, { timeout: 120_000 });
  });

  test("requesting a link never reveals whether an account exists", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/forgot-password");
    await page.getByLabel(/email/i).fill(`definitely-not-a-user-${suffix}@nowhere.in`);
    await page.getByTestId("request-reset").click();
    // Same confirmation as a real account would produce.
    await expect(page.getByTestId("reset-requested")).toBeVisible();
    await expect(page.getByText(/if that address has an account/i)).toBeVisible();
    // ...and no usable link, because there is no account behind it.
    await expect(page.getByTestId("dev-reset-link")).toHaveCount(0);
  });

  test("the owner sets a new password and the old one stops working", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/forgot-password");
    await page.getByLabel(/email/i).fill(email);
    await page.getByTestId("request-reset").click();

    // No email provider is configured locally, so the app shows the link rather than pretending.
    const link = page.getByTestId("dev-reset-link");
    await expect(link).toBeVisible();
    const resetUrl = (await link.getAttribute("href"))!;

    await page.goto(resetUrl);
    await page.getByLabel(/^new password$/i).fill(replacement);
    await page.getByLabel(/confirm/i).fill(replacement);
    await page.getByTestId("set-new-password").click();
    await page.waitForURL(/\/login/, { timeout: 60_000 });

    // The old password is dead.
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(original);
    await page.getByRole("button", { name: /^log in$/i }).click();
    await expect(page.getByText(/invalid email or password/i)).toBeVisible({ timeout: 30_000 });

    // The new one works. (The form clears the email after a failed attempt, so fill both.)
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(replacement);
    await page.getByRole("button", { name: /^log in$/i }).click();
    await page.waitForURL(/\/(app|onboarding)/, { timeout: 120_000 });

    // And the link cannot be replayed.
    await page.context().clearCookies();
    await page.goto(resetUrl);
    await expect(page.getByText(/this link has expired/i)).toBeVisible();
  });
});
