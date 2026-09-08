import { prisma } from "@growthos/db";
import { AppError, USD_TO_INR, currentEnvironment, round } from "@growthos/shared";
import { readFalVideoConfig } from "@growthos/ai";

/**
 * Provider spend guards (production activation §17).
 *
 * Credits protect the customer's wallet. These protect ours: a retry storm, a runaway loop or
 * a mispriced model must not be able to spend real money at machine speed. Limits are cheap to
 * check (one aggregate per window) and deliberately strict outside production.
 */

export interface SpendLimits {
  /** Whole platform, rolling 24 hours. */
  maxDailyUsd: number;
  /** One brand, current calendar month. */
  maxMonthlyBrandUsd: number;
  /** One organization, current calendar month. */
  maxMonthlyOrgUsd: number;
}

function envNumber(key: string, fallback: number): number {
  const raw = process.env[key];
  const n = raw === undefined || raw.trim() === "" ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/**
 * Development and staging get small caps on purpose: the blast radius of a bug there should be
 * a few dollars, not a few hundred.
 */
export function spendLimits(env: NodeJS.ProcessEnv = process.env): SpendLimits {
  // Asked of the environment model, not of APP_ENV directly: a production deployment that sets
  // only NODE_ENV used to fall through to the $5/day development cap, which would stop a pilot's
  // generation on its first day.
  const isProd = currentEnvironment(env) === "production";
  return {
    maxDailyUsd: envNumber("MAX_DAILY_PROVIDER_COST_USD", isProd ? 50 : 5),
    maxMonthlyBrandUsd: envNumber("MAX_MONTHLY_BRAND_PROVIDER_COST_USD", isProd ? 40 : 5),
    maxMonthlyOrgUsd: envNumber("MAX_MONTHLY_ORG_PROVIDER_COST_USD", isProd ? 200 : 10),
  };
}

export interface SpendLimitDetails {
  scope: string;
  spentUsd: number;
  limitUsd: number;
  wouldSpendUsd: number;
}

export class SpendLimitExceededError extends AppError {
  constructor(message: string, details: SpendLimitDetails) {
    super(message, { status: 429, code: "SPEND_LIMIT_EXCEEDED", details });
    this.name = "SpendLimitExceededError";
  }
}

async function sumCost(where: Record<string, unknown>): Promise<number> {
  const agg = await prisma.generation.aggregate({ _sum: { costUsd: true }, where });
  return agg._sum.costUsd ?? 0;
}

export interface SpendSnapshot {
  dailyUsd: number;
  monthlyOrgUsd: number;
  monthlyBrandUsd: number;
  limits: SpendLimits;
}

export async function getSpendSnapshot(
  organizationId?: string | null,
  brandId?: string | null,
  now = new Date(),
): Promise<SpendSnapshot> {
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [dailyUsd, monthlyOrgUsd, monthlyBrandUsd] = await Promise.all([
    sumCost({ createdAt: { gte: dayAgo } }),
    organizationId
      ? sumCost({ organizationId, createdAt: { gte: monthStart } })
      : Promise.resolve(0),
    brandId ? sumCost({ brandId, createdAt: { gte: monthStart } }) : Promise.resolve(0),
  ]);
  return { dailyUsd, monthlyOrgUsd, monthlyBrandUsd, limits: spendLimits() };
}

/**
 * Called before any spend that could be real. Throws with the numbers an operator needs,
 * in both currencies, rather than a bare "limit exceeded".
 */
export async function assertWithinSpendLimits(input: {
  organizationId?: string | null;
  brandId?: string | null;
  estimatedUsd: number;
  now?: Date;
}): Promise<SpendSnapshot> {
  const snapshot = await getSpendSnapshot(input.organizationId, input.brandId, input.now);
  const { limits } = snapshot;
  const checks: { scope: string; spent: number; limit: number }[] = [
    { scope: "platform today", spent: snapshot.dailyUsd, limit: limits.maxDailyUsd },
    {
      scope: "this brand this month",
      spent: snapshot.monthlyBrandUsd,
      limit: limits.maxMonthlyBrandUsd,
    },
    {
      scope: "this organization this month",
      spent: snapshot.monthlyOrgUsd,
      limit: limits.maxMonthlyOrgUsd,
    },
  ];
  for (const c of checks) {
    if (c.spent + input.estimatedUsd > c.limit) {
      throw new SpendLimitExceededError(
        `Provider spend limit reached for ${c.scope}: $${round(c.spent, 2)} spent (₹${round(c.spent * USD_TO_INR, 0)}), limit $${c.limit}. This request would add $${round(input.estimatedUsd, 4)}.`,
        {
          scope: c.scope,
          spentUsd: round(c.spent, 4),
          limitUsd: c.limit,
          wouldSpendUsd: round(input.estimatedUsd, 4),
        },
      );
    }
  }
  return snapshot;
}

/**
 * What a render is likely to cost in provider money, before it runs.
 *
 * With no video key configured the premium segment renders deterministically and costs
 * nothing, so the estimate is honestly zero rather than a hypothetical.
 */
export function estimatePremiumCostUsd(premiumSeconds: number): number {
  if (premiumSeconds <= 0) return 0;
  const config = readFalVideoConfig();
  if (!config) return 0;
  return round(premiumSeconds * config.costPerSecondUsd, 4);
}
