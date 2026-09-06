import { prisma, type Prisma } from "@growthos/db";
import {
  computeSignals,
  deriveBrandInsights,
  scoreCandidate,
  type CandidateInput,
  type SignalStats,
} from "@growthos/analytics";

export async function loadBrandSignals(brandId: string): Promise<SignalStats> {
  const [perf, decisions] = await Promise.all([
    prisma.contentPerformanceRecord.findMany({
      where: { brandId },
      select: {
        contentFormat: true,
        language: true,
        hookType: true,
        trendCategory: true,
        publishHourLocal: true,
        views: true,
        leads: true,
        conversions: true,
        revenue: true,
        generationCredits: true,
      },
    }),
    prisma.contentOpportunity.findMany({
      where: {
        brandId,
        status: { in: ["APPROVED", "REJECTED", "GENERATED", "SCHEDULED", "PUBLISHED"] },
      },
      select: {
        format: true,
        language: true,
        status: true,
        rejectionReason: true,
        trend: { select: { category: true } },
      },
    }),
  ]);
  return computeSignals(
    perf,
    decisions.map((d) => ({
      format: d.format,
      language: d.language,
      trendCategory: d.trend?.category ?? null,
      status: d.status === "REJECTED" ? "REJECTED" : "APPROVED",
      rejectionReason: d.rejectionReason,
    })),
  );
}

export async function rankCandidate(signals: SignalStats, c: CandidateInput) {
  return scoreCandidate(c, signals);
}

/** Recomputes and stores BrandInsights (used by dashboard + opportunity explanations). */
export async function refreshBrandInsights(brandId: string) {
  const [perf, decisions] = await Promise.all([
    prisma.contentPerformanceRecord.findMany({ where: { brandId } }),
    prisma.contentOpportunity.findMany({
      where: {
        brandId,
        status: { in: ["APPROVED", "REJECTED", "GENERATED", "SCHEDULED", "PUBLISHED"] },
      },
      include: { trend: { select: { category: true } } },
    }),
  ]);
  const drafts = deriveBrandInsights(
    perf.map((p) => ({
      contentFormat: p.contentFormat,
      language: p.language,
      hookType: p.hookType,
      trendCategory: p.trendCategory,
      publishHourLocal: p.publishHourLocal,
      views: p.views,
      leads: p.leads,
      conversions: p.conversions,
      revenue: p.revenue,
      generationCredits: p.generationCredits,
    })),
    decisions.map((d) => ({
      format: d.format,
      language: d.language,
      trendCategory: d.trend?.category ?? null,
      status: d.status === "REJECTED" ? "REJECTED" : "APPROVED",
      rejectionReason: d.rejectionReason,
    })),
  );
  await prisma.brandInsight.deleteMany({ where: { brandId } });
  if (drafts.length)
    await prisma.brandInsight.createMany({
      data: drafts.map((d) => ({
        brandId,
        kind: d.kind,
        title: d.title,
        explanation: d.explanation,
        dataPoints: d.dataPoints as Prisma.InputJsonValue,
        confidence: d.confidence,
        sampleSize: d.sampleSize,
      })),
    });
  return drafts;
}
