import { test, expect, type Page } from "@playwright/test";
import { operatorLogin, waitForHeading } from "./helpers";

/**
 * The export-first pilot rehearsal (§34, §35).
 *
 * Every stage of a real pilot is covered somewhere in this suite already — onboarding here,
 * payment there, ROI somewhere else. What was never asserted is that they join up for **one
 * salon, in order, with nobody touching source code in between**, which is the only question a
 * founder actually has before a first customer.
 *
 * Two halves, deliberately:
 *   1. The owner's journey, signup to attributed revenue.
 *   2. The operator's morning — the ten questions Raja has to answer about that salon without
 *      opening a database.
 *
 * Providers are whatever the environment has. With none configured this proves the flow, not the
 * creative quality, and must not be reported as real-provider verification.
 */
test.describe.serial("export-first pilot dry run", () => {
  const suffix = Date.now().toString(36);
  const email = `dryrun-${suffix}@aura.in`;
  const password = "dry-run-password";
  const business = `Dry Run Salon ${suffix}`;
  const customer = `Anjali ${suffix}`;
  let brandId = "";
  let trackingCode = "";
  let bookingReference = "";
  let demoBrandId = "";

  async function ownerLogin(page: Page) {
    await page.context().clearCookies();
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /^log in$/i }).click();
    await page.waitForURL(/\/(onboarding|app)/, { timeout: 120_000 });
  }

  test("1. she signs up and completes setup in one sitting", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel(/name/i).fill("Anjali");
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /sign up|create account/i }).click();
    await expect(page.getByTestId("onboarding-wizard")).toBeVisible({ timeout: 120_000 });

    // Setup opens by asking which product she is here for; a salon owner answers it once.
    await page.getByTestId("mode-BUSINESS").click();
    await page.getByTestId("onboarding-next").click();
    await expect(page.getByTestId("vertical-SALON")).toBeVisible({ timeout: 60_000 });

    await page.getByTestId("vertical-SALON").click();
    await page.getByTestId("onboarding-next").click();
    await page.getByTestId("onboarding-name").fill(business);
    await page.getByTestId("onboarding-next").click();
    await page.getByTestId("onboarding-location").fill("Jubilee Hills");
    await page.getByTestId("onboarding-next").click();
    await page.getByTestId("offering-add").click();
    await page.getByTestId("offering-name-0").fill("Keratin treatment");
    await page.getByTestId("offering-min-0").fill("3500");
    await page.getByTestId("onboarding-next").click();
    await page.getByTestId("onboarding-next").click(); // audience is optional
    await page.getByLabel(/booking whatsapp/i).fill("9876543210");
    await page.getByTestId("onboarding-next").click();
    await page.getByTestId("onboarding-next").click(); // tone
    await page.getByTestId("onboarding-next").click(); // assets

    await expect(page.getByTestId("readiness-summary")).toBeVisible({ timeout: 170_000 });
    await page.getByTestId("onboarding-go").click();
    await page.waitForURL(/\/app\/b\//, { timeout: 120_000 });
    brandId = page.url().match(/\/app\/b\/([^/?]+)/)![1]!;
  });

  test("2. her trend feed is scored before she ever opens it", async ({ page }) => {
    await ownerLogin(page);
    await page.goto(`/app/b/${brandId}/trends`);
    await waitForHeading(page, /What's worth posting/);
    // The failure this guards: a brand created a second ago showing a wall of "not yet scored".
    await expect(page.getByText(/Brand fit \d+/).first()).toBeVisible({ timeout: 60_000 });
  });

  test("3. she gets ideas, and approving one produces a preview", async ({ page }) => {
    await ownerLogin(page);
    await page.goto(`/app/b/${brandId}/opportunities`);
    await waitForHeading(page, "Ideas for you");
    const card = page.getByTestId("blitz-card");
    if (!(await card.isVisible().catch(() => false))) {
      await page.getByTestId("generate-opportunities").click();
      await expect(card).toBeVisible({ timeout: 170_000 });
    }
    await page.getByTestId("blitz-approve").click();
    await expect(page.getByText("Preview ready")).toBeVisible({ timeout: 170_000 });
  });

  test("4. she is told the cost before anything is spent, then renders", async ({ page }) => {
    test.setTimeout(600_000);
    await ownerLogin(page);
    await page.goto(`/app/b/${brandId}/studio`);
    await page.locator('a[href*="/studio/"]').first().click();
    await page.waitForURL(/\/studio\/[^/]+$/);

    await page.getByTestId("render-final").click();
    // Nothing is charged by looking: the estimate is the real one, shown first.
    await expect(page.getByTestId("render-estimate")).toBeVisible({ timeout: 60_000 });
    await page.getByTestId("confirm-render").click();
    await expect(page.getByText("Final creative rendered")).toBeVisible({ timeout: 300_000 });
  });

  test("5. she exports it, gets a tracking link, and marks it published", async ({ page }) => {
    await ownerLogin(page);
    await page.goto(`/app/b/${brandId}/studio`);
    await page.locator('a[href*="/studio/"]').first().click();

    // The export package is the pilot's publishing path, not a fallback.
    await page.getByRole("tab", { name: "Publishing" }).click();
    await page.getByRole("button", { name: "Add tracking link" }).click();
    await page.getByPlaceholder("919876543210").fill("919876543210");
    await page.getByRole("button", { name: "Create link" }).click();
    await expect(page.getByText("Tracking link created")).toBeVisible();
    const code = await page.locator("code").first().textContent();
    trackingCode = code?.split("/r/")[1]?.trim() ?? "";
    expect(trackingCode, "a tracked destination must exist before she posts").toBeTruthy();
  });

  test("6. a customer clicks the tracked link and reaches WhatsApp with a reference", async ({
    request,
  }) => {
    const res = await request.get(`/r/${trackingCode}`, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    const location = decodeURIComponent(res.headers()["location"] ?? "");
    expect(location).toContain("wa.me");
    // The reference is what makes the enquiry findable when she walks in on Tuesday.
    bookingReference = location.match(/Ref: (GOS-[A-Z0-9]{4})/)![1]!;
    expect(bookingReference).toBeTruthy();
  });

  /**
   * The gate, met the way a real rehearsal meets it.
   *
   * Signing up creates a genuine organization, not a demo one — so the moment the rehearsal tries
   * to store a real person's name and phone against it, the server-side legal gate refuses. That
   * is correct and must stay correct: until counsel has approved every artefact, GrowthOS will not
   * hold a real customer's personal data.
   *
   * What matters for a pilot is that the refusal is *visible*. A save that silently does nothing
   * would have the owner retyping a customer's details at a counter.
   */
  test("7. a real customer's details are refused until counsel has approved, and she is told", async ({
    page,
  }) => {
    await ownerLogin(page);
    await page.goto(`/app/b/${brandId}/leads`);
    await waitForHeading(page, /Customers/);
    await page.getByTestId("record-booking").click();
    await page.getByTestId("booking-reference").fill(bookingReference);
    await page.getByTestId("lookup-reference").click();
    await expect(page.getByText(/Matched/)).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("booking-name").fill(customer);
    await page.getByTestId("booking-amount").fill("3500");
    await page.getByTestId("save-booking-only").click();

    // Refused, and said so — not a dialog that quietly does nothing.
    await expect(
      page.getByText(/legal|counsel|approval|not permitted|real customer/i).first(),
    ).toBeVisible({ timeout: 30_000 });
  });

  /**
   * §34/§44. The attribution half of the rehearsal runs on the demo workspace, which is exactly
   * what a founder must do before counsel signs off: prove the loop without holding a real
   * person's data.
   */
  test("8. on the demo salon, a booking is taken and settled days later", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByTestId("demo-login").click();
    await page.waitForURL(/\/app\/b\//, { timeout: 120_000 });
    demoBrandId = page.url().match(/\/app\/b\/([^/?]+)/)![1]!;

    const content = await page.request.get(`/api/brands/${demoBrandId}/content?status=PUBLISHED`);
    const items = (await content.json()) as { data: { id: string }[] };
    const link = await page.request.post(
      `/api/brands/${demoBrandId}/content/${items.data[0]!.id}/tracking-link`,
      { data: { kind: "WHATSAPP", destinationUrl: "919876500099", label: `dry ${suffix}` } },
    );
    const { data: created } = (await link.json()) as { data: { code: string } };
    const redirect = await page.request.get(`/r/${created.code}`, { maxRedirects: 0 });
    const reference = decodeURIComponent(redirect.headers()["location"] ?? "").match(
      /Ref: (GOS-[A-Z0-9]{4})/,
    )![1]!;

    await page.goto(`/app/b/${demoBrandId}/leads`);
    await waitForHeading(page, /Customers/);
    await page.getByTestId("record-booking").click();
    await page.getByTestId("booking-reference").fill(reference);
    await page.getByTestId("lookup-reference").click();
    await expect(page.getByText(/Matched/)).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("booking-name").fill(customer);
    const offeringSelect = page.getByTestId("offering-select");
    if (!(await offeringSelect.count()))
      await page.getByTestId("offering-name").fill("Keratin treatment");
    await page.getByTestId("booking-amount").fill("3500");
    await page.getByTestId("save-booking-only").click();
    await expect(page.getByText(customer).first()).toBeVisible({ timeout: 60_000 });

    // Saturday: the money arrives, from the row itself.
    const row = page.locator("tr", { hasText: customer }).first();
    const markPaid = row.getByRole("button", { name: /mark paid/i });
    await expect(markPaid, "an outstanding booking must offer the one action it needs").toBeVisible(
      {
        timeout: 30_000,
      },
    );
    await markPaid.click();
    await page.getByTestId("paid-amount").fill("3500");
    await page.getByTestId("paid-method").selectOption("UPI");
    await page.getByTestId("confirm-paid").click();
    await expect(page.getByText(/payment recorded/i)).toBeVisible({ timeout: 60_000 });
  });

  test("9. the post shows what it earned, and says what was never measured", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByTestId("demo-login").click();
    await page.waitForURL(/\/app\/b\//, { timeout: 120_000 });
    await page.goto(`/app/b/${demoBrandId}/analytics`);
    await page.locator('a[href*="/results"]').first().click();
    await page.waitForURL(/\/results$/);
    await expect(page.getByTestId("content-results")).toBeVisible();
    await expect(page.getByText(/Revenue from this post/i)).toBeVisible();
    // Nothing was posted to a real platform, and the screen says so rather than inventing reach.
    await expect(page.getByTestId("results-unmeasured")).toBeVisible();
  });

  /**
   * §35. The operator's morning. Every question below is one Raja has to answer about a pilot
   * salon; if any of them needs a database client, that is a pilot-operation blocker.
   */
  test("10. the operator can answer his morning questions without a database", async ({ page }) => {
    await operatorLogin(page);

    await page.goto("/admin/pilot");
    await waitForHeading(page, "Pilot operations");
    // Which salons are ready, and what is stopping the rest?
    await expect(page.getByText("Can this salon go live?")).toBeVisible();
    await expect(page.getByText("Pilot cockpit")).toBeVisible();

    await page.goto("/admin");
    await waitForHeading(page, /Operations|Admin/);
    // Which renders failed, and can they be retried?
    await expect(page.getByRole("heading", { name: "Jobs" })).toBeVisible();
    await expect(page.getByText("Failed jobs")).toBeVisible();
    // Were credits charged, and to whom?
    await expect(page.getByRole("heading", { name: /Cost by brand/i })).toBeVisible();
    // Why is a provider unavailable?
    await expect(page.getByRole("heading", { name: "Provider health" })).toBeVisible();
    // What needs attention right now?
    await expect(page.getByRole("heading", { name: /Operational alerts/i })).toBeVisible();
  });
});
