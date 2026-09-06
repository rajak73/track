import { prisma } from "@growthos/db";
import { FalVideoLiveProvider, readFalVideoConfig } from "@growthos/ai";
import {
  CONTENT_FORMAT_META,
  PLANS,
  USD_TO_INR,
  round,
  type ContentFormat,
} from "@growthos/shared";
import { getCreditBalance, getPremiumBudget } from "./credits";
import { authorizeBrand } from "./tenancy";

/**
 * Pre-flight estimate shown before any premium spend (BRD §4).
 *
 * Every gate is checked here and reported together, so the owner sees exactly why a render
 * is or is not allowed rather than hitting an error mid-generation.
 */
export interface PremiumRenderEstimate {
  contentItemId: string;
  format: ContentFormat;
  premiumSeconds: number;
  provider: string;
  model: string;
  /** True when a live provider will actually be called. */
  live: boolean;
  estimatedPremiumCostUsd: number;
  estimatedPremiumCostInr: number;
  baseCredits: number;
  premiumCredits: number;
  totalCredits: number;
  creditBalance: number;
  premiumSecondsRemaining: number;
  planKey: string;
  allowed: boolean;
  blockers: string[];
  notes: string[];
}

export async function estimatePremiumRender(
  userId: string,
  brandId: string,
  contentItemId: string,
): Promise<PremiumRenderEstimate> {
  const ctx = await authorizeBrand(userId, brandId, "content:read");
  const item = await prisma.contentItem.findFirstOrThrow({
    where: { id: contentItemId, brandId },
    include: { currentVersion: true },
  });
  const version = item.currentVersion;
  const format = item.format as ContentFormat;
  const meta = CONTENT_FORMAT_META[format]!;
  const storedPlan = (version?.reelPlan ?? null) as { premiumSeconds?: number } | null;
  const premiumSeconds = round(
    Math.max(0, Number(storedPlan?.premiumSeconds ?? version?.premiumSeconds ?? 0)),
    2,
  );

  const [budget, balance] = await Promise.all([
    getPremiumBudget(ctx.organizationId),
    getCreditBalance(ctx.organizationId),
  ]);
  const config = readFalVideoConfig();
  const provider = config ? new FalVideoLiveProvider(config) : null;
  const live = Boolean(provider?.isAvailable()) && premiumSeconds > 0;

  const blockers: string[] = [];
  const notes: string[] = [];
  let estimatedUsd = 0;
  let providerName = "mock";
  let modelName = "mock-video";

  if (premiumSeconds > 0 && provider) {
    const est = provider.estimate(premiumSeconds);
    estimatedUsd = est.costUsd;
    providerName = "fal";
    modelName = est.model;
    if (!est.withinLimits && est.reason) blockers.push(est.reason);
  } else if (premiumSeconds > 0) {
    notes.push(
      "FAL_KEY is not configured, so premium segments render deterministically. This is not real generated footage.",
    );
  }

  const premiumCredits = Math.ceil(premiumSeconds * 4);
  const totalCredits = meta.baseCredits + premiumCredits;
  if (balance < totalCredits)
    blockers.push(`Needs ${totalCredits} credits but only ${balance} remain.`);
  if (premiumSeconds > budget.remainingSeconds) {
    blockers.push(
      `Needs ${premiumSeconds}s of premium footage but only ${budget.remainingSeconds}s remain on the ${PLANS[budget.planKey].name} plan this period.`,
    );
  }
  if (!version) blockers.push("Generate a preview before rendering.");

  return {
    contentItemId,
    format,
    premiumSeconds,
    provider: providerName,
    model: modelName,
    live,
    estimatedPremiumCostUsd: estimatedUsd,
    estimatedPremiumCostInr: round(estimatedUsd * USD_TO_INR, 2),
    baseCredits: meta.baseCredits,
    premiumCredits,
    totalCredits,
    creditBalance: balance,
    premiumSecondsRemaining: budget.remainingSeconds,
    planKey: budget.planKey,
    allowed: blockers.length === 0,
    blockers,
    notes,
  };
}
