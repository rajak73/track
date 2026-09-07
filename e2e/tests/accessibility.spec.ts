import { test, expect } from "@playwright/test";
import { demoLogin } from "./helpers";

/**
 * §33/§35/§36. The pilot user is phone-first. These are the accessibility failures that would
 * actually stop someone finishing the job, not a WCAG score.
 */
test.describe("accessibility of the phone experience", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the navigation drawer behaves like the modal it looks like", async ({ page }) => {
    const brandId = await demoLogin(page);
    await page.goto(`/app/b/${brandId}`, { waitUntil: "networkidle" });

    const opener = page.getByTestId("open-mobile-nav");
    await expect(opener).toHaveAttribute("aria-expanded", "false");
    await opener.click();

    const drawer = page.getByTestId("mobile-nav");
    await expect(drawer).toBeVisible();
    // Screen readers must be told this is a modal, and what it is.
    await expect(drawer).toHaveAttribute("aria-modal", "true");
    await expect(drawer).toHaveAttribute("role", "dialog");

    // Focus moves into the drawer rather than staying on the page behind the scrim.
    const focusInside = await page.evaluate(() => {
      const d = document.querySelector('[data-testid="mobile-nav"]');
      return Boolean(d && document.activeElement && d.contains(document.activeElement));
    });
    expect(focusInside, "focus must enter the drawer").toBe(true);

    // Tab cannot walk out into the hidden page.
    for (let i = 0; i < 30; i++) await page.keyboard.press("Tab");
    const stillInside = await page.evaluate(() => {
      const d = document.querySelector('[data-testid="mobile-nav"]');
      return Boolean(d && document.activeElement && d.contains(document.activeElement));
    });
    expect(stillInside, "focus must stay trapped while the drawer is open").toBe(true);

    // Escape closes it, and focus goes back to the button that opened it.
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("form fields a customer must fill in have accessible names", async ({ page }) => {
    const brandId = await demoLogin(page);
    await page.goto(`/app/b/${brandId}/leads`, { waitUntil: "networkidle" });
    await page.getByTestId("record-booking").click();

    // Every visible control in the booking dialog must be reachable by an accessible name —
    // "edit text, blank" for each field is not usable with a screen reader.
    const unnamed = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      if (!dialog) return ["no dialog"];
      const controls = Array.from(dialog.querySelectorAll("input, select, textarea"));
      return controls
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .filter((el) => {
          const id = el.getAttribute("id");
          const labelled =
            (id && dialog.querySelector(`label[for="${id}"]`)) ||
            el.getAttribute("aria-label") ||
            el.getAttribute("aria-labelledby");
          return !labelled;
        })
        .map((el) => el.getAttribute("data-testid") ?? el.tagName.toLowerCase());
    });
    expect(unnamed, "controls without an accessible name").toEqual([]);
  });

  test("text inputs do not make iOS zoom the page", async ({ page }) => {
    const brandId = await demoLogin(page);
    await page.goto(`/app/b/${brandId}/leads`, { waitUntil: "networkidle" });
    await page.getByTestId("record-booking").click();
    const size = await page
      .getByTestId("booking-name")
      .evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
    // Below 16px, Safari zooms the whole page the moment the field is focused.
    expect(size).toBeGreaterThanOrEqual(16);
  });
});
