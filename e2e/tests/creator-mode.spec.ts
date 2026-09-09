import { test, expect, type Page } from "@playwright/test";
import { demoLogin, waitForHeading } from "./helpers";

/**
 * Creator Mode, end to end (§44).
 *
 * One narrative, in order, with no source-code intervention: a creator signs up, says what kind
 * of creator they are, gets ideas that fit, approves one, sees the storyboard, renders it,
 * exports it, marks it published, enters the numbers from their own app, and finds those numbers
 * labelled as theirs rather than as something a platform reported.
 *
 * Run at phone width. A creator does this on the device they film on.
 */

async function login(page: Page, email: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole("button", { name: /^log in$/i }).click();
  await page.waitForURL(/\/(app|onboarding)/, { timeout: 120_000 });
}

test.describe.serial("a creator sets up and grows", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const suffix = Date.now().toString(36);
  const email = `creator-${suffix}@growthos.in`;
  const password = "creator-password";
  const name = `Ananya ${suffix}`;
  let brandId = "";

  test("signup offers a choice, in one sentence each", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel(/name/i).fill(name);
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /sign up|create account/i }).click();
    await page.waitForURL(/\/onboarding/, { timeout: 120_000 });

    // §10: the first question, both answers visible, each explained in one line.
    await expect(page.getByTestId("mode-BUSINESS")).toBeVisible();
    await expect(page.getByTestId("mode-CREATOR")).toBeVisible();
    await expect(page.getByTestId("mode-BUSINESS")).toContainText(
      /enquiries, bookings and revenue/i,
    );
    await expect(page.getByTestId("mode-CREATOR")).toContainText(/grow your audience/i);
  });

  test("is asked what a creator is asked, and never what a salon is asked", async ({ page }) => {
    await login(page, email, password);
    await page.getByTestId("mode-CREATOR").click();
    await page.getByTestId("onboarding-next").click();

    // Niche, not "what kind of business is this".
    await waitForHeading(page, /what do you make content about/i);
    await page.getByTestId("niche-TECHNOLOGY").click();
    await page.getByTestId("creator-subniche").fill("React for first-job engineers");
    await page.getByTestId("onboarding-next").click();

    await waitForHeading(page, /about you/i);
    await page.getByTestId("onboarding-name").fill(name);
    await page.getByTestId("onboarding-handle").fill(`ananya${suffix}`);
    await page.getByTestId("onboarding-next").click();

    await waitForHeading(page, /where do you post/i);
    await page.getByTestId("platform-INSTAGRAM").click();
    await page.getByTestId("frequency-TWICE_A_WEEK").click();
    await page.getByTestId("onboarding-next").click();

    await waitForHeading(page, /who are you making it for/i);
    await page.getByLabel(/who watches you/i).fill("Engineering students in their first job");
    await page.getByTestId("onboarding-next").click();

    await waitForHeading(page, /what are you trying to grow/i);
    await page.getByTestId("goal-GROW_FOLLOWERS").click();
    await page.getByTestId("onboarding-next").click();

    // Pillars, pre-filled from the niche but editable — and never called services.
    await waitForHeading(page, /what do you post about/i);
    await expect(page.getByTestId("pillar-list")).toBeVisible();
    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(/\bservice\b/i);
    expect(body).not.toMatch(/\bprice\b/i);
    await page.getByTestId("onboarding-next").click();
  });

  test("finishes setup and lands on a creator home, not a business dashboard", async ({ page }) => {
    await login(page, email, password);
    // style → assets → finish
    await waitForHeading(page, /how should your content sound/i);
    await page.getByTestId("onboarding-next").click();
    await waitForHeading(page, /your photos and videos/i);
    await page.getByTestId("onboarding-next").click();

    await expect(page.getByTestId("readiness-summary")).toBeVisible({ timeout: 120_000 });
    await page.getByTestId("onboarding-go").click();
    await page.waitForURL(/\/app\/b\//, { timeout: 120_000 });
    brandId = page.url().match(/\/app\/b\/([^/?]+)/)![1]!;

    // §11/§3: Today greets her and gives her one thing to do. A creator who finished setup
    // seconds ago may have no ideas generated yet, so either honest state is acceptable — what
    // is not acceptable is a business dashboard.
    await expect(page.getByTestId("today")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("h1")).toContainText(/good (morning|afternoon|evening)/i);
    const idea = page.getByTestId("today-idea");
    const nothing = page.getByTestId("today-no-idea");
    expect((await idea.count()) + (await nothing.count())).toBe(1);
  });

  test("navigation shows a creator's modules and none of the business ones", async ({ page }) => {
    // Desktop width on purpose: this is about which modules exist, and at phone width the whole
    // sidebar lives behind a drawer that would only be testing the drawer.
    await page.setViewportSize({ width: 1280, height: 900 });
    await login(page, email, password);
    await page.goto(`/app/b/${brandId}`);
    // Today greets the person, so the workspace name is no longer the page heading.
    await waitForHeading(page, /good (morning|afternoon|evening)/i);
    const nav = page.getByRole("navigation").first();
    // Four destinations after the simplicity pass. Everything else, including the creator
    // profile, is one click away in Settings rather than in the daily list.
    await expect(nav.getByRole("link", { name: "Today" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Ideas" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Content" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Results" })).toBeVisible();
    // §36/§47: a creator has no customers, no revenue and nothing to price.
    await expect(nav.getByRole("link", { name: "Customers" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Revenue" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: /salon setup|business profile/i })).toHaveCount(0);
    // And the profile is still reachable, from Settings.
    await page.goto(`/app/b/${brandId}/settings`);
    await expect(page.getByTestId("settings-Creator profile")).toBeVisible();
  });

  test("the profile page is editable and reports honest readiness", async ({ page }) => {
    await login(page, email, password);
    await page.goto(`/app/b/${brandId}/creator`);
    await waitForHeading(page, /creator profile/i);
    await expect(page.getByTestId("creator-readiness")).toBeVisible();
    await expect(page.getByTestId("creator-niche")).toHaveValue("TECHNOLOGY");
    await page.getByTestId("creator-style").fill("Screen recording with voiceover, no face");
    await page.getByTestId("creator-save").click();
    await expect(page.getByText(/profile saved/i)).toBeVisible({ timeout: 30_000 });
  });
});

/**
 * The rest of the loop runs against the seeded creator workspace, which already has ideas,
 * rendered content and published posts — the parts that need a language model and a renderer,
 * and would make the signup narrative above take ten minutes.
 */
test.describe.serial("the creator loop on a seeded workspace", () => {
  let brandId = "";

  async function creatorWorkspace(page: Page): Promise<string> {
    await demoLogin(page);
    const res = await page.request.get("/api/me");
    const me = (await res.json()) as { data: { brands: { id: string; name: string }[] } };
    const creator = me.data.brands.find((b) => b.name === "Ananya Codes");
    expect(creator, "the creator demo workspace must exist").toBeTruthy();
    return creator!.id;
  }

  test("ideas carry a pillar, a destination and a reason a creator can act on", async ({
    page,
  }) => {
    brandId = await creatorWorkspace(page);
    await page.goto(`/app/b/${brandId}/opportunities`);
    await waitForHeading(page, /ideas for you/i);
    await expect(page.getByTestId("idea-pillar").first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("idea-destination").first()).toBeVisible();

    // §13: the reason must read as a sentence, not as a ranking dump.
    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(/commercialFit|nicheRelevance|scoreBreakdown/i);
  });

  test("the storyboard names segments for a creator, not for a salon", async ({ page }) => {
    brandId = await creatorWorkspace(page);
    const res = await page.request.get(`/api/brands/${brandId}/content?status=PUBLISHED`);
    const items = (await res.json()) as { data: { id: string }[] };
    await page.goto(`/app/b/${brandId}/studio/${items.data[0]!.id}`);
    await page.getByTestId("storyboard-details").locator("summary").click();
    await expect(page.getByTestId("storyboard-HOOK")).toBeVisible({ timeout: 60_000 });
    // §15/§47: one storyboard engine, and "Ask them to book" is business language.
    const board = await page.getByTestId("storyboard-CTA").innerText();
    expect(board).toMatch(/follow/i);
    expect(board).not.toMatch(/book/i);
  });

  test("performance is about audience, and never about rupees", async ({ page }) => {
    brandId = await creatorWorkspace(page);
    await page.goto(`/app/b/${brandId}/analytics`);
    await waitForHeading(page, /results/i);
    await expect(page.getByText(/followers gained/i).first()).toBeVisible();

    // §24: a creator's headline numbers are audience, never money. Scoped to the metric tiles
    // rather than the whole page on purpose — a rupee sign is legitimate inside a content title
    // ("...under ₹500" is a video a creator might genuinely make), and asserting on raw page
    // text would fail on the creator's own subject matter rather than on a product mistake.
    const tiles = await page.getByTestId("creator-metric-tiles").innerText();
    expect(tiles).not.toMatch(/₹/);
    expect(tiles).not.toMatch(/\brevenue\b/i);
    // And nothing on the page may present itself as revenue reporting.
    const main = await page.getByRole("main").innerText();
    expect(main).not.toMatch(/\brevenue\b/i);
    expect(main).not.toMatch(/attributed revenue|revenue by content/i);
  });

  test("seeded numbers read as demo data, never as platform-reported", async ({ page }) => {
    brandId = await creatorWorkspace(page);
    await page.goto(`/app/b/${brandId}/analytics`);
    await waitForHeading(page, /results/i);
    // §21/§43: the demo workspace's invented reach must carry the simulated chip, and nothing
    // on the page may claim a platform measured it.
    await expect(page.getByTestId("provenance-SYNTHETIC").first()).toBeVisible();
    await expect(page.getByTestId("provenance-REAL")).toHaveCount(0);
  });

  test("BR-C1: numbers a creator types are stored and shown as theirs", async ({ page }) => {
    brandId = await creatorWorkspace(page);
    await page.goto(`/app/b/${brandId}/analytics`);
    await waitForHeading(page, /results/i);

    const row = page.locator('[data-testid^="creator-result-"]').first();
    await expect(row).toBeVisible({ timeout: 60_000 });
    const publicationId = (await row.getAttribute("data-testid"))!.replace("creator-result-", "");

    await page.getByTestId(`add-metrics-${publicationId}`).click();
    await expect(page.getByTestId("manual-metrics-form")).toBeVisible();
    await page.getByTestId("metric-views").fill("12400");
    await page.getByTestId("metric-likes").fill("880");
    await page.getByTestId("metric-comments").fill("64");
    await page.getByTestId("metric-followersGained").fill("143");
    await page.getByTestId("metric-save").click();

    // The whole point: entered by you, and badged as such.
    await expect(page.getByText(/entered by you/i).first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("provenance-USER_SUPPLIED").first()).toBeVisible();
    await expect(page.getByTestId("provenance-REAL")).toHaveCount(0);
  });

  test("engagement above reach is refused rather than stored", async ({ page }) => {
    brandId = await creatorWorkspace(page);
    const res = await page.request.get(`/api/brands/${brandId}/creator-metrics`);
    const { data } = (await res.json()) as { data: { results: { publicationId: string }[] } };
    const publicationId = data.results[0]!.publicationId;

    // A typo that would poison every rate the learning loop computes afterwards.
    const bad = await page.request.post(`/api/brands/${brandId}/creator-metrics`, {
      data: {
        publicationId,
        views: 10,
        likes: 900,
        comments: 0,
        shares: 0,
        saves: 0,
        followersGained: 0,
        subscribersGained: 0,
        profileVisits: 0,
      },
    });
    expect(bad.status()).toBeGreaterThanOrEqual(400);
  });
});

/**
 * §47. The one check that catches business language leaking onto creator screens, which is how a
 * second mode usually turns into a first mode with different labels.
 */
test.describe("creator surfaces never speak business", () => {
  const BUSINESS_WORDS = /\b(customer|booking|lead|revenue|payment|invoice)\b/i;

  test("no business vocabulary on Home, Ideas, Performance or Profile", async ({ page }) => {
    await demoLogin(page);
    const res = await page.request.get("/api/me");
    const me = (await res.json()) as { data: { brands: { id: string; name: string }[] } };
    const brandId = me.data.brands.find((b) => b.name === "Ananya Codes")!.id;

    for (const path of ["", "/opportunities", "/analytics", "/creator"]) {
      await page.goto(`/app/b/${brandId}${path}`);
      await page.waitForLoadState("domcontentloaded");
      // The main region only: the account switcher lists the salon workspaces by name, and
      // those names are not creator copy.
      const main = await page.getByRole("main").innerText();
      expect(main, `business language on /app/b/<id>${path}`).not.toMatch(BUSINESS_WORDS);
    }
  });
});

/** §46. Creator surfaces at every width a creator might open them at. */
test.describe("creator surfaces at every width", () => {
  for (const width of [390, 430, 768, 1024, 1440]) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await demoLogin(page);
      const res = await page.request.get("/api/me");
      const me = (await res.json()) as { data: { brands: { id: string; name: string }[] } };
      const brandId = me.data.brands.find((b) => b.name === "Ananya Codes")!.id;

      for (const path of ["", "/opportunities", "/analytics", "/creator"]) {
        // networkidle, and the same +2 tolerance the business sweep uses: measured mid-render a
        // settled page reports phantom overflow from tables that have not yet had their
        // responsive layout applied.
        await page.goto(`/app/b/${brandId}${path}`, { waitUntil: "networkidle" });
        const o = await page.evaluate(() => ({
          s: document.documentElement.scrollWidth,
          c: document.documentElement.clientWidth,
        }));
        expect(o.s, `${path} overflows at ${width}px`).toBeLessThanOrEqual(o.c + 2);
      }
    });
  }
});
