import { modeContext } from "./opportunity-mode";
import { remainingIdeaAllowance } from "./entitlements";
import { prisma, type OpportunityStatus, type Prisma, type RejectionReason } from "@growthos/db";
import { opportunityOutput } from "@growthos/ai";
import {
  NotFoundError,
  OPPORTUNITY_LIMITS,
  verticalRegistry,
  type AssetAvailability,
  type AssetType,
  type ContentFormat,
} from "@growthos/shared";
import { getRouter } from "./context";
import { routeCreative } from "./creative-router";
import { getPremiumBudget } from "./credits";
import { scoreCandidate } from "@growthos/analytics";
import { loadBrandSignals } from "./recommendation-service";
import { authorizeBrand } from "./tenancy";
import { scoreTrendsForBrand } from "./trends/service";
import { toInput } from "./brand-brain";

/** Content Opportunity Engine: trend×brand fit + historical recommendation signals + LLM concept. */
/** Reads the legacy salon asset-inventory JSON without depending on the salon schema. */
function legacyInventory(raw: unknown): {
  beforeAfter: number;
  serviceFootage: number;
  testimonials: number;
} {
  const o = (raw ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
  return {
    beforeAfter: n(o.beforeAfter),
    serviceFootage: n(o.serviceFootage),
    testimonials: n(o.testimonials),
  };
}

/** How many ideas are already waiting on a decision. The cap that silently returns nothing. */
export async function countOpenProposed(brandId: string): Promise<number> {
  return prisma.contentOpportunity.count({ where: { brandId, status: "PROPOSED" } });
}

export async function generateOpportunities(
  brandId: string,
  opts: { limit?: number; now?: Date; trendIds?: string[] } = {},
) {
  const brand = await prisma.brand.findUniqueOrThrow({
    where: { id: brandId },
    include: {
      brain: true,
      organization: { include: { subscription: true } },
      assets: { select: { kind: true, tags: true, assetType: true } },
    },
  });
  if (!brand.brain) throw new NotFoundError("Brand Brain missing");
  const open = await prisma.contentOpportunity.count({ where: { brandId, status: "PROPOSED" } });
  if (open >= OPPORTUNITY_LIMITS.maxOpenProposed) return [];
  await scoreTrendsForBrand(brandId);
  const signals = await loadBrandSignals(brandId);
  const usedTrendIds = (
    await prisma.contentOpportunity.findMany({
      where: { brandId, trendId: { not: null }, status: { not: "REJECTED" } },
      select: { trendId: true },
    })
  ).map((o) => o.trendId!);
  const rejected = await prisma.contentOpportunity.findMany({
    where: { brandId, status: "REJECTED", decidedAt: { gte: new Date(Date.now() - 30 * 864e5) } },
    select: { trendId: true },
  });
  const rejectedTrendIds = new Set(rejected.map((r) => r.trendId));
  const candidates = await prisma.trendBrandScore.findMany({
    where: {
      brandId,
      trend: {
        isActive: true,
        ...(opts.trendIds?.length
          ? { id: { in: opts.trendIds } }
          : {
              overallTrendScore: { gte: OPPORTUNITY_LIMITS.minTrendScore },
              id: { notIn: usedTrendIds },
            }),
      },
    },
    include: { trend: true },
    orderBy: { overall: "desc" },
    take: 30,
  });
  const brain = toInput(brand.brain);
  const plan = brand.organization.subscription?.plan ?? "FREE";
  const premiumBudget = await getPremiumBudget(brand.organizationId);
  const consent = await prisma.identityConsent.count({
    where: { brandId, faceConsent: true, commercialUseConsent: true, revokedAt: null },
  });
  // Asset availability is read from semantic asset types, which every vertical uses.
  // Proof assets (before/after, transformation) are counted separately because the creative
  // router treats them as the strongest evidence in any vertical that has them.
  const isProof = (a: { assetType: string | null; tags: string[] }) =>
    a.assetType === "BEFORE_AFTER" ||
    a.assetType === "TRANSFORMATION" ||
    a.tags.some((t) => /before|after|transformation/i.test(t));
  const proofAssets = brand.assets.filter((a) => a.kind === "IMAGE" && isProof(a)).length;
  // Legacy salon inventory counts are still honoured so existing brands lose no signal.
  const legacy = legacyInventory(brand.brain?.assetInventory);
  const assets: AssetAvailability = {
    brandVideos: brand.assets.filter((a) => a.kind === "VIDEO").length + legacy.serviceFootage,
    brandImages: Math.max(0, brand.assets.filter((a) => a.kind === "IMAGE").length - proofAssets),
    beforeAfterImages: proofAssets + legacy.beforeAfter,
    testimonialAssets:
      brand.assets.filter((a) => a.assetType === "TESTIMONIAL").length + legacy.testimonials,
    logo: brand.assets.some((a) => a.kind === "LOGO" || a.assetType === "LOGO"),
  };
  const availableAssetTypes = [
    ...new Set(brand.assets.map((a) => a.assetType).filter((t): t is string => Boolean(t))),
  ] as AssetType[];
  const vertical = verticalRegistry.get(brand.vertical);
  // Everything mode-specific is resolved once, here, into plain data. Downstream code reads
  // fields off `mode` rather than branching on the enum, which is what keeps a second product
  // from turning every function below into a fork.
  const mode = await modeContext(brand.id, brand.mode);
  const languages = brain.languages.length ? brain.languages : ["en"];
  const ranked = candidates
    .filter((c) => opts.trendIds?.length || !rejectedTrendIds.has(c.trendId))
    .map((c, i) => {
      const language =
        c.trend.language !== "en" && languages.includes(c.trend.language)
          ? c.trend.language
          : languages[i % languages.length]!;
      const objective =
        brain.contentObjectives[i % Math.max(1, brain.contentObjectives.length)] ?? "ENGAGEMENT";
      const routing = routeCreative({
        vertical: verticalRegistry.get(brand.vertical).key,
        availableAssetTypes: availableAssetTypes,
        trendFormat: c.trend.format,
        objective,
        confidence: c.overall / 100,
        commercialRelevance: c.commercialFit / 100,
        assets,
        plan,
        premiumSecondsRemaining: premiumBudget.remainingSeconds,
        hasIdentityConsent: consent > 0,
      });
      const score = scoreCandidate(
        {
          trendScore: c.trend.overallTrendScore,
          brandRelevance: c.overall,
          format: routing.format,
          language,
          trendCategory: c.trend.category,
          industry: brand.industry,
        },
        signals,
      );
      return { c, language, objective, routing, score };
    })
    .sort((a, b) => b.score.score - a.score.score)
    .slice(0, opts.limit ?? OPPORTUNITY_LIMITS.perRunPerBrand);

  // Metered plans get the ideas they have left, not an error telling them to ask for fewer.
  const allowance = await remainingIdeaAllowance(brand.organizationId);
  const batch = allowance === null ? ranked : ranked.slice(0, allowance);

  const created = [];
  for (const [index, r] of batch.entries()) {
    const llm = await getRouter().runLLM({
      task: "opportunity_generate",
      input: {
        brain,
        trend: {
          title: r.c.trend.title,
          hook: r.c.trend.hook,
          format: r.routing.format,
          category: r.c.trend.category,
          region: r.c.trend.region,
          trendStatus: r.c.trend.trendStatus,
        },
        language: r.language,
        objective: r.objective,
        format: r.routing.format,
        performanceHints: [r.score.explanation],
      },
      system: mode.systemPrompt,
      prompt: JSON.stringify({
        brand: {
          name: brain.brandName,
          industry: brain.industry,
          products: brain.products.slice(0, 5),
          audiences: brain.targetAudiences,
          voice: brain.brandVoice,
          ctas: brain.ctas,
          location: brain.location,
          bannedWords: brain.bannedWords,
        },
        trend: {
          title: r.c.trend.title,
          hook: r.c.trend.hook,
          description: r.c.trend.description,
          format: r.c.trend.format,
          status: r.c.trend.trendStatus,
          region: r.c.trend.region,
        },
        language: r.language,
        objective: r.objective,
        format: r.routing.format,
      }),
      schema: opportunityOutput,
      ctx: { organizationId: brand.organizationId, brandId },
    });
    const opp = await prisma.contentOpportunity.create({
      data: {
        brandId,
        trendId: r.c.trendId,
        title: llm.data.title.slice(0, 160),
        reason: llm.data.reason,
        hook: llm.data.hook,
        concept: llm.data.concept,
        format: r.routing.format,
        targetAudience: llm.data.targetAudience,
        language: r.language,
        cta: llm.data.cta,
        objective: r.objective,
        confidence: r.score.confidence,
        commercialRelevance: Math.round(r.c.commercialFit) / 100,
        estimatedCredits: r.routing.estimatedCredits,
        ctaType: mode.isCreator ? null : (vertical.ctas[0] ?? null),
        contentPillarId: mode.pillarFor(index),
        destination: mode.destinationFor(index),
        scoreBreakdown: {
          recommendation: r.score.breakdown,
          recommendationScore: r.score.score,
          trendScore: r.c.trend.overallTrendScore,
          brandFit: {
            niche: r.c.nicheRelevance,
            regional: r.c.regionalRelevance,
            commercial: r.c.commercialFit,
            overall: r.c.overall,
            reasons: r.c.reasons,
          },
          routing: r.routing.reasons,
          reelPlan: r.routing.reelPlan
            ? {
                premiumSeconds: r.routing.reelPlan.premiumSeconds,
                totalDurationSec: r.routing.reelPlan.totalDurationSec,
                segments: r.routing.reelPlan.segments.map((seg) => ({
                  role: seg.role,
                  source: seg.chosenSource,
                  durationSec: seg.durationSec,
                  premiumSeconds: seg.premiumSeconds,
                  reason: seg.reason,
                })),
              }
            : null,
          premiumSeconds: r.routing.premiumSeconds,
          usesBrandHistory: r.score.usesBrandHistory,
        },
        explanation: mode.explain(r.score.explanation, {
          pillarId: mode.pillarFor(index),
          usesOwnFootage: r.routing.reelPlan
            ? r.routing.reelPlan.segments.some((seg) => seg.chosenSource === "BRAND_VIDEO")
            : false,
          trendStatus: r.c.trend.trendStatus,
          usesBrandHistory: r.score.usesBrandHistory,
        }),
      },
    });
    created.push(opp);
  }
  return created;
}

export async function listOpportunities(
  userId: string,
  brandId: string,
  status?: OpportunityStatus | OpportunityStatus[],
) {
  await authorizeBrand(userId, brandId, "opportunity:read");
  const rows = await prisma.contentOpportunity.findMany({
    where: {
      brandId,
      ...(status ? { status: Array.isArray(status) ? { in: status } : status } : {}),
    },
    include: {
      trend: {
        select: {
          id: true,
          title: true,
          trendStatus: true,
          overallTrendScore: true,
          sourcePlatform: true,
          region: true,
          category: true,
          thumbnailUrl: true,
          sourceCreator: true,
          hook: true,
        },
      },
      contentItems: { select: { id: true, status: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });

  // Resolve the pillar to its name here rather than in the page, so every surface that lists
  // ideas gets the same label without each one learning about ContentPillar.
  const pillarIds = [
    ...new Set(rows.map((r) => r.contentPillarId).filter((x): x is string => !!x)),
  ];
  if (!pillarIds.length) return rows.map((r) => ({ ...r, contentPillarName: null }));
  const pillars = await prisma.contentPillar.findMany({
    where: { id: { in: pillarIds } },
    select: { id: true, name: true },
  });
  const byId = new Map(pillars.map((p) => [p.id, p.name]));
  return rows.map((r) => ({
    ...r,
    contentPillarName: r.contentPillarId ? (byId.get(r.contentPillarId) ?? null) : null,
  }));
}

export interface DecisionInput {
  decision: "APPROVE" | "REJECT" | "EDIT" | "SAVE";
  rejectionReason?: RejectionReason;
  note?: string;
  edits?: {
    hook?: string;
    concept?: string;
    format?: ContentFormat;
    language?: string;
    cta?: string;
  };
}

/** Swipe decision. Stores rejection reasons for the learning loop. Approval triggers preview generation by the caller (job). */
export async function decideOpportunity(
  userId: string,
  brandId: string,
  opportunityId: string,
  input: DecisionInput,
) {
  await authorizeBrand(userId, brandId, "opportunity:decide");
  const opp = await prisma.contentOpportunity.findFirst({ where: { id: opportunityId, brandId } });
  if (!opp) throw new NotFoundError("Opportunity not found");
  const statusMap: Record<DecisionInput["decision"], OpportunityStatus> = {
    APPROVE: "APPROVED",
    REJECT: "REJECTED",
    EDIT: "EDIT_REQUESTED",
    SAVE: "SAVED",
  };
  const data: Prisma.ContentOpportunityUncheckedUpdateManyInput = {
    status: statusMap[input.decision],
    decidedAt: new Date(),
    decidedById: userId,
    decisionNote: input.note ?? null,
    rejectionReason: input.decision === "REJECT" ? (input.rejectionReason ?? "OTHER") : null,
  };
  if (input.edits) {
    if (input.edits.hook) data.hook = input.edits.hook;
    if (input.edits.concept) data.concept = input.edits.concept;
    if (input.edits.format) data.format = input.edits.format;
    if (input.edits.language) data.language = input.edits.language;
    if (input.edits.cta) data.cta = input.edits.cta;
    if (input.decision === "EDIT") data.status = "APPROVED"; // edited + approved in one step
  }
  // Once generation has started the decision is final: a repeated Approve leaves the row alone, so
  // the caller queues nothing. Two taps that both arrive before it starts are settled by the claim
  // in generatePreview.
  await prisma.contentOpportunity.updateMany({
    where: {
      id: opportunityId,
      status: { notIn: ["GENERATING", "GENERATED", "SCHEDULED", "PUBLISHED"] },
    },
    data,
  });
  return prisma.contentOpportunity.findUniqueOrThrow({
    where: { id: opportunityId },
    include: { trend: true },
  });
}

export async function createManualOpportunity(
  userId: string,
  brandId: string,
  input: {
    title: string;
    hook: string;
    concept: string;
    format: ContentFormat;
    language: string;
    cta: string;
    objective?: string;
    targetAudience?: string;
  },
) {
  await authorizeBrand(userId, brandId, "content:create");
  return prisma.contentOpportunity.create({
    data: {
      brandId,
      ...input,
      objective: input.objective ?? "ENGAGEMENT",
      targetAudience: input.targetAudience ?? "",
      reason: "Created manually",
      source: "MANUAL",
      status: "APPROVED",
      decidedAt: new Date(),
      decidedById: userId,
      confidence: 0.5,
      commercialRelevance: 0.5,
      estimatedCredits: 4,
    },
  });
}
