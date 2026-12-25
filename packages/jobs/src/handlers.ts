import { prisma } from "@growthos/db";
import {
  runBrandExtraction,
  ingestTrends,
  scoreAllTrends,
  scoreTrendsForBrand,
  generateOpportunities,
  refreshCompetitorInsights,
  syncCompetitorPosts,
  generatePreview,
  generateFinal,
  localizeContent,
  processPublication,
  findDuePublications,
  syncPublicationMetrics,
  syncPerformanceRecord,
  syncBrandPerformance,
  recomputeLeadAttribution,
  refreshBrandInsights,
  sendOpportunityDigest,
  sweepMedia,
  renewSubscriptions,
  type ExtractionSource,
} from "@growthos/core";
import type { JobType } from "@growthos/shared";

export interface JobPayloads {
  BRAND_EXTRACTION: { brandId: string; sources: ExtractionSource[] };
  TREND_INGESTION: { organizationId?: string; industries?: string[] };
  TREND_SCORING: { brandId?: string; organizationId?: string };
  CONTENT_RECOMMENDATION: { brandId: string; limit?: number };
  COMPETITOR_ANALYSIS: { brandId: string };
  SCRIPT_GENERATION: { opportunityId: string; userId?: string };
  IMAGE_GENERATION: { contentItemId: string; userId?: string };
  VIDEO_GENERATION: { contentItemId: string; userId?: string };
  VIDEO_RENDER: { contentItemId: string; userId?: string };
  LOCALIZATION: {
    contentItemId: string;
    brandId: string;
    userId: string;
    language: string;
    region?: string;
    audience?: string;
  };
  PUBLISHING: { publicationId?: string };
  ANALYTICS_SYNC: { brandId?: string };
  LEAD_ATTRIBUTION: { leadId: string };
  REPORT_GENERATION: { brandId: string };
  WHATSAPP_DIGEST: { brandId: string; toNumber?: string };
  PERFORMANCE_DATASET_SYNC: { brandId?: string; publicationId?: string };
  MEDIA_CLEANUP: { dryRun?: boolean };
  BILLING_RENEWAL: Record<string, never>;
}

export type JobHandler<T extends JobType> = (
  payload: JobPayloads[T],
  ctx: { jobId: string; attempt: number },
) => Promise<unknown>;

async function renderFinal(payload: JobPayloads["VIDEO_RENDER"]) {
  const r = await generateFinal(payload.contentItemId, { userId: payload.userId });
  return { credits: r.credits, assets: r.assets.length };
}

export const handlers: { [K in JobType]: JobHandler<K> } = {
  BRAND_EXTRACTION: async (p) => {
    const r = await runBrandExtraction(p.brandId, p.sources);
    await scoreTrendsForBrand(p.brandId);
    return { completeness: r.brain.completeness, errors: r.errors, generation: r.generation };
  },
  TREND_INGESTION: async (p) =>
    ingestTrends({ organizationId: p.organizationId, industries: p.industries }),
  TREND_SCORING: async (p) => {
    if (p.brandId) return { scored: await scoreTrendsForBrand(p.brandId) };
    return { scored: await scoreAllTrends(p.organizationId) };
  },
  CONTENT_RECOMMENDATION: async (p) => {
    const created = await generateOpportunities(p.brandId, { limit: p.limit });
    return { created: created.length, ids: created.map((c) => c.id) };
  },
  COMPETITOR_ANALYSIS: async (p) => {
    const brand = await prisma.brand.findUniqueOrThrow({ where: { id: p.brandId } });
    const competitors = await prisma.competitor.findMany({ where: { brandId: p.brandId } });
    for (const c of competitors) await syncCompetitorPosts(c.id, brand.industry);
    return {
      competitors: competitors.length,
      insights: await refreshCompetitorInsights(p.brandId),
    };
  },
  SCRIPT_GENERATION: async (p) => {
    const r = await generatePreview(p.opportunityId, { userId: p.userId });
    return { contentItemId: r.item.id, versionId: r.version.id };
  },
  IMAGE_GENERATION: renderFinal,
  VIDEO_GENERATION: renderFinal,
  VIDEO_RENDER: renderFinal,
  LOCALIZATION: async (p) => {
    const v = await localizeContent(p.userId, p.brandId, p.contentItemId, {
      language: p.language,
      region: p.region,
      audience: p.audience,
    });
    return { versionId: v.id };
  },
  PUBLISHING: async (p) => {
    if (p.publicationId) {
      const pub = await processPublication(p.publicationId);
      if (pub.status === "PUBLISHED") {
        await syncPublicationMetrics(pub.id);
        await syncPerformanceRecord(pub.id);
      }
      return { status: pub.status, error: pub.lastError };
    }
    const due = await findDuePublications();
    const results = [];
    for (const d of due) {
      const pub = await processPublication(d.id);
      if (pub.status === "PUBLISHED") {
        await syncPublicationMetrics(pub.id);
        await syncPerformanceRecord(pub.id);
      }
      results.push({ id: pub.id, status: pub.status });
    }
    return { processed: results.length, results };
  },
  ANALYTICS_SYNC: async (p) => {
    const pubs = await prisma.publication.findMany({
      where: { status: "PUBLISHED", ...(p.brandId ? { contentItem: { brandId: p.brandId } } : {}) },
      select: { id: true, contentItem: { select: { brandId: true } } },
    });
    const brands = new Set<string>();
    for (const pub of pubs) {
      await syncPublicationMetrics(pub.id);
      await syncPerformanceRecord(pub.id);
      brands.add(pub.contentItem.brandId);
    }
    for (const b of brands) await refreshBrandInsights(b);
    return { synced: pubs.length, brands: brands.size };
  },
  LEAD_ATTRIBUTION: async (p) => {
    const lead = await recomputeLeadAttribution(p.leadId);
    return { firstTouch: lead.firstTouchContentId, lastTouch: lead.lastTouchContentId };
  },
  REPORT_GENERATION: async (p) => ({ insights: (await refreshBrandInsights(p.brandId)).length }),
  WHATSAPP_DIGEST: async (p) => {
    const m = await sendOpportunityDigest(p.brandId, p.toNumber);
    return { sent: Boolean(m), messageId: m?.id };
  },
  MEDIA_CLEANUP: async (p) => {
    const r = await sweepMedia({ dryRun: p.dryRun ?? false });
    return {
      scanned: r.scanned,
      deleted: r.deleted,
      bytesReclaimed: r.bytesReclaimed,
      dryRun: r.dryRun,
    };
  },
  BILLING_RENEWAL: async () => ({ renewed: await renewSubscriptions() }),
  PERFORMANCE_DATASET_SYNC: async (p) => {
    if (p.publicationId) return { record: (await syncPerformanceRecord(p.publicationId))?.id };
    if (p.brandId) return { synced: await syncBrandPerformance(p.brandId) };
    const brands = await prisma.brand.findMany({ select: { id: true } });
    let n = 0;
    for (const b of brands) n += await syncBrandPerformance(b.id);
    return { synced: n };
  },
};
