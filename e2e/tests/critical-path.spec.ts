import { test, expect } from "@playwright/test";
import { demoLogin, waitForHeading } from "./helpers";

/**
 * Critical path on a fresh brand: onboarding → Brand Brain → trends → approve opportunity →
 * preview → final render → schedule → publish (mock) → lead → conversion → revenue → dashboard.
 */
test.describe.serial("critical path", () => {
  let brandId: string;
  let trackingCode: string | undefined;
  const suffix = Date.now().toString(36);

  test("demo login lands on Today", async ({ page }) => {
    const id = await demoLogin(page);
    // Home leads with what to post, and the outcome numbers are one line underneath it.
    await waitForHeading(page, /good (morning|afternoon|evening)/i);
    await expect(page.getByTestId("today-summary")).toBeVisible();
    expect(id).toBeTruthy();
  });

  test("create a new brand and build its Brand Brain", async ({ page }) => {
    await demoLogin(page);
    await page.goto("/app/brands/new");

    // Adding a business starts a fresh draft, which opens on the product-mode question.
    await page.getByTestId("mode-BUSINESS").click();
    await page.getByTestId("onboarding-next").click();
    await expect(page.getByTestId("vertical-SALON")).toBeVisible({ timeout: 60_000 });

    // The setup flow asks what the vertical says to ask; a salon is asked for the booking number
    // and locality that make attribution possible at all.
    await page.getByTestId("vertical-SALON").click();
    await page.getByTestId("onboarding-next").click();
    await page.getByTestId("onboarding-name").fill(`E2E Salon ${suffix}`);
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
    await page.getByTestId("onboarding-next").click(); // assets → finish

    await expect(page.getByTestId("readiness-summary")).toBeVisible({ timeout: 170_000 });
    await page.getByTestId("onboarding-go").click();
    await page.waitForURL(/\/app\/b\//, { timeout: 120_000 });
    brandId = page.url().match(/\/app\/b\/([^/?]+)/)![1]!;

    await page.goto(`/app/b/${brandId}/brain`);
    await waitForHeading(page, "Your business");
  });

  test("trend feed shows scored trends with brand fit", async ({ page }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${brandId}/trends`);
    await waitForHeading(page, /What's worth posting/);
    const cards = page.locator('a[href*="/trends/"]');
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThan(5);
    await expect(page.getByText(/Brand fit \d+/).first()).toBeVisible();
    const href = await cards.first().getAttribute("href");
    await page.goto(href!);
    await expect(page.getByText("Score breakdown")).toBeVisible({ timeout: 60_000 });
  });

  test("swipe: reject with reason, then approve → preview generated", async ({ page }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${brandId}/opportunities`);
    await waitForHeading(page, "Ideas for you");
    const card = page.getByTestId("blitz-card");
    if (!(await card.isVisible().catch(() => false))) {
      await page.getByTestId("generate-opportunities").click();
      await expect(card).toBeVisible({ timeout: 120_000 });
    }
    await page.getByTestId("blitz-reject").click();
    await page.getByTestId("reason-TOO_GENERIC").click();
    await page.getByTestId("confirm-reject").click();
    await expect(page.getByText("Rejected").first()).toBeVisible();
    await expect(card).toBeVisible();
    await page.getByTestId("blitz-approve").click();
    await expect(page.getByText("Preview ready")).toBeVisible({ timeout: 120_000 });
    await page.goto(`/app/b/${brandId}/studio`);
    await waitForHeading(page, "Your content");
    await expect(page.locator('a[href*="/studio/"]').first()).toBeVisible();
  });

  test("studio: edit, localize, render final, schedule and publish via mock", async ({ page }) => {
    // This one test drives two real media pipelines end to end: a localization pass and an
    // ffmpeg render of a 1080x1920 reel, each of which is allowed 120-170s on its own. Those
    // budgets cannot be honoured inside the 180s default, and a render that needs a retry costs
    // twice over, so the test gets a budget that actually covers the work it asks for.
    test.setTimeout(600_000);
    await demoLogin(page);
    await page.goto(`/app/b/${brandId}/studio`);
    await page.locator('a[href*="/studio/"]').first().click();
    await page.waitForURL(/\/studio\/[^/]+$/);
    await page.getByTestId("hook-input").fill(`E2E hook ${suffix}`);
    await page.getByTestId("save-version").click();
    await expect(page.getByText("Saved as a new version")).toBeVisible();
    await page.getByRole("button", { name: "Localize" }).click();
    await page.getByTestId("localize-confirm").click();
    await expect(page.getByText(/Localized to/)).toBeVisible({ timeout: 120_000 });
    await page.getByRole("tab", { name: /Versions/ }).click();
    await expect(page.getByText("v3", { exact: true })).toBeVisible();
    // Rendering now confirms the real cost first (§18), so the owner sees what she is spending.
    await page.getByTestId("render-final").click();
    await expect(page.getByTestId("render-estimate")).toBeVisible({ timeout: 60_000 });
    await page.getByTestId("confirm-render").click();
    await expect(page.getByText("Final creative rendered")).toBeVisible({ timeout: 170_000 });
    // The finished state is now stated in her words: "Ready to post", beside the 9:16 player.
    await expect(page.getByText(/Ready to post/)).toBeVisible();
    // tracking link for attribution
    await page.getByRole("tab", { name: "Publishing" }).click();
    await page.getByRole("button", { name: "Add tracking link" }).click();
    await page.getByPlaceholder("919876543210").fill("919876543210");
    await page.getByRole("button", { name: "Create link" }).click();
    await expect(page.getByText("Tracking link created")).toBeVisible();
    const codeText = await page.locator("code").first().textContent();
    trackingCode = codeText?.split("/r/")[1]?.trim();
    expect(trackingCode).toBeTruthy();
    // connect account then publish now
    await page.goto(`/app/b/${brandId}/integrations`);
    await page.getByTestId("connect-account").click();
    await page.getByPlaceholder("@yourbrand").fill(`e2e${suffix}`);
    await page.getByTestId("confirm-connect-account").click();
    await expect(page.getByText(/Demo account added/i)).toBeVisible();
    await page.goto(`/app/b/${brandId}/studio`);
    await page.locator('a[href*="/studio/"]').first().click();
    await page.getByTestId("schedule-open").click();
    await page.getByTestId("publish-now-confirm").click();
    await expect(page.getByText("Published", { exact: true }).first()).toBeVisible({
      timeout: 120_000,
    });
    await page.reload();
    await expect(page.getByText(/Published \d/)).toBeVisible();
    await page.getByRole("tab", { name: "Publishing" }).click();
    // §18. A demo publisher put nothing on Instagram, so there is no post to view and the card
    // says so rather than offering a link that 404s.
    await expect(page.getByTestId("mock-publication-notice")).toBeVisible();
    await expect(page.getByText("View post")).toHaveCount(0);
  });

  test("tracking redirect records a click", async ({ request }) => {
    const res = await request.get(`/r/${trackingCode}`, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    expect(res.headers()["location"]).toContain("wa.me");
  });

  test("lead → conversion → revenue attribute to the post and update analytics", async ({
    page,
  }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${brandId}/leads`);
    await page.getByTestId("add-lead").click();
    await page.getByTestId("lead-name").fill("Priya E2E");
    await page.getByTestId("lead-tracking-code").fill(trackingCode!);
    await page.getByTestId("lead-submit").click();
    await expect(page.getByText("Lead added")).toBeVisible();
    await expect(page.getByText("Priya E2E")).toBeVisible();
    await expect(
      page
        .getByRole("row", { name: /Priya E2E/ })
        .locator('a[href*="/studio/"]')
        .first(),
    ).toBeVisible();
    await page.goto(`/app/b/${brandId}/revenue`);
    await page.getByTestId("add-revenue").click();
    await page.getByTestId("revenue-amount").fill("2499");
    await page.getByTestId("revenue-submit").click();
    await expect(page.getByText("Revenue recorded and attributed")).toBeVisible();
    await expect(page.getByText("₹2,499").first()).toBeVisible();
    await page.goto(`/app/b/${brandId}/analytics`);
    await waitForHeading(page, "Results");
    // Money leads. The efficiency ratios are still there, behind "See details" — which is where
    // a ratio belongs on a screen an owner opens to find out what her content earned.
    await expect(page.getByTestId("results-headline")).toContainText(/earned from content/i);
    // The headline rounds for legibility; the exact rupee figure and the efficiency ratios are
    // both under "See details", which is where precision belongs.
    await page.getByTestId("results-details").locator("summary").click();
    await expect(page.getByText("Leads per post")).toBeVisible();
    await expect(page.locator("text=₹2,499").first()).toBeVisible();
    // Today carries the same number as one quiet line rather than a tile.
    await page.goto(`/app/b/${brandId}`);
    await expect(page.getByTestId("today-summary")).toContainText(/earned/i);
  });

  test("the top post answers what it earned, not what it says", async ({ page }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${brandId}/analytics`);
    // §23. Naming a top performer used to open a script editor. It opens the money now.
    await page.locator('a[href*="/results"]').first().click();
    await page.waitForURL(/\/results$/);
    await expect(page.getByTestId("content-results")).toBeVisible();
    await expect(page.getByText(/Revenue from this post/i)).toBeVisible();
    await expect(page.getByText(/What it cost to make/i)).toBeVisible();
    await expect(page.getByText("₹2,499").first()).toBeVisible();
    // §18. Nothing was posted to a real platform, so the reach panel says so instead of
    // printing numbers nobody measured.
    await expect(page.getByTestId("results-unmeasured")).toBeVisible();
  });

  test("billing: mock checkout grants credits; team & admin pages load", async ({ page }) => {
    await demoLogin(page);
    await page.goto("/app/billing");
    await waitForHeading(page, "Billing & credits");
    await page.getByTestId("pack-PACK_100").click();
    await page.waitForURL(/mock-checkout/);
    await page.getByTestId("mock-pay").click();
    await expect(page.getByText("Payment simulated")).toBeVisible();
    await page.goto("/app/team");
    await waitForHeading(page, "Team & roles");
    // A customer must not reach the operator console at all. Operator access itself is covered
    // in pilot-activation.spec.ts, which signs in as the operator from a clean session.
    await page.goto("/admin");
    await expect(page).not.toHaveURL(/\/admin/);
  });
});
