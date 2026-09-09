import { test, expect } from "@playwright/test";
import { demoLogin, waitForHeading } from "./helpers";

/**
 * Vertical-architecture proof in the real app (BRD §16, §43).
 *
 * The same screens, APIs and attribution path must serve a restaurant and a D2C brand with
 * different vocabulary and a different destination — with no salon vocabulary anywhere.
 */
test.describe.serial("multi-vertical", () => {
  const suffix = Date.now().toString(36);
  let restaurantId: string;
  let d2cId: string;

  test("the demo workspace contains non-salon brands", async ({ page }) => {
    await demoLogin(page);
    const res = await page.request.get("/api/brands");
    const body = (await res.json()) as { data: { id: string; industry: string; name: string }[] };
    restaurantId = body.data.find((b) => b.industry === "restaurant")!.id;
    d2cId = body.data.find((b) => b.industry === "d2c")!.id;
    expect(restaurantId).toBeTruthy();
    expect(d2cId).toBeTruthy();
  });

  test("a restaurant gets its own setup screen and vocabulary, not the salon editor", async ({
    page,
  }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${restaurantId}/setup`);
    await waitForHeading(page, /Restaurant setup/);
    // Scoped to the page content: the sidebar brand switcher legitimately lists salon brands.
    const body = await page.locator("main").innerText();
    expect(body).not.toMatch(/salon|stylist|haircut/i);
    expect(body).toMatch(/Menu/);

    // The salon pack's route must not serve a restaurant — it redirects to the generic editor.
    await page.goto(`/app/b/${restaurantId}/salon`);
    await page.waitForURL(new RegExp(`/app/b/${restaurantId}/setup`));
  });

  test("menu items save through the generic offerings editor", async ({ page }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${restaurantId}/setup`);
    await waitForHeading(page, /Restaurant setup/);
    await page.getByTestId("add-offering").click();
    const index = (await page.locator('[data-testid^="offering-name-"]').count()) - 1;
    await page.getByTestId(`offering-name-${index}`).fill(`Dum biryani ${suffix}`);
    await page.getByTestId(`offering-price-${index}`).fill("349");
    await page.getByTestId("save-offerings").click();
    await expect(page.getByText("Menu saved")).toBeVisible({ timeout: 30_000 });

    const res = await page.request.get(`/api/brands/${restaurantId}/offerings`);
    const body = (await res.json()) as { data: { offerings: { name: string }[] } };
    expect(body.data.offerings.some((o) => o.name === `Dum biryani ${suffix}`)).toBe(true);
  });

  test("an order is recorded and attributed through the same conversion path", async ({ page }) => {
    await demoLogin(page);
    const content = await page.request.get(`/api/brands/${restaurantId}/content?status=PUBLISHED`);
    const items = (await content.json()) as { data: { id: string }[] };
    expect(items.data.length, "restaurant brand must have published content").toBeGreaterThan(0);
    const created = await page.request.post(
      `/api/brands/${restaurantId}/content/${items.data[0]!.id}/tracking-link`,
      { data: { kind: "WHATSAPP", destinationUrl: "919876500011", label: "E2E order" } },
    );
    const link = (await created.json()) as { data: { code: string } };
    const redirect = await page.request.get(`/r/${link.data.code}`, { maxRedirects: 0 });
    const location = decodeURIComponent(redirect.headers()["location"] ?? "");
    // The prefill verb is the vertical's, not the salon's.
    expect(location).not.toMatch(/\bbook\b/i);
    const reference = location.match(/Ref: (GOS-[A-Z0-9]{4})/)![1]!;

    await page.goto(`/app/b/${restaurantId}/leads`);
    await expect(page.getByTestId("record-booking")).toHaveText(/Mark ordered/);
    await page.getByTestId("record-booking").click();
    await page.getByTestId("booking-reference").fill(reference);
    await page.getByTestId("lookup-reference").click();
    await expect(page.getByText(/Matched/)).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("booking-name").fill(`Kiran ${suffix}`);
    await page.getByTestId("booking-amount").fill("850");
    await page.getByTestId("continue-to-payment").click();
    await page.getByTestId("payment-method-UPI").click();
    await page.getByTestId("save-payment").click();
    // Wait for the write to land, not merely for the name to appear — it is also rendered
    // inside the dialog while saving.
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 60_000 });

    type LeadRow = {
      name: string;
      lastTouchContentId: string | null;
      conversions: { type: string }[];
      revenueEvents: { amount: string | number }[];
    };
    let lead: LeadRow | undefined;
    await expect
      .poll(
        async () => {
          const res = await page.request.get(`/api/brands/${restaurantId}/leads`);
          const body = (await res.json()) as { data: LeadRow[] };
          lead = body.data.find((l) => l.name === `Kiran ${suffix}`);
          return Boolean(lead);
        },
        { timeout: 30_000 },
      )
      .toBe(true);
    expect(lead!.lastTouchContentId, "the order must attribute to the post").toBeTruthy();
    expect(lead!.conversions[0]!.type, "vertical-appropriate conversion type").toBe("ORDER");
    expect(Number(lead!.revenueEvents[0]!.amount)).toBe(850);
  });

  test("a D2C brand never gets a WhatsApp-only destination or salon wording", async ({ page }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${d2cId}/setup`);
    await waitForHeading(page, /setup/i);
    const setupText = await page.locator("main").innerText();
    expect(setupText).toMatch(/Products/);
    expect(setupText).not.toMatch(/salon|booking/i);

    const content = await page.request.get(`/api/brands/${d2cId}/content?status=PUBLISHED`);
    const items = (await content.json()) as { data: { id: string }[] };
    expect(items.data.length).toBeGreaterThan(0);
    const created = await page.request.post(
      `/api/brands/${d2cId}/content/${items.data[0]!.id}/tracking-link`,
      {
        data: {
          kind: "WEBSITE",
          destinationUrl: "https://shop.example.in/collections/new",
          label: "E2E store",
        },
      },
    );
    const link = (await created.json()) as { data: { code: string } };
    const redirect = await page.request.get(`/r/${link.data.code}`, { maxRedirects: 0 });
    expect(redirect.status()).toBe(302);
    const location = redirect.headers()["location"]!;
    expect(location).toContain("shop.example.in");
    expect(location, "a D2C click must not be routed through WhatsApp").not.toContain("wa.me");
  });

  test("navigation and leads copy follow the vertical, not the pilot", async ({ page }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${d2cId}/leads`);
    await waitForHeading(page, "Customers");
    await expect(page.getByTestId("record-booking")).toHaveText(/Mark purchased/);
    // The vertical's own setup entry, never the pilot's. It lives in Settings now rather than
    // the daily sidebar, and it is still named by the vertical rather than by the salon.
    await page.goto(`/app/b/${d2cId}/settings`);
    await waitForHeading(page, "Settings");
    const settings = await page.locator("body").innerText();
    expect(settings).toMatch(/D2C setup/i);
    expect(settings).not.toMatch(/salon setup/i);
  });
});
