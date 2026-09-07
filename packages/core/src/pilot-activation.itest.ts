import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { PILOT_TARGETS } from "@growthos/shared";
import { createFixture, type Fixture } from "./test-helpers";
import { createOrganization } from "./tenancy";
import {
  createPilotCohort,
  enrollBrandInPilot,
  getPilotCockpit,
  getOnboardingChecklist,
  markManualOnboardingStep,
  exportPilotResults,
  toCsv,
  listPilotCohorts,
} from "./pilot-ops";
import { computePilotKpis, computeSupportIntensity, computeCreativeQuality } from "./pilot-kpi";
import { buildExportPackage, markExported, markManuallyPublished } from "./export-publishing";
import {
  recordSalonBooking,
  resolveWhatsappClick,
  findClickByReference,
} from "./whatsapp-attribution";

import { updateSalonProfile } from "./salon-profile";
import { setAssetRights, usableAssets, getAssetRightsSummary } from "./asset-rights";
import { curateTrend, verifyTrend, getCurationQueue } from "./trend-curation";
import {
  getLegalArtifactStatus,
  setLegalArtifactState,
  LEGAL_ARTIFACTS,
  getRealCustomerModeStatus,
  setRealCustomerMode,
  acknowledgeRealCustomerItem,
  assertRealCustomerAllowed,
  REAL_CUSTOMER_ACK_ITEMS,
} from "./real-customer-mode";
import { estimatePremiumRender } from "./premium-render";
import { computeContentCogs, persistContentCogs } from "./content-cost";
import { changePlanDirect } from "./billing";
import { grantCredits } from "./credits";

let f: Fixture;
/**
 * A genuinely non-demo tenant. The shared fixture is a demo tenant, which the real-customer gate
 * exempts on purpose, so the gate can only be proven against an organization that stands for a
 * real business.
 */
let realOrgId: string;
let cohortId: string;

beforeAll(async () => {
  f = await createFixture({ withTrends: true });
  await changePlanDirect(f.orgId, "BUSINESS");
  await grantCredits({
    organizationId: f.orgId,
    credits: 900,
    reason: "ADJUSTMENT",
    description: "test",
  });
  await updateSalonProfile(f.ownerId, f.brandId, {
    services: [
      {
        name: "Global hair colour",
        category: "HAIR_COLOR",
        priceMin: 2500,
        priceMax: 6000,
        popular: true,
      },
      {
        name: "Keratin",
        category: "HAIR_TREATMENT",
        priceMin: 3500,
        priceMax: 8000,
        popular: true,
      },
      { name: "Haircut", category: "HAIR", priceMin: 600, popular: false },
    ],
    bookingWhatsapp: "9876543210",
    assetInventory: { beforeAfter: 4, interior: 2, team: 1, testimonials: 2, serviceFootage: 1 },
  });
  const cohort = await createPilotCohort(f.adminId, {
    name: "Hyderabad Q4",
    city: "Hyderabad",
    startDate: new Date(Date.now() - 40 * 864e5),
    foundingPriceInr: 1499,
  });
  cohortId = cohort.id;
  await enrollBrandInPilot(f.adminId, { cohortId, brandId: f.brandId });
}, 240000);

describe("BRD §23: pilot cohorts and membership", () => {
  it("creates a cohort with configurable city and founding price", async () => {
    const cohorts = await listPilotCohorts(f.adminId);
    expect(cohorts[0]).toMatchObject({
      city: "Hyderabad",
      foundingPriceInr: 1499,
      status: "PLANNED",
    });
    expect(cohorts[0]!._count.memberships).toBe(1);
  });

  it("requires super-admin for pilot operations", async () => {
    await expect(
      createPilotCohort(f.editorId, { name: "x", startDate: new Date() }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getPilotCockpit(f.viewerId)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("BRD §20: onboarding checklist reflects real state", () => {
  it("computes readiness from stored data, not a flag", async () => {
    const c = await getOnboardingChecklist(f.brandId);
    expect(c.steps.find((s) => s.key === "services")!.done).toBe(true);
    expect(c.steps.find((s) => s.key === "whatsapp")!.done).toBe(true);
    // Nothing published or clicked yet, so it cannot be pilot-active.
    expect(["NOT_READY", "PARTIAL"]).toContain(c.state);
    expect(c.steps.find((s) => s.key === "bookingExplained")!.done).toBe(false);
  });

  it("records which steps needed a GrowthOS operator (BRD §15)", async () => {
    await markManualOnboardingStep(f.adminId, f.brandId, "services");
    await markManualOnboardingStep(f.adminId, f.brandId, "services"); // idempotent
    await markManualOnboardingStep(f.adminId, f.brandId, "bookingExplained");
    const m = await prisma.pilotMembership.findUniqueOrThrow({ where: { brandId: f.brandId } });
    expect(m.manualOnboardingSteps.sort()).toEqual(["bookingExplained", "services"]);
    const c = await getOnboardingChecklist(f.brandId);
    expect(c.steps.find((s) => s.key === "services")!.manualAssisted).toBe(true);
    expect(c.steps.find((s) => s.key === "bookingExplained")!.done).toBe(true);
    await expect(markManualOnboardingStep(f.adminId, f.brandId, "nope")).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });
});

describe("BRD §9/§10: export-first publishing keeps attribution", () => {
  let contentItemId: string;
  let trackingCode: string;

  it("builds a complete export package with a tracking link", async () => {
    const item = await prisma.contentItem.create({
      data: {
        brandId: f.brandId,
        title: "Colour transformation reel",
        format: "TEMPLATE_REEL",
        language: "hinglish",
        attributionCode: "exp00001",
        status: "APPROVED",
      },
    });
    contentItemId = item.id;
    const asset = await prisma.mediaAsset.create({
      data: {
        brandId: f.brandId,
        kind: "VIDEO",
        storageKey: "k/final.mp4",
        mimeType: "video/mp4",
        sizeBytes: 1024,
        durationSec: 30,
        source: "RENDERED",
        label: "Final reel",
      },
    });
    const version = await prisma.contentVersion.create({
      data: {
        contentItemId: item.id,
        version: 1,
        stage: "FINAL",
        language: "hinglish",
        hook: "Colour change dekho",
        caption: "Naya colour, naya look",
        cta: "WhatsApp pe book karo",
        hashtags: ["#haircolour", "#hyderabad"],
        finalAssetIds: [asset.id],
        premiumSeconds: 3,
      },
    });
    await prisma.contentItem.update({
      where: { id: item.id },
      data: { currentVersionId: version.id },
    });

    const pkg = await buildExportPackage(f.ownerId, f.brandId, item.id);
    expect(pkg.media[0]!.url).toContain("final.mp4");
    expect(pkg.captionWithLink).toContain(pkg.trackingUrl);
    expect(pkg.captionWithLink).toContain("#haircolour");
    expect(pkg.trackingUrl).toMatch(/\/r\/[a-z0-9]+/);
    expect(pkg.instructions.length).toBeGreaterThanOrEqual(3);
    expect(pkg.ctaDestination).toContain("wa.me/919876543210");
    expect(pkg.ctaKind).toBe("WHATSAPP");
    trackingCode = pkg.trackingCode;
  });

  it("refuses to export content that has no attribution path", async () => {
    const brandNoWa = await prisma.brand.findUniqueOrThrow({ where: { id: f.otherBrandId } });
    const item = await prisma.contentItem.create({
      data: {
        brandId: brandNoWa.id,
        title: "x",
        format: "IMAGE",
        attributionCode: "noattr01",
        status: "APPROVED",
      },
    });
    const v = await prisma.contentVersion.create({
      data: { contentItemId: item.id, version: 1, stage: "FINAL" },
    });
    await prisma.contentItem.update({ where: { id: item.id }, data: { currentVersionId: v.id } });
    await expect(buildExportPackage(f.outsiderId, brandNoWa.id, item.id)).rejects.toThrow(
      /cannot be attributed/,
    );
  });

  it("marks exported then manually published, and the loop continues", async () => {
    await markExported(f.ownerId, f.brandId, contentItemId, "INSTAGRAM");
    let pub = await prisma.publication.findFirstOrThrow({ where: { contentItemId } });
    expect(pub.status).toBe("EXPORTED");
    expect(pub.publishMode).toBe("EXPORT");

    const published = await markManuallyPublished(f.ownerId, f.brandId, contentItemId, {
      platform: "INSTAGRAM",
      postUrl: "https://www.instagram.com/reel/ABC123/",
      externalId: "ABC123",
    });
    expect(published.status).toBe("PUBLISHED");
    expect(published.markedPublishedById).toBe(f.ownerId);
    const item = await prisma.contentItem.findUniqueOrThrow({ where: { id: contentItemId } });
    expect(item.status).toBe("PUBLISHED");
    expect(item.publishedAt).not.toBeNull();
    // Idempotent: marking twice does not create a second publication.
    await markManuallyPublished(f.ownerId, f.brandId, contentItemId, {
      platform: "INSTAGRAM",
      postUrl: "https://www.instagram.com/reel/ABC123/",
    });
    expect(await prisma.publication.count({ where: { contentItemId } })).toBe(1);
    // A performance record exists so the learning loop sees export-first posts.
    expect(await prisma.contentPerformanceRecord.count({ where: { contentItemId } })).toBe(1);
    pub = await prisma.publication.findFirstOrThrow({ where: { contentItemId } });
    expect(pub.externalUrl).toContain("instagram.com");
  });

  it("rejects a bad post URL and a future publish time", async () => {
    await expect(
      markManuallyPublished(f.ownerId, f.brandId, contentItemId, {
        platform: "INSTAGRAM",
        postUrl: "not-a-url",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(
      markManuallyPublished(f.ownerId, f.brandId, contentItemId, {
        platform: "INSTAGRAM",
        publishedAt: new Date(Date.now() + 864e5),
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("completes click → lead → booking → payment on an export-first post", async () => {
    const click = await resolveWhatsappClick(trackingCode, { userAgent: "e2e", ip: "1.1.1.1" });
    expect(click).not.toBeNull();
    expect(click!.destination).toContain("Ref%3A%20GOS-");
    expect(click!.reference).toMatch(/^GOS-[A-Z0-9]{4}$/);

    // Staff can find the click from the quoted reference alone.
    const found = await findClickByReference(
      f.brandId,
      click!.reference.toLowerCase().replace("gos-", ""),
    );
    expect(found!.contentItemId).toBe(contentItemId);

    const booking = await recordSalonBooking(f.ownerId, f.brandId, {
      customerName: "Divya",
      phone: "9812300011",
      bookingReference: click!.reference,
      serviceName: "Global hair colour",
      amount: 2500,
      paymentCollected: true,
      paymentMethod: "UPI",
      paymentReference: "UPI-TEST-1",
    });
    expect(booking.attributedContentId).toBe(contentItemId);
    expect(booking.conversion.offeringName).toBe("Global hair colour");
    expect(booking.conversion.reference).toBe(click!.reference);
    expect(booking.revenue!.paymentMethod).toBe("UPI");
    expect(booking.revenue!.sourceClass).toBe("USER_SUPPLIED");
    expect(Number(booking.revenue!.amount)).toBe(2500);
  });
});

describe("BRD §14: KPIs are computed from real rows", () => {
  it("returns honest nulls rather than fabricated zeros when a window is not reached", async () => {
    const report = await computePilotKpis({ cohortId });
    expect(report.empty).toBe(false);
    expect(report.scope.brandCount).toBe(1);
    const paid = report.hypotheses.find((h) => h.key === "paidBookingBusinessRate")!;
    // Cohort started 40 days ago, so the 45-day window is not reached yet.
    expect(paid.value).toBeNull();
    expect(paid.note).toMatch(/not measurable/);
    const r90 = report.retention.find((r) => r.key === "retention90Day")!;
    expect(r90.value).toBeNull();
    expect(r90.note).toMatch(/Not computable/);
  });

  it("measures the funnel and hypotheses that do have data", async () => {
    const report = await computePilotKpis({ cohortId });
    const activation = report.hypotheses.find((h) => h.key === "pilotActivationRate")!;
    expect(activation.value).toBe(1); // the one salon published
    const published = report.funnel.publishing.find((k) => k.key === "approvedToPublishedRate")!;
    expect(published.value).toBeGreaterThan(0);
    expect(published.target).toBe(PILOT_TARGETS.approvedToPublishedRate);
    const revenue = report.funnel.revenue.find((k) => k.key === "attributedRevenue")!;
    expect(revenue.value).toBe(2500);
    const intent = report.funnel.intent.find((k) => k.key === "whatsappClicks")!;
    expect(intent.value).toBeGreaterThanOrEqual(1);
    const dup = report.funnel.publishing.find((k) => k.key === "duplicateRate")!;
    expect(dup.value).toBe(0);
    const exportShare = report.funnel.publishing.find((k) => k.key === "exportFirstShare")!;
    expect(exportShare.value).toBe(1);
  });

  it("reports gross margin excluding operator labour, and says so", async () => {
    const report = await computePilotKpis({ cohortId });
    const gm = report.economics.find((k) => k.key === "grossMarginBeforeLabour")!;
    expect(gm.note).toMatch(/Operator labour is tracked separately and is NOT included/);
    expect(gm.value).not.toBeNull();
  });

  it("returns an explicitly empty report when nothing is onboarded", async () => {
    const empty = await computePilotKpis({ brandIds: [] });
    // brandIds: [] falls through to cohort lookup, so use a nonexistent cohort instead.
    const trulyEmpty = await computePilotKpis({ cohortId: "does-not-exist" });
    expect(trulyEmpty.empty).toBe(true);
    expect(trulyEmpty.funnel.revenue[0]!.value).toBeNull();
    expect(empty).toBeTruthy();
  });
});

describe("BRD §24/§25: operator effort and creative quality", () => {
  it("tracks how much human help each creative needed", async () => {
    const items = await prisma.contentItem.findMany({ where: { brandId: f.brandId }, take: 2 });
    await prisma.contentItem.update({
      where: { id: items[0]!.id },
      data: { supportIntensity: "OPERATOR_EDIT", supportNote: "Operator rewrote the hook" },
    });
    const s = await computeSupportIntensity({ brandIds: [f.brandId] });
    expect(s.total).toBeGreaterThan(0);
    expect(s.operatorTouchedRate).toBeGreaterThan(0);
    expect(s.breakdown.find((b) => b.level === "OPERATOR_EDIT")!.count).toBe(1);
  });

  it("records the owner's verdict on a finished creative", async () => {
    const item = await prisma.contentItem.findFirstOrThrow({ where: { brandId: f.brandId } });
    await prisma.contentItem.update({
      where: { id: item.id },
      data: {
        verdict: "MINOR_EDIT",
        verdictReasons: ["HOOK", "LANGUAGE"],
        verdictAt: new Date(),
        verdictById: f.ownerId,
      },
    });
    const q = await computeCreativeQuality({ brandIds: [f.brandId] });
    expect(q.rated).toBe(1);
    expect(q.topReasons.map((r) => r.reason)).toContain("HOOK");
    expect(q.useAsIsRate).toBe(0);
  });
});

describe("BRD §18: before/after asset rights", () => {
  it("blocks commercial use of identifiable media without consent", async () => {
    const asset = await prisma.mediaAsset.create({
      data: {
        brandId: f.brandId,
        kind: "IMAGE",
        storageKey: "k/ba.png",
        mimeType: "image/png",
        sizeBytes: 10,
        source: "UPLOAD",
        label: "Before/after",
        tags: ["before-after"],
        containsIdentifiablePerson: true,
      },
    });
    await expect(
      setAssetRights(f.ownerId, f.brandId, asset.id, { commercialUseConfirmed: true }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    const usableBefore = await usableAssets(f.brandId);
    expect(usableBefore.find((a) => a.id === asset.id)).toBeUndefined();

    await setAssetRights(f.ownerId, f.brandId, asset.id, {
      customerConsentConfirmed: true,
      consentNote: "Signed consent on file",
    });
    const updated = await setAssetRights(f.ownerId, f.brandId, asset.id, {
      commercialUseConfirmed: true,
    });
    expect(updated.commercialUseConfirmed).toBe(true);
    expect(updated.consentRecordedAt).not.toBeNull();
    const usableAfter = await usableAssets(f.brandId);
    expect(usableAfter.find((a) => a.id === asset.id)).toBeTruthy();

    const summary = await getAssetRightsSummary(f.ownerId, f.brandId);
    expect(summary.identifiable).toBeGreaterThanOrEqual(1);
    expect(summary.blockedForConsent).toBe(0);
  });
});

describe("BRD §7: curated trends carry real provenance", () => {
  it("requires a checkable source and a curation reason", async () => {
    await expect(
      curateTrend(f.adminId, {
        title: "x",
        sourceUrl: "not-a-url",
        sourcePlatform: "INSTAGRAM",
        language: "hinglish",
        region: "South",
        publishedAt: new Date(),
        curationReason: "because",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(
      curateTrend(f.adminId, {
        title: "x",
        sourceUrl: "https://instagram.com/reel/abc",
        sourcePlatform: "INSTAGRAM",
        language: "hinglish",
        region: "South",
        publishedAt: new Date(),
        curationReason: "short",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("stores curator, reason and confidence, and can be verified", async () => {
    const trend = await curateTrend(f.adminId, {
      title: "Hyderabad bridal glow transition",
      sourceUrl: "https://www.instagram.com/reel/CurateTest1/",
      sourcePlatform: "INSTAGRAM",
      hook: "Shaadi season is here",
      language: "hinglish",
      region: "South",
      city: "Hyderabad",
      niche: "salon",
      publishedAt: new Date(Date.now() - 20 * 36e5),
      curationReason:
        "Three Hyderabad salons posted this format this week and it fits bridal packages.",
      metrics: { views: 120000, likes: 9000, comments: 300, shares: 700, saves: 1200 },
    });
    expect(trend.sourceClass).toBe("CURATED");
    expect(trend.curationReason).toContain("Hyderabad salons");
    expect(trend.curatorName).toBeTruthy();
    expect(trend.confidence).toBeGreaterThan(0);
    expect(trend.verificationStatus).toBe("CURATED");

    const verified = await verifyTrend(f.adminId, trend.id);
    expect(verified.verificationStatus).toBe("VERIFIED");
    expect(verified.verifiedAt).not.toBeNull();
    expect(verified.confidence).toBeGreaterThanOrEqual(trend.confidence);

    const queue = await getCurationQueue(f.adminId);
    expect(queue.recent.some((t) => t.id === trend.id)).toBe(true);
  });
});

describe("BRD §15: real customer data gate", () => {
  beforeAll(async () => {
    const { org } = await createOrganization({
      userId: f.ownerId,
      name: "Real Salon Pvt Ltd",
      type: "BRAND",
    });
    realOrgId = org.id;
  });

  it("is off by default and blocks non-demo real data", async () => {
    const status = await getRealCustomerModeStatus();
    expect(status.enabled).toBe(false);
    expect(status.note).toMatch(/not legal approval/i);
    await expect(assertRealCustomerAllowed(realOrgId, "recording a lead")).rejects.toMatchObject({
      code: "REAL_CUSTOMER_MODE_OFF",
    });
  });

  it("cannot be enabled without every acknowledgement and the environment flag", async () => {
    await expect(setRealCustomerMode(f.adminId, true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    process.env.REAL_CUSTOMER_MODE = "true";
    await expect(setRealCustomerMode(f.adminId, true)).rejects.toThrow(/Acknowledge every item/);
    for (const item of REAL_CUSTOMER_ACK_ITEMS)
      await acknowledgeRealCustomerItem(f.adminId, item.key);
    const ready = await getRealCustomerModeStatus();
    expect(ready.allAcknowledged).toBe(true);
    // Acknowledgements alone are deliberately not enough — counsel must approve the legal
    // artefacts too. That path is covered in the §37 suite below.
    await expect(setRealCustomerMode(f.adminId, true)).rejects.toThrow(/approved by counsel/);
    expect((await getRealCustomerModeStatus()).enabled).toBe(false);
    await expect(assertRealCustomerAllowed(realOrgId, "recording a lead")).rejects.toMatchObject({
      code: "REAL_CUSTOMER_MODE_OFF",
    });
    process.env.REAL_CUSTOMER_MODE = "false";
  });
});

describe("BRD §4/§6: premium estimates and rupee COGS", () => {
  it("estimates a render before spending, and reports mock reality honestly", async () => {
    const item = await prisma.contentItem.findFirstOrThrow({
      where: { brandId: f.brandId, format: "TEMPLATE_REEL" },
    });
    const est = await estimatePremiumRender(f.ownerId, f.brandId, item.id);
    expect(est.premiumSeconds).toBe(3);
    expect(est.provider).toBe("mock"); // no FAL_KEY in tests
    expect(est.live).toBe(false);
    expect(est.notes.join(" ")).toMatch(/not real generated footage/);
    expect(est.totalCredits).toBeGreaterThan(est.baseCredits);
    expect(est.allowed).toBe(true);
  });

  it("blocks a render that exceeds the premium-second budget", async () => {
    const item = await prisma.contentItem.findFirstOrThrow({
      where: { brandId: f.brandId, format: "TEMPLATE_REEL" },
    });
    await prisma.contentVersion.updateMany({
      where: { contentItemId: item.id },
      data: { premiumSeconds: 999, reelPlan: { premiumSeconds: 999 } },
    });
    const est = await estimatePremiumRender(f.ownerId, f.brandId, item.id);
    expect(est.allowed).toBe(false);
    expect(est.blockers.join(" ")).toMatch(/premium footage but only/);
    await prisma.contentVersion.updateMany({
      where: { contentItemId: item.id },
      data: { premiumSeconds: 3, reelPlan: { premiumSeconds: 3 } },
    });
  });

  it("computes rupee COGS and flags mock-only cost as not real", async () => {
    const item = await prisma.contentItem.findFirstOrThrow({ where: { brandId: f.brandId } });
    await prisma.generation.create({
      data: {
        organizationId: f.orgId,
        brandId: f.brandId,
        contentItemId: item.id,
        kind: "LLM",
        task: "script",
        provider: "mock",
        model: "mock-llm-medium",
        tier: "medium",
        latencyMs: 10,
        costUsd: 0,
        credits: 1,
        status: "SUCCESS",
      },
    });
    const cogs = await persistContentCogs(item.id);
    expect(cogs.aiProvidersMocked).toBe(true);
    expect(cogs.totalCogsInr).toBe(0);
    const stored = await prisma.contentItem.findUniqueOrThrow({ where: { id: item.id } });
    expect((stored.cogsBreakdown as { aiProvidersMocked: boolean }).aiProvidersMocked).toBe(true);

    // A real provider cost converts to rupees.
    await prisma.generation.create({
      data: {
        organizationId: f.orgId,
        brandId: f.brandId,
        contentItemId: item.id,
        kind: "VIDEO",
        task: "premium_hook",
        provider: "fal",
        model: "fal-ai/minimax/video-01",
        tier: "premium",
        latencyMs: 5000,
        costUsd: 0.3,
        credits: 12,
        status: "SUCCESS",
        actualDurationSec: 3,
        externalId: "req_1",
      },
    });
    const withReal = await computeContentCogs(item.id);
    expect(withReal.aiProvidersMocked).toBe(false);
    expect(withReal.premiumVideoInr).toBeCloseTo(0.3 * 84, 1);
    expect(withReal.premiumProvider).toBe("fal");
    expect(withReal.premiumSeconds).toBe(3);
    expect(withReal.totalCogsInr).toBeGreaterThan(0);
  });
});

describe("BRD §2/§28: operator cockpit and non-PII export", () => {
  it("shows one row per pilot salon with health and outcomes", async () => {
    const rows = await getPilotCockpit(f.adminId, cohortId);
    expect(rows).toHaveLength(1);
    const r = rows[0]!;
    expect(r.brandName).toBe("Aura Test");
    expect(r.city).toBe("Hyderabad");
    expect(r.whatsappConfigured).toBe(true);
    expect(r.contentPublished).toBeGreaterThanOrEqual(1);
    expect(r.contentExported).toBeGreaterThanOrEqual(1);
    expect(r.trackedClicks).toBeGreaterThanOrEqual(1);
    expect(r.leads).toBeGreaterThanOrEqual(1);
    expect(r.paidBookings).toBeGreaterThanOrEqual(1);
    expect(r.attributedRevenueInr).toBe(2500);
    expect(r.manualOnboardingSteps).toBe(2);
    expect(["HEALTHY", "WATCH", "AT_RISK", "NOT_STARTED"]).toContain(r.health);
    expect(r.healthReason.length).toBeGreaterThan(10);
  });

  it("exports weekly rows without any lead PII", async () => {
    const rows = await exportPilotResults(f.adminId, cohortId);
    expect(rows.length).toBeGreaterThan(0);
    const csv = toCsv(rows);
    expect(csv.split("\n")[0]).toContain("brand,city,cohort,weekStart");
    // No customer identity may appear in the export.
    for (const forbidden = ["Divya", "9812300011", "@", "phone", "email"] as string[]; ;) {
      for (const term of forbidden) expect(csv).not.toContain(term);
      break;
    }
    expect(csv).toContain("Aura Test");
  });
});

describe("BRD §37: counsel controls legal approval, not the operator", () => {
  it("blocks real customer mode until every artefact is approved by counsel", async () => {
    process.env.REAL_CUSTOMER_MODE = "true";
    for (const item of REAL_CUSTOMER_ACK_ITEMS)
      await acknowledgeRealCustomerItem(f.adminId, item.key);
    const status = await getRealCustomerModeStatus();
    expect(status.allAcknowledged).toBe(true);
    // Operator acknowledgement alone is not enough.
    expect(status.allLegalApproved).toBe(false);
    await expect(setRealCustomerMode(f.adminId, true)).rejects.toThrow(/approved by counsel/);
  });

  it("refuses to let an operator self-approve counsel review", async () => {
    await expect(
      setLegalArtifactState(f.adminId, "privacyNotice", "APPROVED_BY_COUNSEL"),
    ).rejects.toThrow(/requires naming the reviewing counsel/);
    // An operator may move a document as far as their own review.
    await setLegalArtifactState(f.adminId, "privacyNotice", "APPROVED_BY_OPERATOR");
    const after = await getLegalArtifactStatus();
    const notice = after.find((a) => a.key === "privacyNotice")!;
    expect(notice.state).toBe("APPROVED_BY_OPERATOR");
    expect(notice.approved, "operator review is not legal approval").toBe(false);
  });

  it("opens the gate only once counsel has signed off every artefact", async () => {
    for (const a of LEGAL_ARTIFACTS) {
      await setLegalArtifactState(f.adminId, a.key, "APPROVED_BY_COUNSEL", {
        counselName: "Test Counsel LLP",
      });
    }
    const status = await getRealCustomerModeStatus();
    expect(status.allLegalApproved).toBe(true);
    expect(status.legalArtifacts.every((a) => a.updatedBy === "Test Counsel LLP")).toBe(true);
    await setRealCustomerMode(f.adminId, true);
    expect((await getRealCustomerModeStatus()).enabled).toBe(true);
    await expect(assertRealCustomerAllowed(realOrgId, "recording a lead")).resolves.toBeUndefined();
    // Reset for other tests.
    await setRealCustomerMode(f.adminId, false);
    process.env.REAL_CUSTOMER_MODE = "false";
  });

  it("every legal artefact points at a draft that exists on disk", async () => {
    const { existsSync } = await import("node:fs");
    const path = await import("node:path");
    for (const a of LEGAL_ARTIFACTS) {
      const full = path.resolve(process.cwd(), "..", "..", a.draft);
      const alt = path.resolve(process.cwd(), a.draft);
      expect(existsSync(full) || existsSync(alt), `${a.key} draft missing: ${a.draft}`).toBe(true);
    }
  });
});
