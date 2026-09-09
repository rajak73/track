import { prisma } from "@growthos/db";
import { TZDate } from "@date-fns/tz";
import { classifyHook } from "@growthos/analytics";
import { refreshBrandInsights } from "./recommendation-service";

/**
 * Builds/updates the proprietary ContentPerformanceRecord for a publication: full lineage
 * (trend → brand → hook → format → model → publish time → metrics → leads → revenue).
 */
export async function syncPerformanceRecord(publicationId: string) {
  const pub = await prisma.publication.findUniqueOrThrow({
    where: { id: publicationId },
    include: {
      metrics: { orderBy: { capturedAt: "desc" }, take: 1 },
      contentItem: {
        include: {
          currentVersion: true,
          brand: true,
          opportunity: { include: { trend: true } },
          generations: {
            where: { kind: "LLM", status: "SUCCESS" },
            orderBy: { createdAt: "asc" },
            take: 1,
          },
        },
      },
    },
  });
  if (pub.status !== "PUBLISHED" || !pub.publishedAt) return null;
  const item = pub.contentItem;
  const version = item.currentVersion;
  const trend = item.opportunity?.trend;
  const local = new TZDate(pub.publishedAt, item.brand.timezone);
  const m = pub.metrics[0];
  // Which offering and conversion type this content actually produced, for the dataset.
  const convRows = await prisma.conversion.findMany({
    where: { contentItemId: item.id },
    select: { type: true, offeringName: true, offeringId: true },
    orderBy: { occurredAt: "desc" },
    take: 1,
  });
  const conversionType = convRows[0]?.type ?? null;
  const offeringName = convRows[0]?.offeringName ?? null;
  const offeringCategory = convRows[0]?.offeringId
    ? ((
        await prisma.offering.findUnique({
          where: { id: convRows[0].offeringId },
          select: { category: true },
        })
      )?.category ?? null)
    : null;

  // Creator counterpart to offeringName: which pillar this post was made under.
  const pillarName = item.opportunity?.contentPillarId
    ? ((
        await prisma.contentPillar.findUnique({
          where: { id: item.opportunity.contentPillarId },
          select: { name: true },
        })
      )?.name ?? null)
    : null;

  const [leads, qualified, conversions, revenue] = await Promise.all([
    prisma.lead.count({ where: { brandId: item.brandId, lastTouchContentId: item.id } }),
    prisma.lead.count({
      where: {
        brandId: item.brandId,
        lastTouchContentId: item.id,
        status: { in: ["QUALIFIED", "CONVERTED"] },
      },
    }),
    prisma.conversion.count({ where: { contentItemId: item.id } }),
    prisma.revenueEvent.aggregate({ where: { contentItemId: item.id }, _sum: { amount: true } }),
  ]);
  const data = {
    brandId: item.brandId,
    contentItemId: item.id,
    organizationId: item.brand.organizationId,
    trendId: trend?.id ?? null,
    trendCategory: trend?.category ?? null,
    trendFormat: trend?.format ?? null,
    trendStatusAtPost: trend?.trendStatus ?? null,
    trendScoreAtPost: trend?.overallTrendScore ?? null,
    industry: item.brand.industry,
    // Vertical dimension of the long-term dataset (BRD §14): vertical × city × language × ...
    vertical: item.brand.vertical,
    audience: item.opportunity?.targetAudience ?? null,
    ctaType: item.ctaType ?? item.opportunity?.ctaType ?? null,
    region: item.brand.region,
    city: item.brand.city,
    language: version?.language ?? item.language,
    hook: version?.hook ?? "",
    hookType: version?.hook ? classifyHook(version.hook) : null,
    script: (version?.script ?? []) as object,
    contentFormat: item.format,
    templateKey: version?.templateKey ?? null,
    offeringName: offeringName,
    offeringCategory: offeringCategory,
    conversionType: conversionType,
    aiProvider: item.generations[0]?.provider ?? null,
    aiModel: item.generations[0]?.model ?? null,
    platform: pub.platform,
    publishedAt: pub.publishedAt,
    publishHourLocal: local.getHours(),
    publishWeekday: local.getDay(),
    objective: item.objective,
    // Carry the reach provenance forward. Without it the aggregate layer cannot tell invented
    // views from observed ones, which is how fabricated reach reached the dashboard (§18).
    sourceClass: m?.sourceClass ?? "MOCK",
    views: m?.views ?? 0,
    watchTimeSec: m?.watchTimeSec ?? 0,
    likes: m?.likes ?? 0,
    comments: m?.comments ?? 0,
    shares: m?.shares ?? 0,
    saves: m?.saves ?? 0,
    profileVisits: m?.profileVisits ?? 0,
    // Audience growth. Business rows leave these at zero, which is honest: nothing in Business
    // Mode measures followers, so a zero here means "not measured", not "none gained".
    followersGained: m?.followsGained ?? 0,
    subscribersGained: m?.subscribersGained ?? 0,
    contentPillar: pillarName,
    linkClicks: m?.linkClicks ?? 0,
    whatsappClicks: m?.whatsappClicks ?? 0,
    leads,
    qualifiedLeads: qualified,
    conversions,
    revenue: Number(revenue._sum.amount ?? 0),
    generationCredits: item.generationCredits,
    generationCostUsd: item.generationCostUsd,
    approvalStatus: item.opportunity?.status ?? null,
    rejectionReason: item.opportunity?.rejectionReason ?? null,
  };
  return prisma.contentPerformanceRecord.upsert({
    where: { publicationId },
    update: data,
    create: { publicationId, ...data },
  });
}

/** Refreshes performance records for every publication of one content item. */
export async function syncContentPerformance(contentItemId: string) {
  const pubs = await prisma.publication.findMany({
    where: { contentItemId, status: "PUBLISHED" },
    select: { id: true },
  });
  for (const p of pubs) await syncPerformanceRecord(p.id);
  return pubs.length;
}

export async function syncBrandPerformance(brandId: string) {
  const pubs = await prisma.publication.findMany({
    where: { status: "PUBLISHED", contentItem: { brandId } },
    select: { id: true },
  });
  for (const p of pubs) await syncPerformanceRecord(p.id);
  await refreshBrandInsights(brandId);
  return pubs.length;
}
