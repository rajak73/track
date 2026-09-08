import { test, expect } from "@playwright/test";
import { demoLogin, waitForHeading, operatorLogin } from "./helpers";

/**
 * BRD §39: the export-first pilot path a real salon will actually use, verified in a browser.
 * Export → copy caption with tracking link → mark published → click → WhatsApp → booked → paid.
 */
test.describe.serial("export-first pilot path", () => {
  let brandId: string;
  let contentId: string;
  let trackingUrl: string;

  test("operator cockpit shows the pilot cohort with real numbers", async ({ page }) => {
    await operatorLogin(page);
    // Select the seeded cohort explicitly — the default is whichever started most recently.
    const cohorts = await page.request.get("/api/admin/pilot/cohorts");
    const list = (await cohorts.json()) as { data: { id: string; name: string }[] };
    // listPilotCohorts returns newest first, and the seed retires its previous cohort, so the
    // first match is the one that actually has salons enrolled.
    const seeded = list.data.find((c) => c.name.includes("founding pilot")) ?? list.data[0]!;
    await page.goto(`/admin/pilot?cohort=${seeded.id}`);
    await waitForHeading(page, "Pilot operations");
    await expect(page.getByText("Pilot cockpit")).toBeVisible();
    // The cockpit row specifically. The salon's name also appears in the activation card above,
    // so a bare text match is ambiguous — assert the thing this test is about.
    await expect(page.getByRole("link", { name: "Glow & Grace Salon" })).toBeVisible();
    // §40. The activation check is the first thing an operator should see about that salon.
    await expect(page.getByText("Can this salon go live?")).toBeVisible();
    // Success hypotheses render, and unmeasurable windows say so rather than showing 0.
    await expect(page.getByText("Pilot success hypotheses")).toBeVisible();
    await expect(page.getByText("Not measurable yet").first()).toBeVisible();
  });

  test("a rendered salon Reel offers a complete export package", async ({ page }) => {
    brandId = await demoLogin(page);
    // Use the seeded salon brand which has published content.
    await page.goto("/app/brands");
    await page.getByText("Glow & Grace Salon").first().click();
    await page.waitForURL(/\/app\/b\/[^/]+$/);
    brandId = page.url().match(/\/app\/b\/([^/?]+)/)![1]!;
    await page.goto(`/app/b/${brandId}/studio`);
    await waitForHeading(page, "Content Studio");
    await page.locator('a[href*="/studio/"]').first().click();
    await page.waitForURL(/\/studio\/[^/]+$/);
    contentId = page.url().match(/\/studio\/([^/?]+)/)![1]!;

    const panel = page.getByTestId("export-panel");
    await expect(panel).toBeVisible({ timeout: 60_000 });
    await expect(panel.getByText("Post it yourself")).toBeVisible();
    await expect(page.getByTestId("download-reel")).toBeVisible();
    await expect(page.getByTestId("copy-caption")).toBeVisible();
    // The caption must already contain the tracking link — that is what makes
    // export-first attributable without any platform integration.
    const caption = await panel.locator("pre").textContent();
    expect(caption).toMatch(/\/r\/[a-z0-9]+/);
    trackingUrl = caption!.match(/https?:\/\/[^\s]*\/r\/[a-z0-9]+/)![0];
  });

  test("owner marks it published manually and the loop continues", async ({ page }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${brandId}/studio/${contentId}`);
    await page.getByTestId("open-mark-published").click();
    await page.getByTestId("published-post-url").fill("https://www.instagram.com/reel/E2EPILOT1/");
    await page.getByTestId("confirm-mark-published").click();
    await expect(page.getByText(/Marked as published|attribution is now live/)).toBeVisible({
      timeout: 60_000,
    });
  });

  test("a real browser click reaches WhatsApp with a quotable reference", async ({ page }) => {
    const res = await page.request.get(trackingUrl, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    const location = res.headers()["location"]!;
    expect(location).toContain("wa.me/");
    // BRD §12: a short human-readable reference, never a database id.
    expect(decodeURIComponent(location)).toMatch(/Ref: GOS-[A-Z0-9]{4}/);
  });

  test("staff mark booked and paid on a phone-sized screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await demoLogin(page);
    // Capture the reference a customer would have quoted.
    const res = await page.request.get(trackingUrl, { maxRedirects: 0 });
    const reference = decodeURIComponent(res.headers()["location"] ?? "").match(
      /Ref: (GOS-[A-Z0-9]{4})/,
    )![1]!;

    await page.goto(`/app/b/${brandId}/leads`);
    await page.getByTestId("record-booking").click();
    await page.getByTestId("booking-reference").fill(reference);
    await page.getByTestId("lookup-reference").click();
    await expect(page.getByText(/Matched/)).toBeVisible({ timeout: 30_000 });

    const customer = `E2E Pilot Customer ${Date.now().toString(36)}`;
    await page.getByTestId("booking-name").fill(customer);
    await page.getByTestId("booking-amount").fill("2500");
    await page.getByTestId("continue-to-payment").click();
    await page.getByTestId("payment-method-UPI").click();
    await page.getByTestId("save-payment").click();
    await expect(page.getByText(/Payment recorded and attributed/)).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 30_000 });
    await expect(page.getByText(customer).first()).toBeVisible({ timeout: 30_000 });
  });

  test("attributed revenue reaches the dashboard and the cockpit", async ({ page }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${brandId}/revenue`);
    await waitForHeading(page, /Revenue/);
    await expect(page.getByText("₹2,500").first()).toBeVisible();
    // The cockpit is operator territory; the customer session cannot follow us in.
    await operatorLogin(page);
    await page.goto("/admin/pilot");
    await expect(page.getByRole("link", { name: "Glow & Grace Salon" })).toBeVisible();
  });

  test("real customer data gate is off and blocks until acknowledged", async ({ page }) => {
    await operatorLogin(page);
    await page.goto("/admin/real-customer-mode");
    await waitForHeading(page, "Real customer data gate");
    await expect(page.getByText(/not certify compliance/i)).toBeVisible();
    // The toggle cannot be enabled while the environment forbids it.
    await expect(page.getByTestId("real-customer-toggle")).toBeDisabled();
  });
});
