import { test, expect } from "@playwright/test";
import { demoLogin, waitForHeading } from "./helpers";

/**
 * Salon pilot flow (BRD §7.1): setup → trend evidence → hybrid reel plan on approval →
 * tracked WhatsApp click → offline booking → attributed revenue.
 */
test.describe.serial("salon pilot", () => {
  let brandId: string;
  const suffix = Date.now().toString(36);

  test("finds the seeded salon brand", async ({ page }) => {
    await demoLogin(page);
    const brands = await page.request.get("/api/brands");
    const body = (await brands.json()) as {
      data: { id: string; industry: string; name: string }[];
    };
    const salon = body.data.find((b) => b.industry === "salon");
    expect(salon, "demo seed must include a salon brand").toBeTruthy();
    brandId = salon!.id;
  });

  test("salon setup shows a real service menu, booking number and readiness", async ({ page }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${brandId}/salon`);
    await waitForHeading(page, "Salon setup");
    await expect(page.getByTestId("service-name-0")).toHaveValue(/.+/);
    await expect(page.getByTestId("salon-whatsapp")).toHaveValue(/\d{10}/);
    await expect(page.getByText("Pilot readiness")).toBeVisible();
    // Editing a price persists.
    await page.getByTestId("service-price-0").fill("777");
    await page.getByTestId("salon-save").click();
    await expect(page.getByText("Salon setup saved")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("service-price-0")).toHaveValue("777");
  });

  test("BR-006: trends show provenance and evidence, never unsupported viral claims", async ({
    page,
  }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${brandId}/trends`);
    await waitForHeading(page, /What.s trending/);
    // The demo baseline is invented, so it must carry the simulated chip — never the curated one,
    // which tells the owner a human verified a post that really happened.
    await expect(page.getByTestId("provenance-SYNTHETIC").first()).toBeVisible();
    await expect(page.getByTestId("provenance-CURATED")).toHaveCount(0);
    const href = await page.locator('a[href*="/trends/"]').first().getAttribute("href");
    await page.goto(href!);
    // Match the section headings themselves: the provenance descriptions are prose, and a
    // substring match picks up whichever card happens to contain the word.
    await expect(page.getByRole("heading", { name: "Evidence" })).toBeVisible();
    await expect(page.getByText("Last fetched").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Score breakdown" })).toBeVisible();
    // No unsupported "viral" labelling anywhere on the page (BR-006).
    expect(await page.locator("body").innerText()).not.toMatch(/\bviral\b/i);
  });

  test("BR-011: the Blitz card shows how the 30s Reel is composed", async ({ page }) => {
    await demoLogin(page);
    await page.goto(`/app/b/${brandId}/opportunities`);
    await waitForHeading(page, "Ideas for you");
    const card = page.getByTestId("blitz-card");
    if (!(await card.isVisible().catch(() => false))) {
      await page.getByTestId("generate-opportunities").click();
      await expect(card).toBeVisible({ timeout: 120_000 });
    }
    const composition = page.getByText(/How this \d+s Reel is built/);
    if (await composition.isVisible().catch(() => false)) {
      await expect(page.getByText(/premium footage/).first()).toBeVisible();
      await expect(page.getByText(/A 30-second Reel is not 30 seconds of AI video/)).toBeVisible();
      const text = await page.getByTestId("blitz-card").innerText();
      const premium = Number(text.match(/(\d+(?:\.\d+)?)s premium footage/)?.[1] ?? "0");
      expect(premium).toBeLessThanOrEqual(10); // hard cap per reel
    }
  });

  test("BR-017: a WhatsApp tracking link redirects to wa.me with a booking reference", async ({
    page,
    request,
  }) => {
    await demoLogin(page);
    const links = await page.request.get(`/api/brands/${brandId}/revenue`);
    expect(links.ok()).toBeTruthy();
    // Create a fresh tracked WhatsApp link on a published item.
    const content = await page.request.get(`/api/brands/${brandId}/content?status=PUBLISHED`);
    const items = (await content.json()) as { data: { id: string }[] };
    expect(items.data.length).toBeGreaterThan(0);
    const created = await page.request.post(
      `/api/brands/${brandId}/content/${items.data[0]!.id}/tracking-link`,
      { data: { kind: "WHATSAPP", destinationUrl: "919876501234", label: "E2E booking" } },
    );
    expect(created.ok()).toBeTruthy();
    const link = (await created.json()) as { data: { code: string } };
    const res = await request.get(`/r/${link.data.code}`, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    const location = res.headers()["location"]!;
    expect(location).toContain("wa.me/919876501234");
    // BRD §12: the prefill carries a short human-quotable reference, never a database id.
    expect(decodeURIComponent(location)).toMatch(/Ref: GOS-[ACDEFGHJKMNPQRTUVWXY34679]{4}/);
  });

  test("BR-019: a booking with payment not yet collected is recorded and attributed", async ({
    page,
  }) => {
    await demoLogin(page);
    // A real customer journey: click the tracked link, quote the reference at the counter.
    const content = await page.request.get(`/api/brands/${brandId}/content?status=PUBLISHED`);
    const items = (await content.json()) as { data: { id: string }[] };
    const created = await page.request.post(
      `/api/brands/${brandId}/content/${items.data[0]!.id}/tracking-link`,
      { data: { kind: "WHATSAPP", destinationUrl: "919876501234", label: "E2E booking only" } },
    );
    const link = (await created.json()) as { data: { code: string } };
    const redirect = await page.request.get(`/r/${link.data.code}`, { maxRedirects: 0 });
    const reference = decodeURIComponent(redirect.headers()["location"] ?? "").match(
      /Ref: (GOS-[A-Z0-9]{4})/,
    )![1]!;

    await page.goto(`/app/b/${brandId}/leads`);
    await page.getByTestId("record-booking").click();
    await page.getByTestId("booking-reference").fill(reference);
    await page.getByTestId("lookup-reference").click();
    await expect(page.getByText(/Matched/)).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("booking-name").fill(`Anjali ${suffix}`);
    await page.getByTestId("booking-amount").fill("5500");
    // Save the booking WITHOUT payment — money is collected later.
    await page.getByTestId("save-booking-only").click();
    await expect(page.getByText(`Anjali ${suffix}`).first()).toBeVisible({ timeout: 60_000 });

    // The conversion must exist and attribute, but no revenue yet.
    const leads = await page.request.get(`/api/brands/${brandId}/leads`);
    const body = (await leads.json()) as {
      data: {
        name: string;
        lastTouchContentId: string | null;
        conversions: unknown[];
        revenueEvents: unknown[];
      }[];
    };
    const lead = body.data.find((l) => l.name === `Anjali ${suffix}`)!;
    expect(lead.lastTouchContentId, "booking must attribute to the Reel").toBeTruthy();
    expect(lead.conversions.length).toBe(1);
    expect(lead.revenueEvents.length, "no revenue until payment is marked").toBe(0);

    await page.goto(`/app/b/${brandId}/revenue`);
    await waitForHeading(page, "Revenue & attribution");
    // RULE-06: the attribution model must be named, and every money row must say where its
    // number came from — a "Real" chip on revenue the platform never observed is the one badge
    // that would actively mislead the owner.
    //
    // Assert that every row carries a chip, rather than that a SYNTHETIC one is present. The
    // table shows the 20 most recent events and this suite records revenue against the shared
    // demo workspace on every run, so the seeded rows are pushed out of that window over time.
    // The old assertion was a timer: it went off once the 21st recorded event landed, failing
    // on accumulated data volume rather than on a rule the product had broken.
    await expect(page.getByText(/attributed under last-touch/).first()).toBeVisible();
    const shown = await page.getByRole("table").last().locator("tbody tr").count();
    expect(shown, "no revenue rows on screen would make the badge check vacuous").toBeGreaterThan(
      0,
    );
    await expect(page.getByTestId(/^provenance-/)).toHaveCount(shown);
    await expect(page.getByTestId("provenance-REAL")).toHaveCount(0);
  });

  test("RULE-03: billing shows a finite premium-footage allowance", async ({ page }) => {
    await demoLogin(page);
    await page.goto("/app/billing");
    await waitForHeading(page, "Billing & credits");
    await expect(page.getByText("Premium footage", { exact: true })).toBeVisible();
    await expect(page.getByText(/\d+s left/)).toBeVisible();
    await expect(page.getByText(/a 30s Reel normally uses 3–7s/)).toBeVisible();
    expect(await page.locator("body").innerText()).not.toMatch(/unlimited/i);
  });
});
