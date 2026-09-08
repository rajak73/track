import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import { getPremiumBudget, recordPremiumSecondsUsed } from "./credits";
import { changePlanDirect } from "./billing";

let f: Fixture;

beforeAll(async () => {
  f = await createFixture();
}, 180000);

async function buyPack(organizationId: string, itemKey: string) {
  await prisma.paymentOrder.create({
    data: {
      organizationId,
      kind: "CREDIT_PACK",
      itemKey,
      amountInr: 1999,
      status: "PAID",
      paidAt: new Date(),
    },
  });
}

/**
 * §34. A credit pack sells credits AND premium seconds. The credits went into a ledger and lasted.
 * The seconds were recomputed on every read as "packs paid for since currentPeriodStart" — so
 * changing plan, which reset that date, destroyed seconds the customer had already paid for.
 */
describe("premium seconds she paid for survive", () => {
  it("counts a purchased pack towards what she can render with", async () => {
    const before = await getPremiumBudget(f.orgId);
    await buyPack(f.orgId, "PACK_500"); // 30 premium seconds
    const after = await getPremiumBudget(f.orgId);
    expect(after.purchasedSeconds).toBe(before.purchasedSeconds + 30);
    expect(after.remainingSeconds).toBe(before.remainingSeconds + 30);
  });

  it("does not destroy them when she changes plan", async () => {
    const before = await getPremiumBudget(f.orgId);
    await prisma.subscription.upsert({
      where: { organizationId: f.orgId },
      update: {},
      create: {
        organizationId: f.orgId,
        plan: "STARTER",
        currentPeriodEnd: new Date(Date.now() + 30 * 864e5),
      },
    });
    await changePlanDirect(f.orgId, "BUSINESS");
    const after = await getPremiumBudget(f.orgId);
    expect(after.purchasedSeconds).toBe(before.purchasedSeconds);
    // The allowance changes with the plan; what she bought does not move.
    expect(after.remainingSeconds).toBeGreaterThanOrEqual(after.purchasedSeconds);
  });

  it("spends the plan allowance first, and only then what she bought", async () => {
    const org = await prisma.organization.create({
      data: { name: `Premium ${Date.now()}`, slug: `premium-${Date.now()}` },
    });
    await prisma.subscription.create({
      data: {
        organizationId: org.id,
        plan: "STARTER",
        currentPeriodEnd: new Date(Date.now() + 30 * 864e5),
        premiumSecondsPerPeriod: 10,
      },
    });
    await buyPack(org.id, "PACK_100"); // 6 purchased seconds

    let budget = await getPremiumBudget(org.id);
    expect(budget.remainingSeconds).toBe(16);

    // Four seconds: entirely inside the allowance, so nothing is taken from what she bought.
    await recordPremiumSecondsUsed(org.id, 4);
    budget = await getPremiumBudget(org.id);
    expect(budget.purchasedUsedSeconds).toBe(0);
  });

  it("draws the overflow from the purchased pot, and keeps it drawn next period", async () => {
    const org = await prisma.organization.create({
      data: { name: `Overflow ${Date.now()}`, slug: `overflow-${Date.now()}` },
    });
    await prisma.subscription.create({
      data: {
        organizationId: org.id,
        plan: "STARTER",
        currentPeriodEnd: new Date(Date.now() + 30 * 864e5),
        premiumSecondsPerPeriod: 0,
      },
    });
    await buyPack(org.id, "PACK_100"); // 6 purchased seconds

    // No allowance at all, so every second comes out of the pack.
    await recordPremiumSecondsUsed(org.id, 4);
    let budget = await getPremiumBudget(org.id);
    expect(budget.purchasedUsedSeconds).toBe(4);
    expect(budget.remainingSeconds).toBe(2);

    // A new period starts. The allowance resets; what she has already spent of the pack does not
    // come back, and neither does what is left of it disappear.
    await prisma.subscription.update({
      where: { organizationId: org.id },
      data: { currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 864e5) },
    });
    budget = await getPremiumBudget(org.id);
    expect(budget.purchasedSeconds).toBe(6);
    expect(budget.purchasedUsedSeconds).toBe(4);
    expect(budget.remainingSeconds).toBe(2);
  });
});
