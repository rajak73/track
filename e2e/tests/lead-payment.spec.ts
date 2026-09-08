import { test, expect } from "@playwright/test";
import { demoLogin, waitForHeading } from "./helpers";

/**
 * §23/§25/§51. A salon takes the appointment on Tuesday and the money on Saturday. Recording a
 * booking without payment used to be a dead end — markConversionPaid existed in the backend with
 * no caller anywhere, so there was no way, on any screen, to say it had been paid.
 *
 * Run at phone width, because this is done standing at a counter.
 */
test.use({ viewport: { width: 390, height: 844 } });

test("a booking can wait for payment and be marked paid later, from the lead itself", async ({
  page,
}) => {
  const brandId = await demoLogin(page);
  const suffix = Date.now().toString(36);
  const customer = `Meena ${suffix}`;

  // A tracked click, so the booking has something to attribute to.
  const content = await page.request.get(`/api/brands/${brandId}/content?status=PUBLISHED`);
  const items = (await content.json()) as { data: { id: string }[] };
  const link = await page.request.post(
    `/api/brands/${brandId}/content/${items.data[0]!.id}/tracking-link`,
    { data: { kind: "WHATSAPP", destinationUrl: "919876500099", label: `pay ${suffix}` } },
  );
  const { data: created } = (await link.json()) as { data: { code: string } };
  const redirect = await page.request.get(`/r/${created.code}`, { maxRedirects: 0 });
  const reference = decodeURIComponent(redirect.headers()["location"] ?? "").match(
    /Ref: (GOS-[A-Z0-9]{4})/,
  )![1]!;

  // Record the booking with no payment collected.
  await page.goto(`/app/b/${brandId}/leads`);
  await waitForHeading(page, /Customers/);
  await page.getByTestId("record-booking").click();
  await page.getByTestId("booking-reference").fill(reference);
  await page.getByTestId("lookup-reference").click();
  await expect(page.getByText(/Matched/)).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("booking-name").fill(customer);
  // The offering is required before a booking can be saved. A brand with a service menu gets a
  // dropdown; one without gets a free-text field.
  const offeringSelect = page.getByTestId("offering-select");
  if (await offeringSelect.count()) {
    const options = await offeringSelect.locator("option").allTextContents();
    const pick = options.find((o) => o.trim());
    if (pick) await offeringSelect.selectOption({ label: pick });
  } else {
    await page.getByTestId("offering-name").fill("Keratin treatment");
  }
  await page.getByTestId("booking-amount").fill("2500");
  await page.getByTestId("save-booking-only").click();
  await expect(page.getByText(customer).first()).toBeVisible({ timeout: 60_000 });

  // The lead's row now asks for the one thing outstanding, on the row itself.
  const row = page.locator("tr", { hasText: customer }).first();
  const markPaid = row.getByRole("button", { name: /mark paid/i });
  await expect(markPaid).toBeVisible({ timeout: 30_000 });

  // Saturday: the money arrives.
  await markPaid.click();
  await expect(page.getByText(new RegExp(`Record payment from ${customer}`, "i"))).toBeVisible();
  const amount = page.getByTestId("paid-amount");
  // A phone must offer digits, not letters, for a rupee amount.
  await expect(amount).toHaveAttribute("inputmode", "decimal");
  await amount.fill("2500");
  await page.getByTestId("paid-method").selectOption("UPI");
  await page.getByTestId("confirm-paid").click();
  await expect(page.getByText(/payment recorded/i)).toBeVisible({ timeout: 60_000 });

  // And the row now reads as settled rather than still asking.
  await expect(
    page
      .locator("tr", { hasText: customer })
      .first()
      .getByText(/Paid ₹2,500/),
  ).toBeVisible({ timeout: 60_000 });
});
