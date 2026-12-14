import { prisma, type CreditReason, type Prisma } from "@growthos/db";
import {
  AppError,
  CREDIT_PACKS,
  InsufficientCreditsError,
  PLANS,
  type PlanKey,
} from "@growthos/shared";

type Client = Prisma.TransactionClient | typeof prisma;

export async function getCreditBalance(
  organizationId: string,
  db: Client = prisma,
): Promise<number> {
  const last = await db.creditLedgerEntry.findFirst({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    select: { balanceAfter: true },
  });
  return last?.balanceAfter ?? 0;
}

async function appendEntry(
  db: Client,
  input: {
    organizationId: string;
    delta: number;
    reason: CreditReason;
    description?: string;
    generationId?: string;
    contentItemId?: string;
    referenceKey?: string;
  },
) {
  if (input.referenceKey) {
    const dup = await db.creditLedgerEntry.findUnique({
      where: { referenceKey: input.referenceKey },
    });
    if (dup) return dup;
  }
  const balance = await getCreditBalance(input.organizationId, db);
  const balanceAfter = balance + input.delta;
  if (balanceAfter < 0) throw new InsufficientCreditsError(-input.delta, balance);
  return db.creditLedgerEntry.create({ data: { ...input, balanceAfter } });
}

/** Consume credits atomically (row-level serialisation via advisory lock on the org). */
export async function consumeCredits(input: {
  organizationId: string;
  credits: number;
  description: string;
  generationId?: string;
  contentItemId?: string;
  referenceKey?: string;
}) {
  if (input.credits <= 0) return null;
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.organizationId}))`;
    return appendEntry(tx, {
      organizationId: input.organizationId,
      delta: -input.credits,
      reason: "CONSUMPTION",
      description: input.description,
      generationId: input.generationId,
      contentItemId: input.contentItemId,
      referenceKey: input.referenceKey,
    });
  });
}

export interface GrantCreditsInput {
  organizationId: string;
  credits: number;
  reason: "PLAN_GRANT" | "PURCHASE" | "ADJUSTMENT" | "REFUND";
  description: string;
  referenceKey?: string;
  contentItemId?: string;
}

/** Grant inside a caller's transaction, so the grant commits or rolls back with the caller. */
export async function grantCreditsInTransaction(
  tx: Prisma.TransactionClient,
  input: GrantCreditsInput,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.organizationId}))`;
  return appendEntry(tx, {
    organizationId: input.organizationId,
    delta: input.credits,
    reason: input.reason,
    description: input.description,
    referenceKey: input.referenceKey,
    contentItemId: input.contentItemId,
  });
}

export async function grantCredits(input: GrantCreditsInput) {
  return prisma.$transaction((tx) => grantCreditsInTransaction(tx, input));
}

export async function assertCredits(organizationId: string, required: number) {
  const balance = await getCreditBalance(organizationId);
  if (balance < required) throw new InsufficientCreditsError(required, balance);
  return balance;
}

export async function getCreditLedger(organizationId: string, limit = 50) {
  return prisma.creditLedgerEntry.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

/** Monthly renewal: grant plan credits once per period (idempotent by period key). */
export async function renewPlanCredits(organizationId: string) {
  const sub = await prisma.subscription.findUnique({ where: { organizationId } });
  if (!sub) return null;
  const plan = PLANS[sub.plan];
  const key = `grant:${organizationId}:${sub.currentPeriodStart.toISOString().slice(0, 10)}`;
  return grantCredits({
    organizationId,
    credits: plan.creditsPerMonth,
    reason: "PLAN_GRANT",
    description: `${plan.name} plan credits`,
    referenceKey: key,
  });
}

export async function generativeVideoUsedThisPeriod(organizationId: string): Promise<number> {
  const sub = await prisma.subscription.findUnique({ where: { organizationId } });
  const since = sub?.currentPeriodStart ?? new Date(Date.now() - 30 * 864e5);
  return prisma.generation.count({
    where: {
      organizationId,
      kind: "VIDEO",
      status: "SUCCESS",
      createdAt: { gte: since },
      NOT: { provider: "mock" },
    },
  });
}

/**
 * Premium generative footage budget (BRD RULE-03 / §9.3). Premium seconds are metered
 * separately from credits because seconds — not tokens — are the scarce resource in the
 * hybrid Reel architecture. Consumption is recorded on the ContentVersion that rendered it.
 */
export interface PremiumBudget {
  /** This period's allowance. Resets with the billing period. */
  planSeconds: number;
  /** Seconds bought in credit packs, ever. Paid for outright, so they never expire. */
  purchasedSeconds: number;
  /** Plan allowance consumed this period. */
  usedSeconds: number;
  /** Purchased seconds consumed, ever. */
  purchasedUsedSeconds: number;
  remainingSeconds: number;
  periodStart: Date;
  periodEnd: Date;
  planKey: PlanKey;
}

const round2 = (n: number) => Number(n.toFixed(2));

/**
 * What is left to render premium footage with.
 *
 * Two pots, and the difference between them matters (§34). The plan allowance is a monthly
 * entitlement and resets. Credit-pack seconds were bought with money — the credits from the same
 * pack go into a ledger and last, and the seconds must too. They used to be counted as "packs paid
 * for since currentPeriodStart", so a plan change, which resets that date, silently destroyed
 * seconds the customer had already paid for.
 *
 * The plan allowance is spent first, so an owner who never exceeds it keeps her purchased seconds
 * for the month she actually needs them.
 */
export async function getPremiumBudget(organizationId: string): Promise<PremiumBudget> {
  const [sub, org] = await Promise.all([
    prisma.subscription.findUnique({ where: { organizationId } }),
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { premiumSecondsPurchasedUsed: true },
    }),
  ]);
  const planKey = sub?.plan ?? "FREE";
  const plan = PLANS[planKey];
  const periodStart = sub?.currentPeriodStart ?? new Date(Date.now() - 30 * 864e5);
  const periodEnd = sub?.currentPeriodEnd ?? new Date(Date.now() + 30 * 864e5);
  const planSeconds = sub?.premiumSecondsPerPeriod ?? plan.premiumSecondsPerMonth;

  const purchases = await prisma.paymentOrder.findMany({
    where: { organizationId, kind: "CREDIT_PACK", status: "PAID" },
  });
  const purchasedSeconds = purchases.reduce(
    (a, o) => a + (CREDIT_PACKS.find((p) => p.key === o.itemKey)?.premiumSeconds ?? 0),
    0,
  );
  const purchasedUsedSeconds = round2(org?.premiumSecondsPurchasedUsed ?? 0);

  // Plan-allowance consumption is metered off the FINAL versions rendered this period. Only the
  // portion covered by the allowance counts here; the overflow was billed to the purchased pot
  // when it happened and is already in `purchasedUsedSeconds`.
  const used = await prisma.contentVersion.aggregate({
    where: {
      contentItem: { brand: { organizationId } },
      stage: "FINAL",
      createdAt: { gte: periodStart },
    },
    _sum: { premiumSeconds: true },
  });
  const usedSeconds = round2(Math.min(used._sum.premiumSeconds ?? 0, planSeconds));

  const planRemaining = Math.max(0, planSeconds - usedSeconds);
  const purchasedRemaining = Math.max(0, purchasedSeconds - purchasedUsedSeconds);
  return {
    planSeconds,
    purchasedSeconds,
    usedSeconds,
    purchasedUsedSeconds,
    remainingSeconds: round2(planRemaining + purchasedRemaining),
    periodStart,
    periodEnd,
    planKey,
  };
}

/**
 * Records that a render actually used premium seconds.
 *
 * The plan allowance is drawn down first — it is metered from the rendered versions themselves, so
 * nothing has to be written for it. Anything beyond the allowance comes out of what she bought,
 * and that has to be persisted, because paid-for seconds must not come back next month.
 */
export async function recordPremiumSecondsUsed(
  organizationId: string,
  seconds: number,
): Promise<void> {
  if (seconds <= 0) return;
  // Read BEFORE the render is written as FINAL, so `usedSeconds` is the allowance spent so far
  // this period and the subtraction below is what is left of it.
  const budget = await getPremiumBudget(organizationId);
  const allowanceLeft = Math.max(0, budget.planSeconds - budget.usedSeconds);
  const drawn = round2(Math.max(0, seconds - allowanceLeft));
  if (drawn <= 0) return;
  await prisma.organization.update({
    where: { id: organizationId },
    data: { premiumSecondsPurchasedUsed: { increment: drawn } },
  });
}

/** Throws when a render would exceed the organization's premium-second ceiling. */
export async function assertPremiumSeconds(
  organizationId: string,
  required: number,
): Promise<PremiumBudget> {
  const budget = await getPremiumBudget(organizationId);
  if (required > budget.remainingSeconds) {
    throw new AppError(
      `This render needs ${required}s of premium footage but only ${budget.remainingSeconds}s remain on the ${PLANS[budget.planKey].name} plan this period.`,
      {
        status: 402,
        code: "PREMIUM_SECONDS_EXHAUSTED",
        details: { required, remaining: budget.remainingSeconds, planKey: budget.planKey },
      },
    );
  }
  return budget;
}
