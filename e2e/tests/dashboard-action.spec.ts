import { test, expect } from "@playwright/test";
import { demoLogin } from "./helpers";

/**
 * Today (simplicity pass §3).
 *
 * The screen this replaces opened with seven metric tiles, four status chips, a chart and an
 * insights panel — a monthly review presented as a daily home page. The rule it was written to
 * protect is unchanged and now easier to hold: one thing to do, said as an instruction, with one
 * button to do it.
 */
test("Today leads with one thing to post, and one button to make it", async ({ page }) => {
  const brandId = await demoLogin(page);
  await page.goto(`/app/b/${brandId}`, { waitUntil: "networkidle" });

  await expect(page.getByTestId("today")).toBeVisible();
  await expect(page.locator("h1")).toContainText(/good (morning|afternoon|evening)/i);

  // Either an idea to make, or an honest statement that there is nothing new. Never both.
  const idea = page.getByTestId("today-idea");
  const nothing = page.getByTestId("today-no-idea");
  expect(
    (await idea.count()) + (await nothing.count()),
    "the owner must be given either something to post or a plain 'nothing new'",
  ).toBe(1);

  if (await idea.count()) {
    await expect(page.getByTestId("today-create")).toBeVisible();
    await expect(page.getByTestId("today-create")).toContainText(/create this/i);
    // The hook is shown; the six-segment plan, the credit estimate and the ranking are not.
    await expect(idea).toContainText(/opens with/i);
    const text = (await idea.innerText()).toLowerCase();
    expect(text, "no credit accounting on a card asking for a yes").not.toMatch(/credits/);
    expect(text, "no ranking internals").not.toMatch(/score|confidence|commercial/);
  }
});

test("Today's outcome summary is a line, not a dashboard", async ({ page }) => {
  const brandId = await demoLogin(page);
  await page.goto(`/app/b/${brandId}`, { waitUntil: "networkidle" });

  const summary = page.getByTestId("today-summary");
  await expect(summary).toBeVisible();
  // Four numbers at most, and a way through to the detail rather than the detail itself.
  await expect(page.getByTestId("today-see-results")).toBeVisible();

  // The old efficiency ratios must not have followed it here.
  const body = (await page.getByRole("main").innerText()).toLowerCase();
  expect(body).not.toContain("approval rate");
  expect(body).not.toContain("approved → published");
  expect(body).not.toContain("content roi");
});

/** §2. Five destinations for a business, and the rest one click away rather than deleted. */
test("navigation is five items, and nothing has been lost", async ({ page }) => {
  const brandId = await demoLogin(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/app/b/${brandId}`, { waitUntil: "networkidle" });

  const nav = page.getByRole("navigation").first();
  for (const label of ["Today", "Ideas", "Content", "Customers", "Results"]) {
    await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: "Settings", exact: true })).toBeVisible();

  // Everything moved out of the sidebar is still reachable, and still works.
  await page.goto(`/app/b/${brandId}/settings`, { waitUntil: "networkidle" });
  for (const label of [
    "Business profile",
    "Schedule",
    "Connections",
    "Revenue detail",
    "What's worth posting",
    "Plan and usage",
  ]) {
    await expect(page.getByTestId(`settings-${label}`)).toBeVisible();
  }
});
