import { prisma, type Prisma } from "@growthos/db";
import { isClaimSafe } from "@growthos/shared";
import {
  computeSignals,
  deriveBrandInsights,
  scoreCandidate,
  type CandidateInput,
  type SignalStats,
} from "@growthos/analytics";

/**
 * Zeroes reach we never observed, keeping the outcomes we did.
 *
 * A mock-published post can still have produced a real enquiry through a real tracked click. The
 * invented part is only the platform reach, so that is the only part removed.
 */
function observedReachOnly<T extends { sourceClass: string; views: number }>(row: T): T {
  return isClaimSafe(row.sourceClass as never) ? row : { ...row, views: 0 };
}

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
        sourceClass: true,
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
    // Invented reach must not train what we recommend (§19). Leads, bookings and revenue on the
    // same post are real — they came from our own tracked clicks — so only the views are dropped.
    perf.map(observedReachOnly),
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
      views: observedReachOnly(p).views,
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
