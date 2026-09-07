import { beforeAll, describe, expect, it } from "vitest";
import { createFixture, type Fixture } from "./test-helpers";
import { createOrganization } from "./tenancy";
import { createBrand } from "./brand-brain";
import { createLeadForUser, recordRevenueForUser } from "./attribution";
import { recordBrandConversion } from "./conversions";
import { getRealCustomerModeStatus } from "./real-customer-mode";

let f: Fixture;
let realBrandId: string;

beforeAll(async () => {
  f = await createFixture();
  // A tenant standing for a real business — not a demo tenant, which the gate exempts.
  const { org } = await createOrganization({
    userId: f.ownerId,
    name: "Real Salon Pvt Ltd",
    type: "BRAND",
  });
  const brand = await createBrand({
    userId: f.ownerId,
    organizationId: org.id,
    name: "Real Salon",
    industry: "salon",
    city: "Mumbai",
  });
  realBrandId = brand.id;
}, 180000);

/**
 * §28. The gate used to exist as a correct function that nothing ever called: every product path
 * that stores a real person's name, phone or payment went straight past it, while the admin page
 * told the operator the system was holding the line. These tests exist so that can never be true
 * again — they exercise the paths a real user actually takes, not the guard in isolation.
 */
describe("§28 the real-customer data gate is enforced on the paths that carry PII", () => {
  it("is off by default", async () => {
    expect((await getRealCustomerModeStatus()).enabled).toBe(false);
  });

  it("blocks recording a lead for a real business", async () => {
    await expect(
      createLeadForUser(f.ownerId, realBrandId, { name: "Priya Sharma", phone: "919876500011" }),
    ).rejects.toMatchObject({ code: "REAL_CUSTOMER_MODE_OFF", status: 403 });
  });

  it("blocks recording a customer conversion for a real business", async () => {
    await expect(
      recordBrandConversion(f.ownerId, realBrandId, {
        customerName: "Priya Sharma",
        amount: 2500,
        paymentCollected: false,
      }),
    ).rejects.toMatchObject({ code: "REAL_CUSTOMER_MODE_OFF" });
  });

  it("blocks recording a payment for a real business", async () => {
    await expect(
      recordRevenueForUser(f.ownerId, realBrandId, { amount: 2500 }),
    ).rejects.toMatchObject({ code: "REAL_CUSTOMER_MODE_OFF" });
  });

  it("leaves the demo workspace working, so the product is still explorable", async () => {
    const { lead } = await createLeadForUser(f.ownerId, f.brandId, {
      name: "Demo Customer",
      phone: "919876500022",
    });
    expect(lead.id).toBeTruthy();
  });

  it("stores nothing for the blocked business", async () => {
    const { prisma } = await import("@growthos/db");
    expect(await prisma.lead.count({ where: { brandId: realBrandId } })).toBe(0);
    expect(await prisma.revenueEvent.count({ where: { brandId: realBrandId } })).toBe(0);
  });
});
