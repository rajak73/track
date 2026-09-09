import { test, expect, type Page } from "@playwright/test";

/**
 * §2–§16, §29, §35. Onboarding was the last thing standing between a salon owner and the product:
 * it never asked for the fields attribution depends on, and losing the tab meant starting again.
 *
 * Run at phone width, because that is where an owner actually does this.
 */
test.describe.serial("a salon owner sets up her business", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const suffix = Date.now().toString(36);
  const email = `salon-${suffix}@aura.in`;
  const password = "salon-password";
  const business = `Aura Beauty ${suffix}`;

  test("signs up and lands in setup", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel(/name/i).fill("Priya");
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /sign up|create account/i }).click();
    await page.waitForURL(/\/onboarding/, { timeout: 120_000 });
    await expect(page.getByTestId("onboarding-wizard")).toBeVisible();
  });

  test("is told honestly which businesses GrowthOS is ready for", async ({ page }) => {
    await login(page, email, password);
    await chooseBusiness(page);
    // A vertical whose architecture is proven must not be offered as though it were ready.
    await expect(page.getByTestId("vertical-SALON")).toContainText(/pilot ready/i);
    await expect(page.getByTestId("vertical-D2C")).toBeDisabled();
    await expect(page.getByTestId("vertical-D2C")).toContainText(/architecture ready/i);
  });

  test("answers the questions a salon is actually asked", async ({ page }) => {
    await login(page, email, password);
    await chooseBusiness(page);

    await page.getByTestId("vertical-SALON").click();
    await page.getByTestId("onboarding-next").click();

    await expect(page.locator("h1")).toContainText(/about your business/i);
    await page.getByTestId("onboarding-name").fill(business);
    // The bare domain that used to kill the entire flow with "Invalid input".
    await page.getByTestId("onboarding-website").fill("aurasalon.in");
    await page.getByTestId("onboarding-next").click();

    await expect(page.locator("h1")).toContainText(/where are you/i);
    await page.getByTestId("onboarding-location").fill("Bandra West");
    await page.getByTestId("onboarding-next").click();

    await expect(page.locator("h1")).toContainText(/what do you sell/i);
    await expect(page.getByTestId("save-state-saved")).toBeVisible({ timeout: 30_000 });
  });

  test("keeps everything when she closes the tab and comes back", async ({ page }) => {
    // A brand-new browser context: nothing survives except what the server kept.
    await login(page, email, password);
    await expect(page.getByTestId("resume-banner")).toBeVisible();
    // Resumes where she stopped, not at step one.
    await expect(page.locator("h1")).toContainText(/what do you sell/i);
    // Step 5, not 4: choosing a product mode is now the first question in the ladder.
    await expect(page.getByText(/Step 5 of/)).toBeVisible();
  });

  test("finishes, and is told exactly what is still missing", async ({ page }) => {
    await login(page, email, password);

    // Offerings — a repeatable list, not a table to fight with on a phone.
    await page.getByTestId("offering-add").click();
    await page.getByTestId("offering-name-0").fill("Haircut & styling");
    await page.getByTestId("offering-min-0").fill("600");
    await page.getByTestId("onboarding-next").click();

    await expect(page.locator("h1")).toContainText(/who are your customers/i);
    await page.getByTestId("onboarding-next").click();

    // The step attribution depends on. A salon is asked for a booking number; the field is
    // rendered from the vertical definition, not hardcoded here.
    await expect(page.locator("h1")).toContainText(/how do customers reach you/i);
    const whatsapp = page.getByLabel(/booking whatsapp/i);
    await expect(whatsapp).toBeVisible();

    // Refuses to move on without it, in words she can act on.
    await page.getByTestId("onboarding-next").click();
    await expect(page.getByRole("alert").first()).toContainText(/needed before we can go on/i);

    await whatsapp.fill("9876543210");
    // She can check where her customers will actually land before committing to it.
    await expect(page.getByTestId("whatsapp-preview")).toContainText("+919876543210");
    await page.getByTestId("onboarding-next").click();

    await expect(page.locator("h1")).toContainText(/how should your content sound/i);
    await page.getByTestId("onboarding-next").click();

    await expect(page.locator("h1")).toContainText(/photos and videos/i);
    await page.getByTestId("onboarding-next").click();

    await expect(page.getByTestId("readiness-summary")).toBeVisible({ timeout: 120_000 });
    await expect(page.getByTestId("readiness-summary")).toContainText(/your business is ready/i);
    await page.getByTestId("onboarding-go").click();
    await page.waitForURL(/\/app\/b\//, { timeout: 120_000 });
  });

  test("the business it created can actually attribute a customer", async ({ page }) => {
    await login(page, email, password);
    // Login lands on /app, which forwards to the workspace she now owns.
    await page.waitForURL(/\/app\/b\//, { timeout: 120_000 });
    const brandId = page.url().match(/\/app\/b\/([^/?]+)/)?.[1];
    expect(brandId, "onboarding must land her in her own workspace").toBeTruthy();

    // The whole point of the conversion step: a tracked destination now exists.
    const res = await page.request.get(`/api/brands/${brandId}/offerings`);
    const body = (await res.json()) as { data: { offerings: unknown[] } };
    expect(body.data.offerings.length).toBeGreaterThan(0);
  });

  test("no horizontal overflow at any width she might use", async ({ page }) => {
    await login(page, email, password);
    for (const width of [390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.reload({ waitUntil: "networkidle" });
      const o = await page.evaluate(() => ({
        s: document.documentElement.scrollWidth,
        c: document.documentElement.clientWidth,
      }));
      expect(o.s, `overflow at ${width}px`).toBeLessThanOrEqual(o.c + 2);
    }
  });
});

/**
 * §36. The proof that the engine is not a salon script with the word "salon" removed. A restaurant
 * is asked for its cuisine and its ordering link, is never asked for a locality, and is told it
 * sells a Menu — none of which appears anywhere in the wizard's code.
 */
test.describe.serial("a restaurant owner sets up the same product", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const suffix = `r${Date.now().toString(36)}`;
  const email = `resto-${suffix}@spice.in`;
  const password = "resto-password";

  test("signs up", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel(/name/i).fill("Arun");
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /sign up|create account/i }).click();
    await expect(page.getByTestId("onboarding-wizard")).toBeVisible({ timeout: 120_000 });
  });

  test("is asked what a restaurant is asked, and not what a salon is asked", async ({ page }) => {
    await login(page, email, password);
    await chooseBusiness(page);

    await page.getByTestId("vertical-RESTAURANT").click();
    await page.getByTestId("onboarding-next").click();

    await expect(page.locator("h1")).toContainText(/about your business/i);
    await page.getByTestId("onboarding-name").fill(`Spice Route ${suffix}`);
    await page.getByTestId("onboarding-next").click();

    // A restaurant's vertical declares no location field, so the step is not in its ladder at all.
    await expect(page.locator("h1")).not.toContainText(/where are you/i);
    await expect(page.locator("h1")).toContainText(/what do you sell/i);

    // And what it sells is a Menu, not a Service.
    await expect(page.getByTestId("onboarding-wizard")).toContainText(/menu item/i);
    await page.getByTestId("offering-add").click();
    await page.getByTestId("offering-name-0").fill("Hyderabadi biryani");
    await page.getByTestId("offering-min-0").fill("420");
    await page.getByTestId("onboarding-next").click();

    await expect(page.locator("h1")).toContainText(/who are your customers/i);
    await page.getByTestId("onboarding-next").click();

    // Cuisine is required for a restaurant; a booking WhatsApp number is a salon question and is
    // never asked here.
    await expect(page.locator("h1")).toContainText(/how do customers reach you/i);
    await expect(page.getByLabel(/booking whatsapp/i)).toHaveCount(0);
    const cuisine = page.getByLabel(/cuisine/i);
    await expect(cuisine).toBeVisible();

    await page.getByTestId("onboarding-next").click();
    await expect(page.getByRole("alert").first()).toContainText(/needed before we can go on/i);

    await cuisine.fill("Hyderabadi");
    await page.getByLabel(/ordering link/i).fill("spiceroute.in/order");
    await page.getByTestId("onboarding-next").click();
  });

  test("finishes and lands in a workspace that speaks its language", async ({ page }) => {
    await login(page, email, password);
    await expect(page.locator("h1")).toContainText(/how should your content sound/i);
    await page.getByTestId("onboarding-next").click();
    await expect(page.locator("h1")).toContainText(/photos and videos/i);
    await page.getByTestId("onboarding-next").click();

    await expect(page.getByTestId("readiness-summary")).toBeVisible({ timeout: 120_000 });
    await expect(page.getByTestId("readiness-summary")).toContainText(/your business is ready/i);
    await page.getByTestId("onboarding-go").click();
    await page.waitForURL(/\/app\/b\//, { timeout: 120_000 });
    const brandId = page.url().match(/\/app\/b\/([^/?]+)/)![1]!;

    // The workspace it created speaks the restaurant's language, not the pilot salon's. (The
    // sidebar is a drawer at this width, so this asks the setup screen itself.)
    await page.goto(`/app/b/${brandId}/setup`);
    await expect(page.locator("h1")).toContainText(/restaurant setup/i);
    await expect(page.locator("h1")).not.toContainText(/salon/i);
    await expect(page.getByTestId("offerings-editor")).toContainText(/menu/i);
  });
});

async function login(page: Page, email: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole("button", { name: /^log in$/i }).click();
  await page.waitForURL(/\/(onboarding|app)/, { timeout: 120_000 });
}

/**
 * Onboarding now opens by asking which product you are here for. A business owner answers it
 * once; everything after this point is the flow that shipped before Creator Mode existed.
 */
async function chooseBusiness(page: Page) {
  // Wait for the wizard to have loaded its draft before deciding which step is on screen —
  // asking a spinner whether the mode picker is visible always answers no, and the flow then
  // silently carries on against the wrong step.
  await expect(page.getByTestId("onboarding-wizard")).toBeVisible({ timeout: 120_000 });
  if (
    await page
      .getByTestId("mode-BUSINESS")
      .isVisible()
      .catch(() => false)
  ) {
    await page.getByTestId("mode-BUSINESS").click();
    await page.getByTestId("onboarding-next").click();
  }
  await expect(page.getByTestId("vertical-SALON")).toBeVisible({ timeout: 60_000 });
}
