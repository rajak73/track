import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { PLANS, plansForMode, defaultPlanFor, isCreatorPlan } from "@growthos/shared";
import { getEntitlements, assertFinishedContent, remainingIdeaAllowance } from "./entitlements";
import { createFixture, type Fixture } from "./test-helpers";

/**
 * Creator subscription entitlements (§26–§30, §50).
 *
 * The two things this file exists to protect: that finished content and premium seconds are
 * metered independently, and that Business billing behaves exactly as it did before any of this
 * was added.
 */

let f: Fixture;

beforeAll(async () => {
  f = await createFixture();
}, 180000);

async function usePlan(organizationId: string, plan: keyof typeof PLANS) {
  await prisma.subscription.upsert({
    where: { organizationId },
    create: {
      organizationId,
      plan,
      currentPeriodStart: new Date(Date.now() - 86400_000),
      currentPeriodEnd: new Date(Date.now() + 20 * 86400_000),
    },
    update: { plan },
  });
}

/** Records N successful renders in this period, which is what a finished piece is counted as. */
async function recordRenders(organizationId: string, brandId: string, n: number) {
  for (let i = 0; i < n; i++) {
    await prisma.generation.create({
      data: {
        organizationId,
        brandId,
        kind: "RENDER",
        task: "final_render",
        status: "SUCCESS",
        provider: "deterministic",
        model: "ffmpeg",
      },
    });
  }
}

describe("plan catalogue", () => {
  it("offers creator plans only to creators, and business plans only to businesses", () => {
    const creator = plansForMode("CREATOR").map((p) => p.key);
    const business = plansForMode("BUSINESS").map((p) => p.key);
    expect(creator).toEqual(["CREATOR_FREE", "CREATOR", "CREATOR_PRO"]);
    expect(business).not.toContain("CREATOR");
    expect(creator.every(isCreatorPlan)).toBe(true);
    expect(defaultPlanFor("CREATOR")).toBe("CREATOR_FREE");
    expect(defaultPlanFor("BUSINESS")).toBe("FREE");
  });

  it("meters finished content and premium seconds as two different numbers", () => {
    // §30: the whole economic point. If these were ever equal, one quota would be governing two
    // resources whose unit costs differ by roughly eleven times.
    expect(PLANS.CREATOR.finishedContentPerMonth).toBe(20);
    expect(PLANS.CREATOR.premiumSecondsPerMonth).toBe(15);
    expect(PLANS.CREATOR.finishedContentPerMonth).not.toBe(PLANS.CREATOR.premiumSecondsPerMonth);
  });

  it("never offers unlimited premium AI on any plan, in either mode", () => {
    for (const plan of Object.values(PLANS)) {
      expect(Number.isFinite(plan.premiumSecondsPerMonth)).toBe(true);
      expect(plan.premiumSecondsPerMonth).toBeLessThan(1000);
    }
  });

  it("gives the free creator tier no premium seconds at all", () => {
    // A free tier that hands out generated video is a free tier that gets farmed.
    expect(PLANS.CREATOR_FREE.premiumSecondsPerMonth).toBe(0);
    expect(PLANS.CREATOR_FREE.finishedContentPerMonth).toBeGreaterThan(0);
  });

  it("does not cripple the free tier's basic usability", () => {
    // §29: differentiation comes from volume, not from breaking the product.
    expect(PLANS.CREATOR_FREE.ideasPerMonth).toBeGreaterThan(0);
    expect(PLANS.CREATOR_FREE.finishedContentPerMonth).toBeGreaterThanOrEqual(4);
    expect(PLANS.CREATOR_FREE.historyDays).toBeGreaterThan(0);
  });
});

describe("creator entitlements are enforced", () => {
  it("reports both meters against the plan", async () => {
    await usePlan(f.orgId, "CREATOR_FREE");
    const e = await getEntitlements(f.orgId);
    expect(e.mode).toBe("CREATOR");
    expect(e.finishedContent.metered).toBe(true);
    expect(e.finishedContent.limit).toBe(4);
    expect(e.ideas.metered).toBe(true);
    expect(e.premiumSeconds.limit).toBe(0);
  });

  it("refuses a finished render once the month's allowance is gone", async () => {
    await usePlan(f.orgId, "CREATOR_FREE");
    const before = await getEntitlements(f.orgId);
    await recordRenders(f.orgId, f.brandId, Math.max(0, 4 - before.finishedContent.used));
    await expect(assertFinishedContent(f.orgId)).rejects.toThrow(/finished Reels/i);
  });

  it("a bigger plan lifts the same ceiling rather than removing it", async () => {
    await usePlan(f.orgId, "CREATOR_PRO");
    // Still metered — just higher. Nothing in Creator Mode is ever unmetered.
    await expect(assertFinishedContent(f.orgId)).resolves.toBeUndefined();
    const e = await getEntitlements(f.orgId);
    expect(e.finishedContent.metered).toBe(true);
    expect(e.finishedContent.limit).toBe(50);
  });

  it("trims an idea batch to what is left instead of refusing it", async () => {
    await usePlan(f.orgId, "CREATOR_FREE");
    const remaining = await remainingIdeaAllowance(f.orgId);
    expect(remaining).not.toBeNull();
    expect(remaining!).toBeGreaterThanOrEqual(0);
    expect(remaining!).toBeLessThanOrEqual(PLANS.CREATOR_FREE.ideasPerMonth!);
  });
});

describe("business billing is untouched", () => {
  it("does not meter finished content or ideas on any business plan", async () => {
    for (const plan of plansForMode("BUSINESS")) {
      expect(plan.finishedContentPerMonth).toBeNull();
      expect(plan.ideasPerMonth).toBeNull();
    }
  });

  it("lets a business render regardless of how many pieces it has finished", async () => {
    await usePlan(f.orgId, "BUSINESS");
    // Far past every creator ceiling. A business is metered by credits and premium seconds, and
    // this guard must be a no-op for it.
    await recordRenders(f.orgId, f.brandId, 60);
    await expect(assertFinishedContent(f.orgId)).resolves.toBeUndefined();
    const e = await getEntitlements(f.orgId);
    expect(e.finishedContent.metered).toBe(false);
    expect(e.ideas.metered).toBe(false);
    expect(await remainingIdeaAllowance(f.orgId)).toBeNull();
  });

  it("still enforces the premium-second ceiling it always did", async () => {
    await usePlan(f.orgId, "BUSINESS");
    const e = await getEntitlements(f.orgId);
    expect(e.premiumSeconds.metered).toBe(true);
    expect(e.premiumSeconds.limit).toBeGreaterThan(0);
  });
});
