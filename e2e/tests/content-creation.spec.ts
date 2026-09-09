import { test, expect } from "@playwright/test";
import { demoLogin } from "./helpers";

/**
 * The screen where a business owner decides whether to spend a metered resource on something that
 * does not exist yet (§2, §7, §36). These assertions are about what she is told, not about pixels.
 */
test.describe("the content-creation experience", () => {
  test("the storyboard shows the reel she is about to pay for", async ({ page }) => {
    const brandId = await demoLogin(page);
    await page.goto(`/app/b/${brandId}/studio`);
    await page.locator('a[href*="/studio/"]').first().click();
    await page.waitForURL(/\/studio\/[^/]+$/);

    // What it costs is on screen without opening anything (§7).
    await expect(page.getByTestId("storyboard-summary")).toBeVisible();
    await expect(page.getByTestId("storyboard-summary")).toContainText(
      /premium AI|own footage and templates/i,
    );

    // The six-segment plan itself is production detail, folded away by default (§6) and one
    // click from anyone who wants it.
    await page.getByTestId("storyboard-details").locator("summary").click();
    const storyboard = page.getByTestId("storyboard");
    await expect(storyboard).toBeVisible();

    // The three numbers that answer "what am I paying for".
    await expect(storyboard).toContainText(/Your footage/i);
    await expect(storyboard).toContainText(/AI video/i);

    // Segments, in her words rather than the enum's.
    const segments = page.getByTestId("storyboard-segments").locator("li");
    expect(await segments.count()).toBeGreaterThan(2);
    await expect(storyboard).toContainText("Hook");

    // The rule the whole product rests on, said on the screen where it costs money.
    await expect(storyboard).toContainText(/not 30 seconds of AI video/i);
  });

  test("generated media in a demo workspace says it is simulated", async ({ page }) => {
    const brandId = await demoLogin(page);
    await page.goto(`/app/b/${brandId}/studio`);
    await page.locator('a[href*="/studio/"]').first().click();
    await page.waitForURL(/\/studio\/[^/]+$/);
    await page.getByTestId("storyboard-details").locator("summary").click();
    // §27. A demo render must never read as customer-produced evidence.
    await expect(page.getByTestId("storyboard")).toContainText(/demo workspace/i);
  });

  test("a reel is shown as a reel, with controls that work", async ({ page }) => {
    const brandId = await demoLogin(page);
    await page.goto(`/app/b/${brandId}/studio`);
    await page.locator('a[href*="/studio/"]').first().click();
    await page.waitForURL(/\/studio\/[^/]+$/);

    const player = page.getByTestId("reel-player");
    await expect(player).toBeVisible();

    // The frame is 9:16 before anything loads, so the page does not jump when it does.
    const box = (await player.boundingBox())!;
    expect(box.height / box.width).toBeGreaterThan(1.6);
    expect(box.height / box.width).toBeLessThan(1.9);

    // Every control has a name a screen reader can announce.
    for (const name of [/play/i, /mute|unmute/i, /play from the start/i]) {
      await expect(page.getByRole("button", { name }).first()).toBeVisible();
    }
    await expect(page.getByRole("progressbar", { name: /playback/i })).toBeVisible();
  });

  test("a fallback render is presented as an outcome, not a failure", async ({ page }) => {
    const brandId = await demoLogin(page);
    await page.goto(`/app/b/${brandId}/studio`);
    await page.locator('a[href*="/studio/"]').first().click();
    await page.waitForURL(/\/studio\/[^/]+$/);
    const state = await page.getByTestId("reel-player").getAttribute("data-state");
    if (state !== "FALLBACK") test.skip();
    // Says what happened and that she was not charged — never "failed".
    await expect(page.getByText(/no premium seconds were used/i).first()).toBeVisible();
  });
});

/**
 * §21/§22. The breakpoints the previous phase did not inspect are where the real defects were.
 */
test.describe("responsive data lists", () => {
  for (const width of [390, 430, 768, 1024, 1280, 1440]) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
      const brandId = await demoLogin(page);
      for (const path of ["/leads", "/revenue", "/analytics", "/studio", ""]) {
        await page.goto(`/app/b/${brandId}${path}`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => undefined);
        const o = await page.evaluate(() => ({
          s: document.documentElement.scrollWidth,
          c: document.documentElement.clientWidth,
        }));
        expect(o.s, `${path || "/home"} overflows at ${width}px`).toBeLessThanOrEqual(o.c + 2);
      }
    });
  }

  test("a customer row becomes a labelled card on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const brandId = await demoLogin(page);
    await page.goto(`/app/b/${brandId}/leads`);
    // Still a table in the DOM — the conversion is presentational, so semantics survive.
    const row = page.locator("tr").nth(1);
    await expect(row).toBeVisible();
    const box = (await row.boundingBox())!;
    // A card is tall and full-width, not a 40px sliver in a sideways scroll.
    expect(box.height).toBeGreaterThan(120);
    expect(box.width).toBeLessThanOrEqual(390);
  });
});
