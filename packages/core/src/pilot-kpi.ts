import { prisma, type Prisma } from "@growthos/db";
import {
  CREDIT_TO_INR,
  PILOT_TARGETS,
  kpiMeetsTarget,
  round,
  USD_TO_INR,
  type KpiResult,
} from "@growthos/shared";

/**
 * Pilot KPI instrumentation (BRD §14).
 *
 * Every metric is computed from stored rows. When there is not enough data to answer
 * honestly the value is `null` with an explanatory note — never a fabricated number
 * and never a silent zero that reads like a real result.
 */

export interface KpiScope {
  cohortId?: string;
  /** Restrict to specific brands (used for a single-salon view). */
  brandIds?: string[];
  from?: Date;
  to?: Date;
}

interface ScopedBrand {
  brandId: string;
  joinedAt: Date;
  city: string;
  brandName: string;
}

async function scopedBrands(scope: KpiScope): Promise<ScopedBrand[]> {
  if (scope.brandIds?.length) {
    const brands = await prisma.brand.findMany({
      where: { id: { in: scope.brandIds } },
      include: { pilotMembership: { include: { cohort: true } } },
    });
    return brands.map((b) => ({
      brandId: b.id,
      joinedAt: b.pilotMembership?.joinedAt ?? b.createdAt,
      city: b.pilotMembership?.cohort.city ?? b.city ?? "",
      brandName: b.name,
    }));
  }
  const memberships = await prisma.pilotMembership.findMany({
    where: { ...(scope.cohortId ? { cohortId: scope.cohortId } : {}), exitedAt: null },
    include: { cohort: true, brand: { select: { name: true } } },
  });
  return memberships.map((m) => ({
    brandId: m.brandId,
    joinedAt: m.joinedAt,
    city: m.cohort.city,
    brandName: m.brand.name,
  }));
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function windowEnd(joinedAt: Date, days: number): Date {
  return new Date(joinedAt.getTime() + days * 864e5);
}

export interface KpiFunnel {
  discovery: KpiResult[];
  approval: KpiResult[];
  production: KpiResult[];
  publishing: KpiResult[];
  attention: KpiResult[];
  intent: KpiResult[];
  revenue: KpiResult[];
}

export const FUNNEL_STAGES: { key: keyof KpiFunnel; label: string }[] = [
  { key: "discovery", label: "Discovery" },
  { key: "approval", label: "Approval" },
  { key: "production", label: "Production" },
  { key: "publishing", label: "Publishing" },
  { key: "attention", label: "Attention" },
  { key: "intent", label: "Intent" },
  { key: "revenue", label: "Revenue" },
];

export interface PilotKpiReport {
  scope: { cohortId: string | null; brandCount: number; from: Date | null; to: Date | null };
  /** True when nothing has been onboarded yet — the UI must say so rather than show zeros. */
  empty: boolean;
  funnel: KpiFunnel;
  hypotheses: KpiResult[];
  economics: KpiResult[];
  retention: KpiResult[];
  generatedAt: Date;
}

/** Computes the full Section 14 KPI set for a cohort or brand selection. */
export async function computePilotKpis(scope: KpiScope = {}): Promise<PilotKpiReport> {
  const brands = await scopedBrands(scope);
  const brandIds = brands.map((b) => b.brandId);
  const generatedAt = new Date();
  const empty = brandIds.length === 0;
  const range: Prisma.DateTimeFilter | undefined =
    scope.from || scope.to
      ? { ...(scope.from ? { gte: scope.from } : {}), ...(scope.to ? { lte: scope.to } : {}) }
      : undefined;

  if (empty) {
    const none = (key: string, label: string, unit: KpiResult["unit"]): KpiResult => ({
      key,
      label,
      value: null,
      unit,
      sampleSize: 0,
      note: "No pilot salons onboarded yet.",
    });
    return {
      scope: {
        cohortId: scope.cohortId ?? null,
        brandCount: 0,
        from: scope.from ?? null,
        to: scope.to ?? null,
      },
      empty: true,
      funnel: {
        discovery: [none("opportunitiesSurfaced", "Opportunities surfaced", "count")],
        approval: [none("approvalRate", "Opportunity approval rate", "ratio")],
        production: [none("previewToFinalRate", "Preview → final rate", "ratio")],
        publishing: [none("approvedToPublishedRate", "Approved → published rate", "ratio")],
        attention: [none("views", "Views", "count")],
        intent: [none("trackedClicks", "Tracked clicks", "count")],
        revenue: [none("attributedRevenue", "Attributed revenue", "inr")],
      },
      hypotheses: [],
      economics: [],
      retention: [],
      generatedAt,
    };
  }

  const brandFilter = { brandId: { in: brandIds } };
  const [
    opportunities,
    decided,
    approvedOpps,
    contentItems,
    versions,
    publications,
    metrics,
    clicks,
    leads,
    conversions,
    revenueAgg,
    generations,
    perf,
  ] = await Promise.all([
    prisma.contentOpportunity.count({
      where: { ...brandFilter, ...(range ? { createdAt: range } : {}) },
    }),
    prisma.contentOpportunity.count({
      where: {
        ...brandFilter,
        status: {
          in: ["APPROVED", "REJECTED", "GENERATING", "GENERATED", "SCHEDULED", "PUBLISHED"],
        },
        ...(range ? { decidedAt: range } : {}),
      },
    }),
    prisma.contentOpportunity.findMany({
      where: { ...brandFilter, decidedAt: { not: null }, ...(range ? { decidedAt: range } : {}) },
      select: { brandId: true, status: true, createdAt: true, decidedAt: true },
    }),
    prisma.contentItem.findMany({
      where: { ...brandFilter, ...(range ? { createdAt: range } : {}) },
      select: {
        id: true,
        brandId: true,
        status: true,
        createdAt: true,
        publishedAt: true,
        generationCredits: true,
        generationCostUsd: true,
        cogsBreakdown: true,
        supportIntensity: true,
        verdict: true,
      },
    }),
    prisma.contentVersion.findMany({
      where: { contentItem: brandFilter },
      select: { id: true, stage: true, premiumSeconds: true, contentItemId: true },
    }),
    prisma.publication.findMany({
      where: { contentItem: brandFilter },
      select: {
        id: true,
        status: true,
        attempts: true,
        contentItemId: true,
        publishedAt: true,
        publishMode: true,
        externalPostId: true,
      },
    }),
    prisma.postMetricSnapshot.findMany({
      where: { publication: { contentItem: brandFilter } },
      orderBy: { capturedAt: "desc" },
      select: {
        publicationId: true,
        views: true,
        watchTimeSec: true,
        saves: true,
        shares: true,
        profileVisits: true,
        linkClicks: true,
        whatsappClicks: true,
        capturedAt: true,
      },
    }),
    prisma.clickEvent.count({
      where: { trackingLink: brandFilter, ...(range ? { occurredAt: range } : {}) },
    }),
    prisma.lead.findMany({
      where: { ...brandFilter, ...(range ? { createdAt: range } : {}) },
      select: { id: true, brandId: true, createdAt: true, status: true, lastTouchContentId: true },
    }),
    prisma.conversion.findMany({
      where: { ...brandFilter, ...(range ? { occurredAt: range } : {}) },
      select: { id: true, brandId: true, occurredAt: true, contentItemId: true, value: true },
    }),
    prisma.revenueEvent.groupBy({
      by: ["brandId"],
      where: { ...brandFilter, ...(range ? { occurredAt: range } : {}) },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.generation.groupBy({
      by: ["brandId"],
      where: {
        brandId: { in: brandIds },
        status: "SUCCESS",
        ...(range ? { createdAt: range } : {}),
      },
      _sum: { costUsd: true, credits: true },
    }),
    prisma.contentPerformanceRecord.findMany({
      where: brandFilter,
      select: {
        brandId: true,
        views: true,
        watchTimeSec: true,
        saves: true,
        shares: true,
        profileVisits: true,
        linkClicks: true,
        whatsappClicks: true,
        leads: true,
        conversions: true,
        revenue: true,
      },
    }),
  ]);

  // ---- helpers -------------------------------------------------------------
  const kpi = (
    key: string,
    label: string,
    value: number | null,
    unit: KpiResult["unit"],
    sampleSize: number,
    note: string,
    target?: number,
  ): KpiResult => ({
    key,
    label,
    value,
    unit,
    sampleSize,
    target,
    meetsTarget: kpiMeetsTarget(value, target, sampleSize),
    note,
  });

  const ratio = (num: number, den: number) => (den === 0 ? null : round(num / den, 3));

  // ---- DISCOVERY -----------------------------------------------------------
  const freshTrends = await prisma.trend.aggregate({
    where: { isActive: true },
    _avg: { freshnessScore: true },
    _count: true,
  });
  const viewedOpps = opportunities;
  const clickedThrough = contentItems.filter((c) => c.status !== "DRAFT").length;
  const discovery = [
    kpi(
      "opportunitiesSurfaced",
      "Opportunities surfaced",
      viewedOpps,
      "count",
      brandIds.length,
      `Across ${brandIds.length} pilot salon(s).`,
    ),
    kpi(
      "trendFreshness",
      "Average trend freshness",
      freshTrends._avg.freshnessScore != null ? round(freshTrends._avg.freshnessScore, 1) : null,
      "count",
      freshTrends._count,
      "0–100 freshness score of active trends.",
    ),
    kpi(
      "opportunityClickThrough",
      "Opportunity → content rate",
      ratio(clickedThrough, viewedOpps),
      "ratio",
      viewedOpps,
      "Share of surfaced opportunities that became a content item.",
    ),
  ];

  // ---- APPROVAL ------------------------------------------------------------
  const approvedCount = approvedOpps.filter((o) => o.status !== "REJECTED").length;
  const rejected = approvedOpps.filter((o) => o.status === "REJECTED").length;
  const approvalTimes = approvedOpps
    .filter((o) => o.decidedAt)
    .map((o) => (o.decidedAt!.getTime() - o.createdAt.getTime()) / 36e5)
    .filter((h) => h >= 0);
  const perBrandApproval = brandIds
    .map((id) => {
      const mine = approvedOpps.filter((o) => o.brandId === id);
      if (!mine.length) return null;
      return mine.filter((o) => o.status !== "REJECTED").length / mine.length;
    })
    .filter((v): v is number => v !== null);
  const medianApproval = median(perBrandApproval);
  const approval = [
    kpi(
      "approvalRate",
      "Opportunity approval rate",
      ratio(approvedCount, decided),
      "ratio",
      decided,
      `${approvedCount} approved of ${decided} decided.`,
    ),
    kpi(
      "rejectionCount",
      "Rejections recorded",
      rejected,
      "count",
      decided,
      "Rejection reasons feed the recommender.",
    ),
    kpi(
      "timeToApproveHours",
      "Median time to decide",
      median(approvalTimes) != null ? round(median(approvalTimes)!, 1) : null,
      "count",
      approvalTimes.length,
      "Hours between an opportunity appearing and being decided.",
    ),
  ];

  // ---- PRODUCTION ----------------------------------------------------------
  const itemsWithPreview = new Set(
    versions.filter((v) => v.stage === "PREVIEW").map((v) => v.contentItemId),
  );
  const itemsWithFinal = new Set(
    versions.filter((v) => v.stage === "FINAL").map((v) => v.contentItemId),
  );
  const renderJobs = await prisma.job.findMany({
    where: {
      brandId: { in: brandIds },
      type: { in: ["VIDEO_RENDER", "IMAGE_GENERATION", "VIDEO_GENERATION"] },
    },
    select: { status: true },
  });
  const renderSuccess = renderJobs.filter((j) => j.status === "SUCCESS").length;
  const cogsInr = generations.reduce((a, g) => a + (g._sum.costUsd ?? 0) * USD_TO_INR, 0);
  const production = [
    kpi(
      "previewToFinalRate",
      "Preview → final rate",
      ratio(itemsWithFinal.size, itemsWithPreview.size),
      "ratio",
      itemsWithPreview.size,
      `${itemsWithFinal.size} of ${itemsWithPreview.size} previews were rendered.`,
    ),
    kpi(
      "generationCostPerContent",
      "Generation cost per content",
      contentItems.length ? round(cogsInr / contentItems.length, 2) : null,
      "inr",
      contentItems.length,
      "Estimated AI/media rupee COGS per content item.",
    ),
    kpi(
      "renderSuccessRate",
      "Render success rate",
      ratio(renderSuccess, renderJobs.length),
      "ratio",
      renderJobs.length,
      `${renderSuccess} of ${renderJobs.length} render jobs succeeded.`,
    ),
  ];

  // ---- PUBLISHING ----------------------------------------------------------
  const publishedItems = contentItems.filter((c) => c.status === "PUBLISHED").length;
  const approvedItems = contentItems.filter((c) =>
    ["APPROVED", "SCHEDULED", "PUBLISHING", "PUBLISHED"].includes(c.status),
  ).length;
  const publishFailures = publications.filter((p) => p.status === "FAILED").length;
  const externalIds = publications.map((p) => p.externalPostId).filter(Boolean) as string[];
  const duplicates = externalIds.length - new Set(externalIds).size;
  const exportedCount = publications.filter((p) => p.publishMode === "EXPORT").length;
  const publishing = [
    kpi(
      "approvedToPublishedRate",
      "Approved → published rate",
      ratio(publishedItems, approvedItems),
      "ratio",
      approvedItems,
      `${publishedItems} of ${approvedItems} approved items reached published/exported.`,
      PILOT_TARGETS.approvedToPublishedRate,
    ),
    kpi(
      "publishingFailureRate",
      "Publishing failure rate",
      ratio(publishFailures, publications.length),
      "ratio",
      publications.length,
      `${publishFailures} failed of ${publications.length} publications.`,
    ),
    kpi(
      "duplicateRate",
      "Duplicate post rate",
      ratio(duplicates, publications.length),
      "ratio",
      publications.length,
      duplicates === 0
        ? "No duplicate external post ids — idempotency holding."
        : `${duplicates} duplicate external post id(s) detected.`,
    ),
    kpi(
      "exportFirstShare",
      "Export-first share",
      ratio(exportedCount, publications.length),
      "ratio",
      publications.length,
      "Share published via the export-and-upload pilot path.",
    ),
  ];

  // ---- ATTENTION -----------------------------------------------------------
  // Use the latest snapshot per publication so repeated syncs are not double counted.
  const latestByPub = new Map<string, (typeof metrics)[number]>();
  for (const m of metrics)
    if (!latestByPub.has(m.publicationId)) latestByPub.set(m.publicationId, m);
  const snap = [...latestByPub.values()];
  const sum = (f: (m: (typeof snap)[number]) => number) => snap.reduce((a, m) => a + f(m), 0);
  const attention = [
    kpi(
      "views",
      "Views",
      snap.length ? sum((m) => m.views) : null,
      "count",
      snap.length,
      "Latest snapshot per publication.",
    ),
    kpi(
      "watchTimeHours",
      "Watch time",
      snap.length ? round(sum((m) => m.watchTimeSec) / 3600, 1) : null,
      "count",
      snap.length,
      "Hours of watch time across published content.",
    ),
    kpi(
      "saves",
      "Saves",
      snap.length ? sum((m) => m.saves) : null,
      "count",
      snap.length,
      "Saves are a strong intent signal for salons.",
    ),
    kpi("shares", "Shares", snap.length ? sum((m) => m.shares) : null, "count", snap.length, ""),
    kpi(
      "profileVisits",
      "Profile visits",
      snap.length ? sum((m) => m.profileVisits) : null,
      "count",
      snap.length,
      "",
    ),
  ];

  // ---- INTENT --------------------------------------------------------------
  const waClicks = await prisma.clickEvent.count({
    where: { trackingLink: { ...brandFilter, kind: "WHATSAPP" } },
  });
  const qualifiedLeads = leads.filter((l) => ["QUALIFIED", "CONVERTED"].includes(l.status)).length;
  const intent = [
    kpi(
      "trackedClicks",
      "Tracked clicks",
      clicks,
      "count",
      brandIds.length,
      "Clicks recorded on GrowthOS tracking links.",
    ),
    kpi(
      "whatsappClicks",
      "WhatsApp clicks",
      waClicks,
      "count",
      brandIds.length,
      "Clicks that opened the salon's WhatsApp.",
    ),
    kpi(
      "qualifiedLeads",
      "Qualified leads",
      qualifiedLeads,
      "count",
      leads.length,
      `${qualifiedLeads} of ${leads.length} leads are qualified or converted.`,
    ),
  ];

  // ---- REVENUE -------------------------------------------------------------
  const totalRevenue = revenueAgg.reduce((a, r) => a + Number(r._sum.amount ?? 0), 0);
  const attributedPerf = perf.reduce((a, p) => a + p.revenue, 0);
  const revenue = [
    kpi(
      "bookings",
      "Bookings / conversions",
      conversions.length,
      "count",
      brandIds.length,
      "Conversions recorded, including manual offline bookings.",
    ),
    kpi(
      "attributedRevenue",
      "Attributed revenue",
      round(attributedPerf, 2),
      "inr",
      perf.length,
      `Revenue tied to a specific content item under last-touch. Total recorded revenue is ₹${round(totalRevenue, 2)}.`,
    ),
    kpi(
      "revenuePerPost",
      "Revenue per published post",
      publishedItems ? round(attributedPerf / publishedItems, 2) : null,
      "inr",
      publishedItems,
      "Attributed revenue divided by published posts.",
    ),
  ];

  // ---- ECONOMICS -----------------------------------------------------------
  const premiumSecondsTotal = versions
    .filter((v) => v.stage === "FINAL")
    .reduce((a, v) => a + v.premiumSeconds, 0);
  const creditsUsed = generations.reduce((a, g) => a + (g._sum.credits ?? 0), 0);
  const subscriptionRevenue = await prisma.pilotMembership.aggregate({
    where: { brandId: { in: brandIds }, exitedAt: null },
    _sum: { priceInr: true },
  });
  const mrr = subscriptionRevenue._sum.priceInr ?? 0;
  const grossMargin = mrr > 0 ? round((mrr - cogsInr) / mrr, 3) : null;
  const economics = [
    kpi(
      "grossMarginBeforeLabour",
      "Gross margin (before operator labour)",
      grossMargin,
      "ratio",
      brandIds.length,
      `₹${round(mrr, 0)} pilot MRR against ₹${round(cogsInr, 2)} AI/media COGS. Operator labour is tracked separately and is NOT included.`,
    ),
    kpi(
      "aiCogsPerCustomer",
      "AI COGS per customer",
      brandIds.length ? round(cogsInr / brandIds.length, 2) : null,
      "inr",
      brandIds.length,
      "Estimated AI/media rupee cost per pilot salon.",
    ),
    kpi(
      "costPerPublishedCreative",
      "Cost per published creative",
      publishedItems ? round(cogsInr / publishedItems, 2) : null,
      "inr",
      publishedItems,
      "",
    ),
    kpi(
      "premiumSecondsPerCustomer",
      "Premium seconds per customer",
      brandIds.length ? round(premiumSecondsTotal / brandIds.length, 2) : null,
      "seconds",
      brandIds.length,
      `${round(premiumSecondsTotal, 1)}s of premium footage rendered across the cohort.`,
    ),
    kpi(
      "creditsPerCustomer",
      "Credits per customer",
      brandIds.length ? round(creditsUsed / brandIds.length, 1) : null,
      "count",
      brandIds.length,
      `1 credit ≈ ₹${CREDIT_TO_INR}.`,
    ),
  ];

  // ---- RETENTION -----------------------------------------------------------
  const weekAgo = new Date(generatedAt.getTime() - 7 * 864e5);
  const activeBrandIds = new Set([
    ...contentItems.filter((c) => c.createdAt >= weekAgo).map((c) => c.brandId),
    ...approvedOpps.filter((o) => o.decidedAt && o.decidedAt >= weekAgo).map((o) => o.brandId),
  ]);
  const day30 = brands.filter((b) => generatedAt.getTime() - b.joinedAt.getTime() >= 30 * 864e5);
  const retained30 = day30.filter((b) =>
    contentItems.some(
      (c) =>
        c.brandId === b.brandId &&
        c.createdAt >= windowEnd(b.joinedAt, 23) &&
        c.createdAt <= windowEnd(b.joinedAt, 37),
    ),
  ).length;
  const retention = [
    kpi(
      "weeklyActiveBrands",
      "Weekly active brands",
      activeBrandIds.size,
      "count",
      brandIds.length,
      "Brands that created content or decided an opportunity in the last 7 days.",
    ),
    kpi(
      "retention30Day",
      "30-day retention",
      day30.length ? ratio(retained30, day30.length) : null,
      "ratio",
      day30.length,
      day30.length
        ? `${retained30} of ${day30.length} salons past day 30 were still active around day 30.`
        : "No salon has reached day 30 yet.",
    ),
    // 90-day retention needs cohorts that old; the query shape is identical and is deliberately
    // left uncomputed rather than reported as zero (BRD §14 allows later support).
    kpi(
      "retention90Day",
      "90-day retention",
      null,
      "ratio",
      0,
      "Needs a cohort older than 90 days. Not computable yet.",
    ),
    kpi(
      "brandExpansion",
      "Brands per organization",
      brandIds.length,
      "count",
      brandIds.length,
      "Expansion to additional brands is tracked here.",
    ),
  ];

  // ---- PILOT HYPOTHESES (BRD §14) -----------------------------------------
  const eligible30 = brands.filter(
    (b) => generatedAt.getTime() - b.joinedAt.getTime() >= PILOT_TARGETS.contentWindowDays * 864e5,
  );
  const publishedWithin30 = eligible30.filter((b) => {
    const cut = windowEnd(b.joinedAt, PILOT_TARGETS.contentWindowDays);
    const n = contentItems.filter(
      (c) =>
        c.brandId === b.brandId &&
        c.publishedAt &&
        c.publishedAt <= cut &&
        c.publishedAt >= b.joinedAt,
    ).length;
    return n >= PILOT_TARGETS.contentPiecesThreshold;
  }).length;

  const leadEligible = brands.filter(
    (b) => generatedAt.getTime() - b.joinedAt.getTime() >= PILOT_TARGETS.leadWindowDays * 864e5,
  );
  const withAttributableLead = leadEligible.filter((b) =>
    leads.some(
      (l) =>
        l.brandId === b.brandId &&
        l.lastTouchContentId &&
        l.createdAt <= windowEnd(b.joinedAt, PILOT_TARGETS.leadWindowDays),
    ),
  ).length;

  const paidEligible = brands.filter(
    (b) =>
      generatedAt.getTime() - b.joinedAt.getTime() >= PILOT_TARGETS.paidBookingWindowDays * 864e5,
  );
  const paidBrandIds = new Set(
    revenueAgg.filter((r) => Number(r._sum.amount ?? 0) > 0).map((r) => r.brandId),
  );
  const withPaidBooking = paidEligible.filter((b) => paidBrandIds.has(b.brandId)).length;

  const activationCount = brands.filter((b) =>
    contentItems.some((c) => c.brandId === b.brandId && c.publishedAt),
  ).length;

  const hypotheses = [
    kpi(
      "pilotActivationRate",
      "Pilot activation rate",
      ratio(activationCount, brandIds.length),
      "ratio",
      brandIds.length,
      `${activationCount} of ${brandIds.length} salons published at least one piece.`,
    ),
    kpi(
      "content4Plus30DayRate",
      `≥${PILOT_TARGETS.contentPiecesThreshold} pieces in ${PILOT_TARGETS.contentWindowDays} days`,
      eligible30.length ? ratio(publishedWithin30, eligible30.length) : null,
      "ratio",
      eligible30.length,
      eligible30.length
        ? `${publishedWithin30} of ${eligible30.length} salons past day ${PILOT_TARGETS.contentWindowDays}.`
        : `No salon has completed ${PILOT_TARGETS.contentWindowDays} days yet — not measurable.`,
      PILOT_TARGETS.content4Plus30DayRate,
    ),
    kpi(
      "medianOpportunityApprovalRate",
      "Median approval rate",
      medianApproval != null ? round(medianApproval, 3) : null,
      "ratio",
      perBrandApproval.length,
      perBrandApproval.length
        ? `Median across ${perBrandApproval.length} salon(s) with decisions.`
        : "No decisions recorded yet.",
      PILOT_TARGETS.medianOpportunityApprovalRate,
    ),
    kpi(
      "approvedToPublishedRate",
      "Approved → published",
      ratio(publishedItems, approvedItems),
      "ratio",
      approvedItems,
      `${publishedItems} of ${approvedItems}.`,
      PILOT_TARGETS.approvedToPublishedRate,
    ),
    kpi(
      "attributableLeadBusinessRate",
      `Salons with an attributable lead in ${PILOT_TARGETS.leadWindowDays} days`,
      leadEligible.length ? ratio(withAttributableLead, leadEligible.length) : null,
      "ratio",
      leadEligible.length,
      leadEligible.length
        ? `${withAttributableLead} of ${leadEligible.length} eligible salons.`
        : `No salon has completed ${PILOT_TARGETS.leadWindowDays} days yet — not measurable.`,
      PILOT_TARGETS.attributableLeadBusinessRate,
    ),
    kpi(
      "paidBookingBusinessRate",
      `Salons with a paid booking in ${PILOT_TARGETS.paidBookingWindowDays} days`,
      paidEligible.length ? ratio(withPaidBooking, paidEligible.length) : null,
      "ratio",
      paidEligible.length,
      paidEligible.length
        ? `${withPaidBooking} of ${paidEligible.length} eligible salons.`
        : `No salon has completed ${PILOT_TARGETS.paidBookingWindowDays} days yet — not measurable.`,
      PILOT_TARGETS.paidBookingBusinessRate,
    ),
    kpi(
      "revenuePerActiveBusiness",
      "Revenue per active business",
      activationCount ? round(attributedPerf / activationCount, 2) : null,
      "inr",
      activationCount,
      "North-star: attributed revenue per activated salon, read together with the attribution model.",
    ),
  ];

  return {
    scope: {
      cohortId: scope.cohortId ?? null,
      brandCount: brandIds.length,
      from: scope.from ?? null,
      to: scope.to ?? null,
    },
    empty: false,
    funnel: { discovery, approval, production, publishing, attention, intent, revenue },
    hypotheses,
    economics,
    retention,
    generatedAt,
  };
}

/** Operator-intervention breakdown (BRD §24) — is the SaaS scalable yet? */
export async function computeSupportIntensity(scope: KpiScope = {}) {
  const brands = await scopedBrands(scope);
  const brandIds = brands.map((b) => b.brandId);
  if (!brandIds.length)
    return { total: 0, breakdown: [], operatorTouchedRate: null as number | null };
  const rows = await prisma.contentItem.groupBy({
    by: ["supportIntensity"],
    where: { brandId: { in: brandIds } },
    _count: true,
  });
  const total = rows.reduce((a, r) => a + r._count, 0);
  const operatorTouched = rows
    .filter((r) =>
      ["OPERATOR_EDIT", "OPERATOR_CREATED", "TECHNICAL_INTERVENTION"].includes(r.supportIntensity),
    )
    .reduce((a, r) => a + r._count, 0);
  return {
    total,
    breakdown: rows.map((r) => ({
      level: r.supportIntensity,
      count: r._count,
      share: total ? round(r._count / total, 3) : 0,
    })),
    operatorTouchedRate: total ? round(operatorTouched / total, 3) : null,
  };
}

/** Creative quality verdicts (BRD §25). */
export async function computeCreativeQuality(scope: KpiScope = {}) {
  const brands = await scopedBrands(scope);
  const brandIds = brands.map((b) => b.brandId);
  if (!brandIds.length)
    return { rated: 0, breakdown: [], useAsIsRate: null as number | null, topReasons: [] };
  const rows = await prisma.contentItem.findMany({
    where: { brandId: { in: brandIds }, verdict: { not: null } },
    select: { verdict: true, verdictReasons: true },
  });
  const counts = new Map<string, number>();
  const reasons = new Map<string, number>();
  for (const r of rows) {
    counts.set(r.verdict!, (counts.get(r.verdict!) ?? 0) + 1);
    for (const reason of r.verdictReasons) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  const useAsIs = counts.get("USE_AS_IS") ?? 0;
  return {
    rated: rows.length,
    breakdown: [...counts].map(([verdict, count]) => ({
      verdict,
      count,
      share: round(count / rows.length, 3),
    })),
    useAsIsRate: rows.length ? round(useAsIs / rows.length, 3) : null,
    topReasons: [...reasons]
      .sort((a, b) => b[1] - a[1])
      .map(([reason, count]) => ({ reason, count })),
  };
}
