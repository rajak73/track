import { prisma } from "@growthos/db";
import { PLANS, ValidationError, type PlanKey, type ProductMode } from "@growthos/shared";
import { getPremiumBudget } from "./credits";

/**
 * Plan entitlements (§26–§30).
 *
 * GrowthOS meters two resources that are not interchangeable. `finishedContent` counts pieces
 * a subscriber walked away with; `premiumSeconds` counts generated video inside them. A plan
 * that allows twenty finished Reels and fifteen premium seconds is not being stingy — it is
 * pricing two things whose unit costs differ by roughly eleven times.
 *
 * Every limit here is `null`-able and `null` means *not metered*. Every Business plan is null on
 * the new meters, which is what keeps Business billing byte-for-byte the behaviour it had
 * before Creator Mode existed: the guards below return early rather than taking a new code path.
 */

export interface MeterView {
  used: number;
  limit: number | null;
  remaining: number | null;
  /** True when the meter applies to this plan at all. */
  metered: boolean;
  exhausted: boolean;
}

export interface EntitlementView {
  planKey: PlanKey;
  planName: string;
  mode: ProductMode;
  priceInrMonthly: number;
  periodStart: Date;
  periodEnd: Date;
  finishedContent: MeterView;
  ideas: MeterView;
  premiumSeconds: MeterView;
  maxLanguages: number | null;
  historyDays: number | null;
  maxProfiles: number;
}

function meter(used: number, limit: number | null): MeterView {
  if (limit === null) {
    return { used, limit: null, remaining: null, metered: false, exhausted: false };
  }
  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    metered: true,
    exhausted: used >= limit,
  };
}

/**
 * A finished piece is a successful final render. Counting renders rather than content items is
 * deliberate: a creator who re-renders the same Reel three times has consumed three renders of
 * real compute, and counting the item once would let one row of content burn a month of budget.
 */
export async function finishedContentUsed(organizationId: string, since: Date): Promise<number> {
  return prisma.generation.count({
    where: {
      organizationId,
      kind: "RENDER",
      status: "SUCCESS",
      createdAt: { gte: since },
    },
  });
}

export async function ideasUsed(organizationId: string, since: Date): Promise<number> {
  return prisma.contentOpportunity.count({
    where: { brand: { organizationId }, createdAt: { gte: since } },
  });
}

export async function getEntitlements(organizationId: string): Promise<EntitlementView> {
  const [sub, budget] = await Promise.all([
    prisma.subscription.findUnique({ where: { organizationId } }),
    getPremiumBudget(organizationId),
  ]);
  const planKey = sub?.plan ?? "FREE";
  const plan = PLANS[planKey];
  const since = budget.periodStart;
  const [content, ideas] = await Promise.all([
    plan.finishedContentPerMonth === null ? 0 : finishedContentUsed(organizationId, since),
    plan.ideasPerMonth === null ? 0 : ideasUsed(organizationId, since),
  ]);

  return {
    planKey,
    planName: plan.name,
    mode: plan.mode,
    priceInrMonthly: plan.priceInrMonthly,
    periodStart: budget.periodStart,
    periodEnd: budget.periodEnd,
    finishedContent: meter(content, plan.finishedContentPerMonth),
    ideas: meter(ideas, plan.ideasPerMonth),
    premiumSeconds: meter(
      Math.round(budget.usedSeconds),
      plan.premiumSecondsPerMonth + Math.round(budget.purchasedSeconds),
    ),
    maxLanguages: plan.maxLanguages,
    historyDays: plan.historyDays,
    maxProfiles: plan.maxBrands,
  };
}

/**
 * Guards. Each returns immediately when the plan does not meter that resource, so a Business
 * organization takes exactly the code path it took before this file existed.
 */
export async function assertFinishedContent(organizationId: string) {
  const sub = await prisma.subscription.findUnique({ where: { organizationId } });
  const plan = PLANS[sub?.plan ?? "FREE"];
  if (plan.finishedContentPerMonth === null) return;
  const budget = await getPremiumBudget(organizationId);
  const used = await finishedContentUsed(organizationId, budget.periodStart);
  if (used >= plan.finishedContentPerMonth) {
    throw new ValidationError(
      `You have used all ${plan.finishedContentPerMonth} finished Reels on ${plan.name} this month. ` +
        `They reset on ${budget.periodEnd.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.`,
    );
  }
}

export async function assertIdeaQuota(organizationId: string) {
  const sub = await prisma.subscription.findUnique({ where: { organizationId } });
  const plan = PLANS[sub?.plan ?? "FREE"];
  if (plan.ideasPerMonth === null) return;
  const budget = await getPremiumBudget(organizationId);
  const used = await ideasUsed(organizationId, budget.periodStart);
  if (used >= plan.ideasPerMonth) {
    throw new ValidationError(
      `You have used all ${plan.ideasPerMonth} ideas on ${plan.name} this month.`,
    );
  }
}

/**
 * How many ideas may still be generated in this call. Returns null when unmetered.
 *
 * Used to trim a batch rather than reject it: asking for ten ideas with three left should
 * produce three, not an error telling the creator to ask again for a smaller number.
 */
export async function remainingIdeaAllowance(organizationId: string): Promise<number | null> {
  const sub = await prisma.subscription.findUnique({ where: { organizationId } });
  const plan = PLANS[sub?.plan ?? "FREE"];
  if (plan.ideasPerMonth === null) return null;
  const budget = await getPremiumBudget(organizationId);
  const used = await ideasUsed(organizationId, budget.periodStart);
  return Math.max(0, plan.ideasPerMonth - used);
}
