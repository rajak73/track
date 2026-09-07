import { test, expect, type Page } from "@playwright/test";
import { demoLogin, waitForHeading } from "./helpers";

/**
 * §16/§55. The editor used to snapshot the version once, so Regenerate and Localize changed the
 * server and nothing on screen — and the next Save wrote the owner's stale text straight over the
 * AI's output. These assertions exist so that cannot come back.
 */

/**
 * Opens a creative that can actually be edited.
 *
 * Each test finds its own rather than sharing one discovered earlier: other specs in the suite
 * render and publish content in this same demo workspace, and a published creative is
 * deliberately locked.
 */
async function openEditableCreative(page: Page): Promise<void> {
  const brandId = await demoLogin(page);
  await page.goto(`/app/b/${brandId}/studio`);
  await waitForHeading(page, /Create content|Content Studio/);
  const hrefs = (
    await page
      .locator('a[href*="/studio/"]')
      .evaluateAll((as) => as.map((a) => a.getAttribute("href")))
  ).filter((h): h is string => Boolean(h));

  for (const href of hrefs.slice(0, 10)) {
    await page.goto(href);
    if (
      await page
        .getByTestId("hook-input")
        .isEnabled()
        .catch(() => false)
    )
      return;
  }
  test.skip(true, "no editable creative in the demo workspace");
}

test.describe("studio keeps the editor and the server in step", () => {
  test("an edit is flagged unsaved, then saved", async ({ page }) => {
    await openEditableCreative(page);
    await page.getByTestId("hook-input").fill(`Owner edit ${Date.now().toString(36)}`);
    await expect(page.getByTestId("unsaved-changes")).toBeVisible();
    await page.getByTestId("save-version").click();
    await expect(page.getByTestId("all-saved")).toBeVisible({ timeout: 60_000 });
  });

  test("regenerate replaces what is on screen and survives a reload", async ({ page }) => {
    await openEditableCreative(page);
    const hook = page.getByTestId("hook-input");
    const before = await hook.inputValue();

    await page.getByTestId("regenerate-hook").click();
    await expect(page.getByText(/new hook generated/i).first()).toBeVisible({ timeout: 120_000 });

    // The form must show the AI's hook, not the one it was first rendered with.
    await expect.poll(async () => hook.inputValue(), { timeout: 60_000 }).not.toBe(before);
    const regenerated = await hook.inputValue();

    // And it must be what the server actually stored.
    await page.reload();
    await expect(page.getByTestId("hook-input")).toHaveValue(regenerated, { timeout: 60_000 });
  });

  test("an unsaved edit is preserved rather than discarded when regenerating", async ({ page }) => {
    await openEditableCreative(page);
    const typed = `Do not lose me ${Date.now().toString(36)}`;
    await page.getByTestId("hook-input").fill(typed);
    await expect(page.getByTestId("unsaved-changes")).toBeVisible();

    await page.getByTestId("regenerate-hook").click();

    // The AI replaces the hook on screen...
    await expect
      .poll(async () => page.getByTestId("hook-input").inputValue(), { timeout: 120_000 })
      .not.toBe(typed);

    // ...and the text she had typed became a version of its own first, so it is recoverable
    // from history rather than silently discarded.
    await page.getByRole("tab", { name: /Versions/ }).click();
    await expect(page.getByText(typed).first()).toBeVisible({ timeout: 60_000 });
  });
});
