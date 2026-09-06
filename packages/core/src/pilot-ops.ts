import {
  prisma,
  type OnboardingState,
  type PilotStatus,
  type Prisma,
  type SupportIntensity,
} from "@growthos/db";
import {
  DEFAULT_PILOT_CITY,
  DEFAULT_PILOT_PRICE_INR,
  NotFoundError,
  PILOT_ONBOARDING_STEPS,
  round,
  USD_TO_INR,
  ValidationError,
} from "@growthos/shared";
import { requireSuperAdmin } from "./admin";
import { getBusinessProfile } from "./business-profile";

/**
 * Pilot operations (BRD §2, §23). An operator cockpit for 10–20 salons — deliberately
 * not a CRM. Everything here is read from the same rows the product already writes.
 */

export async function createPilotCohort(
  userId: string,
  input: {
    name: string;
    city?: string;
    startDate: Date;
    endDate?: Date;
    targetBusinessCount?: number;
    foundingPriceInr?: number;
    notes?: string;
  },
) {
  await requireSuperAdmin(userId);
  return prisma.pilotCohort.create({
    data: {
      name: input.name,
      city: input.city ?? DEFAULT_PILOT_CITY,
      startDate: input.startDate,
      endDate: input.endDate,
      targetBusinessCount: input.targetBusinessCount ?? 15,
      foundingPriceInr: input.foundingPriceInr ?? DEFAULT_PILOT_PRICE_INR,
      notes: input.notes,
    },
  });
}

export async function updatePilotCohort(
  userId: string,
  cohortId: string,
  patch: { status?: PilotStatus; endDate?: Date; notes?: string; targetBusinessCount?: number },
) {
  await requireSuperAdmin(userId);
  return prisma.pilotCohort.update({ where: { id: cohortId }, data: patch });
}

export async function enrollBrandInPilot(
  userId: string,
  input: {
    cohortId: string;
    brandId: string;
    priceInr?: number;
    manualSupportLevel?: SupportIntensity;
    notes?: string;
  },
) {
  await requireSuperAdmin(userId);
  const cohort = await prisma.pilotCohort.findUnique({ where: { id: input.cohortId } });
  if (!cohort) throw new NotFoundError("Pilot cohort not found");
  const brand = await prisma.brand.findUnique({ where: { id: input.brandId } });
  if (!brand) throw new NotFoundError("Brand not found");
  return prisma.pilotMembership.upsert({
    where: { brandId: input.brandId },
    update: {
      cohortId: input.cohortId,
      priceInr: input.priceInr ?? cohort.foundingPriceInr,
      manualSupportLevel: input.manualSupportLevel,
      notes: input.notes,
      exitedAt: null,
    },
    create: {
      cohortId: input.cohortId,
      brandId: input.brandId,
      priceInr: input.priceInr ?? cohort.foundingPriceInr,
      manualSupportLevel: input.manualSupportLevel ?? "NO_MANUAL_HELP",
      notes: input.notes,
    },
  });
}

export async function updatePilotMembership(
  userId: string,
  brandId: string,
  patch: {
    onboardingState?: OnboardingState;
    manualOnboardingSteps?: string[];
    nextFollowUpAt?: Date | null;
    notes?: string;
    priceInr?: number;
    exitedAt?: Date | null;
  },
) {
  await requireSuperAdmin(userId);
  const existing = await prisma.pilotMembership.findUnique({ where: { brandId } });
  if (!existing) throw new NotFoundError("Brand is not in a pilot cohort");
  return prisma.pilotMembership.update({ where: { brandId }, data: patch });
}

/** Records that an onboarding step needed a GrowthOS operator (BRD §15). */
export async function markManualOnboardingStep(userId: string, brandId: string, stepKey: string) {
  await requireSuperAdmin(userId);
  const m = await prisma.pilotMembership.findUnique({ where: { brandId } });
  if (!m) throw new NotFoundError("Brand is not in a pilot cohort");
  if (!PILOT_ONBOARDING_STEPS.some((s) => s.key === stepKey))
    throw new ValidationError(`Unknown onboarding step: ${stepKey}`);
  if (m.manualOnboardingSteps.includes(stepKey)) return m;
  return prisma.pilotMembership.update({
    where: { brandId },
    data: { manualOnboardingSteps: [...m.manualOnboardingSteps, stepKey] },
  });
}

export interface OnboardingChecklist {
  state: OnboardingState;
  completed: number;
  requiredCompleted: number;
  requiredTotal: number;
  manualStepCount: number;
  steps: {
    key: string;
    label: string;
    done: boolean;
    required: boolean;
    hint: string;
    manualAssisted: boolean;
  }[];
}

/**
 * Per-salon onboarding checklist (BRD §20). Every item is derived from actual stored
 * state, so it cannot drift from reality.
 */
export async function getOnboardingChecklist(brandId: string): Promise<OnboardingChecklist> {
  const brand = await prisma.brand.findUnique({
    where: { id: brandId },
    include: { brain: true, pilotMembership: true },
  });
  if (!brand) throw new NotFoundError("Brand not found");
  const profile = await getBusinessProfile(brandId);
  const [assetCount, logoAsset, beforeAfterRights, trendScores, approvedOpp, clickCount] =
    await Promise.all([
      prisma.mediaAsset.count({ where: { brandId, source: { in: ["UPLOAD", "SEED"] } } }),
      prisma.mediaAsset.count({ where: { brandId, kind: "LOGO" } }),
      prisma.mediaAsset.count({
        where: { brandId, containsIdentifiablePerson: true, customerConsentConfirmed: false },
      }),
      prisma.trendBrandScore.count({ where: { brandId } }),
      prisma.contentOpportunity.count({
        where: {
          brandId,
          status: { in: ["APPROVED", "GENERATING", "GENERATED", "SCHEDULED", "PUBLISHED"] },
        },
      }),
      prisma.clickEvent.count({ where: { trackingLink: { brandId } } }),
    ]);
  const manual = brand.pilotMembership?.manualOnboardingSteps ?? [];

  const done: Record<string, boolean> = {
    business: Boolean(brand.brain?.brandDescription && brand.brain.brandDescription.length > 20),
    city: Boolean(brand.city),
    services: profile.offerings.length >= 3,
    whatsapp: profile.canAttribute,
    tone: Boolean(brand.brain?.brandVoice) && (brand.brain?.brandTone.length ?? 0) > 0,
    logo: logoAsset > 0,
    assets:
      assetCount >= 3 ||
      profile.vertical.keyAssetTypes.some((t) => (profile.assetCounts[t] ?? 0) > 0),
    // Only a blocker when identifiable media exists without confirmed consent.
    beforeAfterRights: beforeAfterRights === 0,
    language: (brand.brain?.languages.length ?? 0) > 0,
    trends: trendScores > 0,
    opportunity: approvedOpp > 0,
    trackingTested: clickCount > 0,
    bookingExplained: manual.includes("bookingExplained"),
    paymentExplained: manual.includes("paymentExplained"),
  };

  const steps = PILOT_ONBOARDING_STEPS.map((s) => ({
    key: s.key,
    label: s.label,
    done: done[s.key] ?? false,
    required: s.required,
    hint: s.hint,
    manualAssisted: manual.includes(s.key),
  }));
  const requiredSteps = steps.filter((s) => s.required);
  const requiredCompleted = requiredSteps.filter((s) => s.done).length;
  const publishedCount = await prisma.contentItem.count({
    where: { brandId, status: "PUBLISHED" },
  });

  let state: OnboardingState = "NOT_READY";
  if (publishedCount > 0 && requiredCompleted === requiredSteps.length) state = "PILOT_ACTIVE";
  else if (requiredCompleted === requiredSteps.length) state = "READY_TO_PUBLISH";
  else if (requiredCompleted > 0) state = "PARTIAL";

  return {
    state,
    completed: steps.filter((s) => s.done).length,
    requiredCompleted,
    requiredTotal: requiredSteps.length,
    manualStepCount: manual.length,
    steps,
  };
}

export type PilotHealth = "HEALTHY" | "WATCH" | "AT_RISK" | "NOT_STARTED";

export interface PilotSalonRow {
  brandId: string;
  brandName: string;
  city: string;
  cohortId: string;
  cohortName: string;
  joinedAt: Date;
  priceInr: number;
  onboardingState: OnboardingState;
  onboardingCompleted: number;
  onboardingRequiredTotal: number;
  manualOnboardingSteps: number;
  assetsReady: boolean;
  whatsappConfigured: boolean;
  trendsReady: boolean;
  opportunitiesProposed: number;
  contentApproved: number;
  contentPublished: number;
  contentExported: number;
  trackedClicks: number;
  leads: number;
  bookings: number;
  paidBookings: number;
  attributedRevenueInr: number;
  premiumSecondsUsed: number;
  cogsInr: number;
  operatorTouchedContent: number;
  nextFollowUpAt: Date | null;
  health: PilotHealth;
  healthReason: string;
}

/** The operator cockpit table (BRD §2). One row per pilot salon. */
export async function getPilotCockpit(userId: string, cohortId?: string): Promise<PilotSalonRow[]> {
  await requireSuperAdmin(userId);
  const memberships = await prisma.pilotMembership.findMany({
    where: { ...(cohortId ? { cohortId } : {}), exitedAt: null },
    include: { cohort: true, brand: { include: { brain: true } } },
    orderBy: { joinedAt: "asc" },
  });
  const rows: PilotSalonRow[] = [];
  for (const m of memberships) {
    const brandId = m.brandId;
    const [
      checklist,
      opps,
      approved,
      published,
      exported,
      clicks,
      leads,
      bookings,
      paid,
      revenue,
      premium,
      cogs,
      operatorTouched,
      assets,
      trendScores,
    ] = await Promise.all([
      getOnboardingChecklist(brandId),
      prisma.contentOpportunity.count({ where: { brandId, status: "PROPOSED" } }),
      prisma.contentItem.count({
        where: { brandId, status: { in: ["APPROVED", "SCHEDULED", "PUBLISHING", "PUBLISHED"] } },
      }),
      prisma.contentItem.count({ where: { brandId, status: "PUBLISHED" } }),
      prisma.publication.count({ where: { contentItem: { brandId }, publishMode: "EXPORT" } }),
      prisma.clickEvent.count({ where: { trackingLink: { brandId } } }),
      prisma.lead.count({ where: { brandId } }),
      prisma.conversion.count({ where: { brandId } }),
      prisma.revenueEvent.count({ where: { brandId } }),
      prisma.revenueEvent.aggregate({ where: { brandId }, _sum: { amount: true } }),
      prisma.contentVersion.aggregate({
        where: { contentItem: { brandId }, stage: "FINAL" },
        _sum: { premiumSeconds: true },
      }),
      prisma.generation.aggregate({
        where: { brandId, status: "SUCCESS" },
        _sum: { costUsd: true },
      }),
      prisma.contentItem.count({
        where: {
          brandId,
          supportIntensity: { in: ["OPERATOR_EDIT", "OPERATOR_CREATED", "TECHNICAL_INTERVENTION"] },
        },
      }),
      prisma.mediaAsset.count({ where: { brandId, source: { in: ["UPLOAD", "SEED"] } } }),
      prisma.trendBrandScore.count({ where: { brandId } }),
    ]);
    const profile = await getBusinessProfile(brandId);
    const daysIn = Math.floor((Date.now() - m.joinedAt.getTime()) / 864e5);

    let health: PilotHealth = "HEALTHY";
    let healthReason = "Publishing and recording outcomes.";
    if (published === 0 && daysIn <= 7) {
      health = "NOT_STARTED";
      healthReason = `Onboarded ${daysIn} day(s) ago, first post not out yet.`;
    } else if (published === 0) {
      health = "AT_RISK";
      healthReason = `No content published after ${daysIn} days.`;
    } else if (clicks === 0) {
      health = "AT_RISK";
      healthReason =
        "Content is live but no tracked clicks yet — check the CTA and link placement.";
    } else if (leads === 0) {
      health = "WATCH";
      healthReason =
        "Clicks are arriving but no leads recorded — staff may not be logging bookings.";
    } else if (paid === 0) {
      health = "WATCH";
      healthReason = "Leads exist but no payment recorded yet.";
    }

    rows.push({
      brandId,
      brandName: m.brand.name,
      city: m.cohort.city,
      cohortId: m.cohortId,
      cohortName: m.cohort.name,
      joinedAt: m.joinedAt,
      priceInr: m.priceInr,
      onboardingState: checklist.state,
      onboardingCompleted: checklist.requiredCompleted,
      onboardingRequiredTotal: checklist.requiredTotal,
      manualOnboardingSteps: checklist.manualStepCount,
      assetsReady:
        assets >= 3 ||
        profile.vertical.keyAssetTypes.some((t) => (profile.assetCounts[t] ?? 0) > 0),
      whatsappConfigured: profile.canAttribute,
      trendsReady: trendScores > 0,
      opportunitiesProposed: opps,
      contentApproved: approved,
      contentPublished: published,
      contentExported: exported,
      trackedClicks: clicks,
      leads,
      bookings,
      paidBookings: paid,
      attributedRevenueInr: round(Number(revenue._sum.amount ?? 0), 2),
      premiumSecondsUsed: round(premium._sum.premiumSeconds ?? 0, 2),
      cogsInr: round((cogs._sum.costUsd ?? 0) * USD_TO_INR, 2),
      operatorTouchedContent: operatorTouched,
      nextFollowUpAt: m.nextFollowUpAt,
      health,
      healthReason,
    });
  }
  return rows;
}

export async function listPilotCohorts(userId: string) {
  await requireSuperAdmin(userId);
  return prisma.pilotCohort.findMany({
    include: { _count: { select: { memberships: true } } },
    orderBy: { startDate: "desc" },
  });
}

/** Non-PII pilot export (BRD §28). Lead names, phones and emails are never included. */
export interface PilotExportRow {
  brand: string;
  city: string;
  cohort: string;
  weekStart: string;
  opportunities: number;
  approved: number;
  published: number;
  exported: number;
  premiumSeconds: number;
  cogsInr: number;
  clicks: number;
  leads: number;
  bookings: number;
  paidBookings: number;
  revenueInr: number;
}

export async function exportPilotResults(
  userId: string,
  cohortId?: string,
): Promise<PilotExportRow[]> {
  await requireSuperAdmin(userId);
  const memberships = await prisma.pilotMembership.findMany({
    where: { ...(cohortId ? { cohortId } : {}), exitedAt: null },
    include: { cohort: true, brand: { select: { name: true } } },
  });
  const out: PilotExportRow[] = [];
  for (const m of memberships) {
    const weeks = Math.max(1, Math.ceil((Date.now() - m.joinedAt.getTime()) / (7 * 864e5)));
    for (let w = 0; w < weeks; w++) {
      const start = new Date(m.joinedAt.getTime() + w * 7 * 864e5);
      const end = new Date(start.getTime() + 7 * 864e5);
      const range: Prisma.DateTimeFilter = { gte: start, lt: end };
      const [
        opps,
        approved,
        published,
        exported,
        clicks,
        leads,
        bookings,
        paidBookings,
        revenue,
        premium,
        cogs,
      ] = await Promise.all([
        prisma.contentOpportunity.count({ where: { brandId: m.brandId, createdAt: range } }),
        prisma.contentOpportunity.count({
          where: { brandId: m.brandId, decidedAt: range, status: { not: "REJECTED" } },
        }),
        prisma.contentItem.count({ where: { brandId: m.brandId, publishedAt: range } }),
        prisma.publication.count({
          where: { contentItem: { brandId: m.brandId }, publishMode: "EXPORT", exportedAt: range },
        }),
        prisma.clickEvent.count({
          where: { trackingLink: { brandId: m.brandId }, occurredAt: range },
        }),
        prisma.lead.count({ where: { brandId: m.brandId, createdAt: range } }),
        prisma.conversion.count({ where: { brandId: m.brandId, occurredAt: range } }),
        prisma.revenueEvent.count({ where: { brandId: m.brandId, occurredAt: range } }),
        prisma.revenueEvent.aggregate({
          where: { brandId: m.brandId, occurredAt: range },
          _sum: { amount: true },
        }),
        prisma.contentVersion.aggregate({
          where: { contentItem: { brandId: m.brandId }, stage: "FINAL", createdAt: range },
          _sum: { premiumSeconds: true },
        }),
        prisma.generation.aggregate({
          where: { brandId: m.brandId, status: "SUCCESS", createdAt: range },
          _sum: { costUsd: true },
        }),
      ]);
      out.push({
        brand: m.brand.name,
        city: m.cohort.city,
        cohort: m.cohort.name,
        weekStart: start.toISOString().slice(0, 10),
        opportunities: opps,
        approved,
        published,
        exported,
        premiumSeconds: round(premium._sum.premiumSeconds ?? 0, 2),
        cogsInr: round((cogs._sum.costUsd ?? 0) * USD_TO_INR, 2),
        clicks,
        leads,
        bookings,
        paidBookings,
        revenueInr: round(Number(revenue._sum.amount ?? 0), 2),
      });
    }
  }
  return out;
}

export function toCsv(rows: PilotExportRow[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]!) as (keyof PilotExportRow)[];
  const escape = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => escape(r[h])).join(","))].join(
    "\n",
  );
}
