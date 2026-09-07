import { test, expect } from "@playwright/test";
import { demoLogin, waitForHeading } from "./helpers";

/**
 * §16/§55. The editor used to snapshot the version once, so Regenerate and Localize changed the
 * server and nothing on screen — and the next Save wrote the owner's stale text straight over the
 * AI's output. These assertions exist so that cannot come back.
 */
test.describe.serial("studio keeps the editor and the server in step", () => {
  let brandId: string;
  let contentUrl = "";

  test("open a creative", async ({ page }) => {
    brandId = await demoLogin(page);
    await page.goto(`/app/b/${brandId}/studio`);
    await waitForHeading(page, /Create content|Content Studio/);

    // Published creatives are deliberately locked, so find one that is still editable rather
    // than assuming the first card in the list is.
    const hrefs = (
      await page
        .locator('a[href*="/studio/"]')
        .evaluateAll((as) => as.map((a) => a.getAttribute("href")))
    ).filter((h): h is string => Boolean(h));
    for (const href of hrefs.slice(0, 8)) {
      await page.goto(href);
      const hook = page.getByTestId("hook-input");
      if (await hook.isEnabled().catch(() => false)) {
        contentUrl = page.url();
        break;
      }
    }
    expect(contentUrl, "no editable creative in the demo workspace").toBeTruthy();
    await expect(page.getByTestId("hook-input")).toBeEnabled();
  });

  test("an edit is flagged unsaved, then saved", async ({ page }) => {
    await demoLogin(page);
    await page.goto(contentUrl);
    const hook = page.getByTestId("hook-input");
    await hook.fill(`Owner edit ${Date.now().toString(36)}`);
    await expect(page.getByTestId("unsaved-changes")).toBeVisible();
    await page.getByTestId("save-version").click();
    await expect(page.getByText("Saved as a new version")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("all-saved")).toBeVisible({ timeout: 60_000 });
  });

  test("regenerate replaces what is on screen and survives a reload", async ({ page }) => {
    await demoLogin(page);
    await page.goto(contentUrl);
    const hook = page.getByTestId("hook-input");
    const before = await hook.inputValue();

    await page.getByTestId("regenerate-hook").click();
    await expect(page.getByText(/new hook generated/i).first()).toBeVisible({ timeout: 120_000 });

    // The form must now show the AI's hook, not the one it was rendered with.
    await expect.poll(async () => hook.inputValue(), { timeout: 60_000 }).not.toBe(before);
    const regenerated = await hook.inputValue();

    // And it must be what the server actually stored.
    await page.reload();
    await expect(page.getByTestId("hook-input")).toHaveValue(regenerated, { timeout: 60_000 });
  });

  test("an unsaved edit is preserved rather than discarded when regenerating", async ({ page }) => {
    await demoLogin(page);
    await page.goto(contentUrl);
    const hook = page.getByTestId("hook-input");
    const typed = `Do not lose me ${Date.now().toString(36)}`;
    await hook.fill(typed);
    await expect(page.getByTestId("unsaved-changes")).toBeVisible();

    await page.getByTestId("regenerate-hook").click();
    await expect(page.getByText(/new hook generated/i).first()).toBeVisible({ timeout: 120_000 });

    // The typed text became a version of its own before the AI produced the next one, so it is
    // recoverable from history rather than gone.
    await page.getByRole("tab", { name: /Versions/ }).click();
    await expect(page.getByText(typed).first()).toBeVisible({ timeout: 60_000 });
  });
});
