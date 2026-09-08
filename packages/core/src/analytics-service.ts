import { isClaimSafe } from "@growthos/shared";
import { prisma, type Prisma } from "@growthos/db";
import { computeRoi } from "@growthos/analytics";
import { CREDIT_TO_INR, round } from "@growthos/shared";
import { authorizeBrand } from "./tenancy";

export interface AnalyticsFilters {
  from?: Date;
  to?: Date;
  platform?: "INSTAGRAM" | "YOUTUBE";
  language?: string;
  format?: string;
}

export async function getBrandDashboard(
  userId: string,
  brandId: string,
  filters: AnalyticsFilters = {},
) {
  await authorizeBrand(userId, brandId, "analytics:read");
  const from = filters.from ?? new Date(Date.now() - 30 * 864e5);
  const to = filters.to ?? new Date();
  const range = { gte: from, lte: to };
  const perfWhere: Prisma.ContentPerformanceRecordWhereInput = {
    brandId,
    publishedAt: range,
    ...(filters.platform ? { platform: filters.platform } : {}),
    ...(filters.language ? { language: filters.language } : {}),
    ...(filters.format ? { contentFormat: filters.format } : {}),
  };
  const [
    perf,
    created,
    approvedOpps,
    decided,
    leads,
    qualified,
    conversions,
    revenue,
    attributedRevenue,
    credits,
    insights,
    leadTrend,
  ] = await Promise.all([
    prisma.contentPerformanceRecord.findMany({
      where: perfWhere,
      include: { contentItem: { select: { id: true, title: true } } },
    }),
    prisma.contentItem.count({
      where: {
        brandId,
        createdAt: range,
        ...(filters.format ? { format: filters.format } : {}),
        ...(filters.language ? { language: filters.language } : {}),
      },
    }),
    prisma.contentOpportunity.count({
      where: {
        brandId,
        decidedAt: range,
        status: { in: ["APPROVED", "GENERATING", "GENERATED", "SCHEDULED", "PUBLISHED"] },
      },
    }),
    prisma.contentOpportunity.count({
      where: {
        brandId,
        decidedAt: range,
        status: {
          in: ["APPROVED", "GENERATING", "GENERATED", "SCHEDULED", "PUBLISHED", "REJECTED"],
        },
      },
    }),
    prisma.lead.count({ where: { brandId, createdAt: range } }),
    prisma.lead.count({
      where: { brandId, createdAt: range, status: { in: ["QUALIFIED", "CONVERTED"] } },
    }),
    prisma.conversion.count({ where: { brandId, occurredAt: range } }),
    prisma.revenueEvent.aggregate({
      where: { brandId, occurredAt: range },
      _sum: { amount: true },
    }),
    // Revenue we can actually tie to a piece of content. A walk-in the owner keyed in by hand
    // has no contentItemId, and calling it "attributed" would credit the Reels for the whole
    // till. Every ROI figure must be built from this, never from the total.
    prisma.revenueEvent.aggregate({
      where: { brandId, occurredAt: range, contentItemId: { not: null } },
      _sum: { amount: true },
    }),
    prisma.creditLedgerEntry.aggregate({
      where: {
        reason: "CONSUMPTION",
        createdAt: range,
        contentItemId: {
          in: (await prisma.contentItem.findMany({ where: { brandId }, select: { id: true } })).map(
            (c) => c.id,
          ),
        },
      },
      _sum: { delta: true },
    }),
    prisma.brandInsight.findMany({ where: { brandId }, orderBy: { confidence: "desc" }, take: 5 }),
    prisma.lead.groupBy({ by: ["createdAt"], where: { brandId, createdAt: range }, _count: true }),
  ]);
  /**
   * Reach is only counted when somebody actually observed it (§18).
   *
   * A mock publisher invents views, likes and watch time; an export-first post was published by
   * hand, so GrowthOS never saw it either. Those rows still count as published content — she did
   * post them — but their reach is not a measurement and must not be summed into what she is told
   * her content achieved. Tracked clicks, leads, bookings and revenue are ours and stay real
   * whoever published the post.
   */
  const observed = perf.filter((r) => isClaimSafe(r.sourceClass));
  const simulated = perf.filter((r) => !isClaimSafe(r.sourceClass));
  /** Platform-reported reach: only counted where a platform actually reported it. */
  const observedSum = (k: keyof (typeof perf)[number]) =>
    observed.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  /** Counted by our own redirect before the customer reaches any platform, so always real. */
  const trackedSum = (k: keyof (typeof perf)[number]) =>
    perf.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  const published = perf.length;
  const revenueTotal = Number(revenue._sum.amount ?? 0);
  const revenueAttributed = Number(attributedRevenue._sum.amount ?? 0);
  const creditsUsed = -(credits._sum.delta ?? 0);
  const generationCostInr = creditsUsed * CREDIT_TO_INR;
  const roi = computeRoi({
    // Content ROI and revenue-per-post compare what content earned against what content cost.
    // Feeding the till total in here produced ROI in the thousands of percent for salons whose
    // revenue is mostly walk-ins.
    revenue: revenueAttributed,
    generationCostInr,
    leads,
    conversions,
    published,
    approved: approvedOpps,
    created,
  });
  const topBy = <T extends string>(
    key: (r: (typeof perf)[number]) => T | null | undefined,
    metric: (r: (typeof perf)[number]) => number,
  ) => {
    const m = new Map<T, { value: number; n: number }>();
    for (const r of perf) {
      const k = key(r);
      if (!k) continue;
      const e = m.get(k) ?? { value: 0, n: 0 };
      e.value += metric(r);
      e.n += 1;
      m.set(k, e);
    }
    return [...m]
      .map(([k, v]) => ({ key: k, value: round(v.value, 2), avg: round(v.value / v.n, 2), n: v.n }))
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 6);
  };
  const daily = new Map<
    string,
    { date: string; views: number; leads: number; revenue: number; published: number }
  >();
  for (const r of perf) {
    const d = r.publishedAt.toISOString().slice(0, 10);
    const e = daily.get(d) ?? { date: d, views: 0, leads: 0, revenue: 0, published: 0 };
    if (isClaimSafe(r.sourceClass)) e.views += r.views;
    e.revenue += r.revenue;
    e.published += 1;
    daily.set(d, e);
  }
  // Leads sit on the day the enquiry actually arrived, not the day the post that earned it went
  // out. Keying them off publishedAt (as this once did, via the performance record's own lead
  // count) drew a flat zero on every day the salon posted nothing, however busy the phone was.
  for (const l of leadTrend) {
    const d = l.createdAt.toISOString().slice(0, 10);
    const e = daily.get(d) ?? { date: d, views: 0, leads: 0, revenue: 0, published: 0 };
    e.leads += typeof l._count === "number" ? l._count : 1;
    daily.set(d, e);
  }
  return {
    range: { from, to },
    counts: {
      created,
      approved: approvedOpps,
      decided,
      published,
      views: observedSum("views"),
      watchTimeSec: observedSum("watchTimeSec"),
      engagement:
        observedSum("likes") +
        observedSum("comments") +
        observedSum("shares") +
        observedSum("saves"),
      profileVisits: observedSum("profileVisits"),
      linkClicks: trackedSum("linkClicks"),
      whatsappClicks: trackedSum("whatsappClicks"),
      leads,
      qualifiedLeads: qualified,
      conversions,
      /** Published pieces whose reach nobody measured — mock publisher or posted by hand. */
      simulatedPublications: simulated.length,
      /** Published pieces with reach we actually observed from a platform. */
      observedPublications: observed.length,
      /** Every rupee the business recorded, however it arrived. */
      revenue: revenueTotal,
      /** Only the rupees traceable to a piece of content. */
      attributedRevenue: revenueAttributed,
      creditsUsed,
      generationCostInr,
    },
    northStar: {
      approvalRate: roi.approvalRate,
      approvedToPublishedRate: roi.approvedToPublishedRate,
      leadsPerPublished: roi.leadsPerPublished,
      revenuePerPublished: roi.revenuePerPublished,
      contentRoi: roi.roi,
      leadConversionRate: roi.leadConversionRate,
      costPerLead: roi.costPerLead,
    },
    top: {
      content: [...perf]
        .sort((a, b) => b.leads * 1000 + b.revenue - (a.leads * 1000 + a.revenue))
        .slice(0, 6)
        .map((r) => ({
          id: r.contentItemId,
          title: r.contentItem.title,
          views: r.views,
          leads: r.leads,
          revenue: r.revenue,
          format: r.contentFormat,
          language: r.language,
          platform: r.platform,
        })),
      hooks: [...perf]
        .sort((a, b) => b.leads - a.leads)
        .slice(0, 5)
        .map((r) => ({ hook: r.hook, leads: r.leads, views: r.views })),
      formats: topBy(
        (r) => r.contentFormat,
        (r) => r.leads,
      ),
      languages: topBy(
        (r) => r.language,
        (r) => r.leads,
      ),
      trends: topBy(
        (r) => r.trendCategory,
        (r) => r.views,
      ),
      postingTimes: topBy(
        (r) => `${r.publishHourLocal}:00`,
        (r) => r.leads,
      ),
    },
    timeline: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    insights,
  };
}

export async function getRevenueAttribution(
  userId: string,
  brandId: string,
  filters: AnalyticsFilters = {},
) {
  await authorizeBrand(userId, brandId, "revenue:read");
  const from = filters.from ?? new Date(Date.now() - 90 * 864e5);
  const events = await prisma.revenueEvent.findMany({
    where: { brandId, occurredAt: { gte: from } },
    include: {
      contentItem: { select: { id: true, title: true, format: true, language: true } },
      lead: { select: { id: true, name: true } },
    },
    orderBy: { occurredAt: "desc" },
  });
  const byContent = new Map<
    string,
    { id: string; title: string; format: string; language: string; revenue: number; events: number }
  >();
  let unattributed = 0;
  for (const e of events) {
    if (!e.contentItem) {
      unattributed += Number(e.amount);
      continue;
    }
    const c = byContent.get(e.contentItem.id) ?? { ...e.contentItem, revenue: 0, events: 0 };
    c.revenue += Number(e.amount);
    c.events += 1;
    byContent.set(e.contentItem.id, c);
  }
  const bySource = new Map<string, number>();
  for (const e of events) bySource.set(e.source, (bySource.get(e.source) ?? 0) + Number(e.amount));
  const total = events.reduce((a, e) => a + Number(e.amount), 0);
  const firstTouch = await prisma.lead.groupBy({
    by: ["firstTouchContentId"],
    where: { brandId, status: "CONVERTED", firstTouchContentId: { not: null } },
    _count: true,
  });
  const lastTouch = await prisma.lead.groupBy({
    by: ["lastTouchContentId"],
    where: { brandId, status: "CONVERTED", lastTouchContentId: { not: null } },
    _count: true,
  });
  return {
    total,
    unattributed,
    byContent: [...byContent.values()].sort((a, b) => b.revenue - a.revenue),
    bySource: [...bySource].map(([source, amount]) => ({ source, amount })),
    events: events.slice(0, 50),
    models: {
      firstTouch: firstTouch.map((f) => ({
        contentItemId: f.firstTouchContentId,
        conversions: f._count,
      })),
      lastTouch: lastTouch.map((f) => ({
        contentItemId: f.lastTouchContentId,
        conversions: f._count,
      })),
    },
  };
}
