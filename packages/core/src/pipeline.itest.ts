import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import { classifyAndScoreTrend, listTrendsForBrand, submitTrendUrl } from "./trends/service";
import { decideOpportunity, generateOpportunities, listOpportunities } from "./opportunities";
import { generateFinal, generatePreview, regeneratePart } from "./content/generation";
import { localizeContent } from "./content/localization";
import {
  cancelSchedule,
  duplicateContent,
  scheduleContent,
  updateVersion,
} from "./content/service";
import {
  findDuePublications,
  processPublication,
  syncPublicationMetrics,
} from "./content/publishing";
import {
  createLead,
  createTrackingLinkInternal,
  recordClick,
  recordConversion,
  recordRevenue,
} from "./attribution";
import { syncBrandPerformance } from "./performance";
import { loadBrandSignals } from "./recommendation-service";
import { getBrandDashboard, getRevenueAttribution } from "./analytics-service";
import { getCreditBalance, grantCredits } from "./credits";
import { sendOpportunityDigest, handleInboundWhatsApp } from "./whatsapp-service";
import { addCompetitor, getCompetitorIntelligence } from "./competitors";
import { createCheckout, completeMockCheckout } from "./billing";

let f: Fixture;
beforeAll(async () => {
  f = await createFixture({ withTrends: true });
  await grantCredits({
    organizationId: f.orgId,
    credits: 500,
    reason: "ADJUSTMENT",
    description: "test credits",
  });
}, 120000);

describe("trend engine", () => {
  it("ingests seeded trends, classifies, scores and computes brand fit", async () => {
    const trends = await listTrendsForBrand(f.ownerId, f.brandId, { sort: "fit" });
    expect(trends.length).toBeGreaterThan(15);
    expect(trends[0]!.brandFit).not.toBeNull();
    expect(trends[0]!.brandFit!.overall).toBeGreaterThan(
      trends[trends.length - 1]!.brandFit!.overall,
    );
    const statuses = new Set(trends.map((t) => t.trendStatus));
    expect(statuses.size).toBeGreaterThanOrEqual(3);
    const beauty = trends.filter((t) => t.industries.includes("beauty"));
    expect(beauty[0]!.brandFit!.nicheRelevance).toBeGreaterThanOrEqual(90);
  });
  it("user-submitted URLs become private, scored trends", async () => {
    const t = await submitTrendUrl(
      f.ownerId,
      f.brandId,
      "https://www.instagram.com/reel/AbC123xyz/",
      "Transition idea",
    );
    expect(t.organizationId).toBe(f.orgId);
    expect(t.overallTrendScore).toBeGreaterThan(0);
    const rescored = await classifyAndScoreTrend(t.id, f.orgId);
    expect(rescored.scoreBreakdown).toHaveProperty("velocity");
  });
});

describe("opportunities → generation → publishing → attribution", () => {
  let oppId: string;
  let contentId: string;
  let publicationId: string;
  let waCode: string;

  it("generates explainable opportunities via the creative router", async () => {
    const opps = await generateOpportunities(f.brandId, { limit: 5 });
    expect(opps.length).toBe(5);
    for (const o of opps) {
      expect(o.hook.length).toBeGreaterThan(5);
      expect(o.explanation).toMatch(/cohort benchmarks|leads per post/);
      expect(["GENERATIVE_VIDEO", "AI_UGC"]).not.toContain(o.format); // no expensive formats without justification/consent
      expect((o.scoreBreakdown as { routing: string[] }).routing.length).toBeGreaterThan(0);
    }
    oppId = opps[0]!.id;
  }, 60000);

  it("records swipe decisions with rejection reasons and enforces permissions", async () => {
    const list = await listOpportunities(f.ownerId, f.brandId, "PROPOSED");
    await expect(
      decideOpportunity(f.viewerId, f.brandId, list[1]!.id, { decision: "REJECT" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const rejected = await decideOpportunity(f.editorId, f.brandId, list[1]!.id, {
      decision: "REJECT",
      rejectionReason: "WRONG_TONE",
      note: "too salesy",
    });
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.rejectionReason).toBe("WRONG_TONE");
    const saved = await decideOpportunity(f.editorId, f.brandId, list[2]!.id, { decision: "SAVE" });
    expect(saved.status).toBe("SAVED");
    const edited = await decideOpportunity(f.ownerId, f.brandId, oppId, {
      decision: "EDIT",
      edits: { hook: "Custom hook for Mumbai", format: "TEMPLATE_REEL", language: "hinglish" },
    });
    expect(edited.status).toBe("APPROVED");
    expect(edited.hook).toBe("Custom hook for Mumbai");
    expect(edited.language).toBe("hinglish");
  });

  it("stage 1: cheap preview creates content + version 1 with script and preview frames", async () => {
    const before = await getCreditBalance(f.orgId);
    const { item, version } = await generatePreview(oppId, { userId: f.editorId });
    contentId = item.id;
    expect(item.status).toBe("NEEDS_APPROVAL");
    expect(version.version).toBe(1);
    expect((version.script as unknown[]).length).toBeGreaterThanOrEqual(3);
    const v = await prisma.contentVersion.findUniqueOrThrow({ where: { id: version.id } });
    expect(v.previewAssetIds.length).toBeGreaterThanOrEqual(3);
    expect(v.hook).toBe("Custom hook for Mumbai");
    const after = await getCreditBalance(f.orgId);
    expect(before - after).toBeGreaterThanOrEqual(1);
    expect(before - after).toBeLessThanOrEqual(3);
    const gens = await prisma.generation.findMany({ where: { contentItemId: contentId } });
    expect(gens[0]).toMatchObject({ provider: "mock", kind: "LLM", status: "SUCCESS" });
  }, 60000);

  it("editing creates new versions and never destroys previous ones; localization adds cultural notes", async () => {
    const v2 = await updateVersion(f.editorId, f.brandId, contentId, {
      caption: "Edited caption",
      note: "manual",
    });
    expect(v2.version).toBe(2);
    const v3 = await localizeContent(f.editorId, f.brandId, contentId, {
      language: "hi",
      region: "Delhi",
    });
    expect(v3.version).toBe(3);
    expect(v3.language).toBe("hi");
    expect(v3.culturalNotes.length).toBeGreaterThan(0);
    expect(v3.localizedFromId).toBe(v2.id);
    await expect(
      localizeContent(f.editorId, f.brandId, contentId, { language: "ta" }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    const v4 = await regeneratePart(f.editorId, f.brandId, contentId, "hook");
    expect(v4.version).toBe(4);
    expect(await prisma.contentVersion.count({ where: { contentItemId: contentId } })).toBe(4);
    await expect(
      updateVersion(f.viewerId, f.brandId, contentId, { caption: "x" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }, 60000);

  it("stage 2: final render produces an MP4 via ffmpeg and consumes format credits", async () => {
    const before = await getCreditBalance(f.orgId);
    const r = await generateFinal(contentId, { userId: f.editorId });
    expect(r.item.status).toBe("APPROVED");
    const video = r.assets.find((a) => a.kind === "VIDEO");
    expect(video).toBeTruthy();
    expect(video!.sizeBytes).toBeGreaterThan(10_000);
    expect(before - (await getCreditBalance(f.orgId))).toBe(r.credits);
    expect(r.credits).toBeGreaterThanOrEqual(6);
  }, 120000);

  it("schedules idempotently and refuses unrendered content / foreign accounts", async () => {
    const when = new Date(Date.now() - 60_000);
    const s1 = await scheduleContent(f.ownerId, f.brandId, contentId, {
      scheduledAt: when,
      timezone: "Asia/Kolkata",
      socialAccountIds: [f.igAccountId],
    });
    const s2 = await scheduleContent(f.ownerId, f.brandId, contentId, {
      scheduledAt: when,
      timezone: "Asia/Kolkata",
      socialAccountIds: [f.igAccountId],
    });
    expect(s1.publications[0]!.id).toBe(s2.publications[0]!.id);
    expect(s1.item.status).toBe("SCHEDULED");
    publicationId = s1.publications[0]!.id;
    const otherAcc = await prisma.socialAccount.create({
      data: { brandId: f.otherBrandId, platform: "INSTAGRAM", handle: "foreign" },
    });
    await expect(
      scheduleContent(f.ownerId, f.brandId, contentId, {
        scheduledAt: when,
        timezone: "Asia/Kolkata",
        socialAccountIds: [otherAcc.id],
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    const dup = await duplicateContent(f.editorId, f.brandId, contentId);
    await expect(
      scheduleContent(f.ownerId, f.brandId, dup.id, {
        scheduledAt: when,
        timezone: "Asia/Kolkata",
        socialAccountIds: [f.igAccountId],
      }),
    ).rejects.toThrow(/Render the final/);
    await cancelSchedule(f.ownerId, f.brandId, dup.id).catch(() => undefined);
  });

  it("publishes through the mock publisher with retries and never double-publishes", async () => {
    const version = await prisma.contentItem.findUniqueOrThrow({
      where: { id: contentId },
      include: { currentVersion: true },
    });
    await prisma.contentVersion.update({
      where: { id: version.currentVersionId! },
      data: { caption: `${version.currentVersion!.caption} [fail-once]` },
    });
    const due = await findDuePublications();
    expect(due.map((d) => d.id)).toContain(publicationId);
    const first = await processPublication(publicationId);
    expect(first.status).toBe("RETRYING");
    expect(first.attempts).toBe(1);
    await prisma.publication.update({
      where: { id: publicationId },
      data: { scheduledFor: new Date(Date.now() - 1000) },
    });
    const second = await processPublication(publicationId);
    expect(second.status).toBe("PUBLISHED");
    expect(second.externalPostId).toMatch(/^instagram_/);
    const third = await processPublication(publicationId);
    expect(third.externalPostId).toBe(second.externalPostId);
    expect(await prisma.contentItem.findUniqueOrThrow({ where: { id: contentId } })).toMatchObject({
      status: "PUBLISHED",
    });
    expect(
      await prisma.contentOpportunity.findUniqueOrThrow({ where: { id: oppId } }),
    ).toMatchObject({ status: "PUBLISHED" });
    const snap = await syncPublicationMetrics(publicationId);
    expect(snap!.views).toBeGreaterThan(0);
  });

  it("permanent publisher failures mark FAILED without retry", async () => {
    const dup = await duplicateContent(f.editorId, f.brandId, contentId);
    await prisma.contentVersion.updateMany({
      where: { contentItemId: dup.id },
      data: { stage: "FINAL", caption: "bad [fail-always]" },
    });
    const s = await scheduleContent(f.ownerId, f.brandId, dup.id, {
      scheduledAt: new Date(Date.now() - 1000),
      timezone: "Asia/Kolkata",
      socialAccountIds: [f.igAccountId],
    });
    const p = await processPublication(s.publications[0]!.id);
    expect(p.status).toBe("FAILED");
    expect(p.lastError).toMatch(/permanent/);
  });

  it("tracking links → clicks → lead → conversion → revenue attribute to the content", async () => {
    const wa = await createTrackingLinkInternal(f.brandId, {
      kind: "WHATSAPP",
      destinationUrl: "919999999999",
      contentItemId: contentId,
    });
    expect(wa.destinationUrl).toBe("https://wa.me/919999999999");
    waCode = wa.code;
    const web = await createTrackingLinkInternal(f.brandId, {
      kind: "WEBSITE",
      destinationUrl: "https://aura.in/offer",
      contentItemId: contentId,
    });
    expect(web.destinationUrl).toContain("utm_source=growthos");
    const click = await recordClick(wa.code, { userAgent: "test" });
    expect(click!.visitorId).toBeTruthy();
    expect(await recordClick("nonexistent", {})).toBeNull();
    const { lead, attributedContentId } = await createLead(f.brandId, {
      name: "Priya",
      phone: "9876543210",
      visitorId: click!.visitorId,
      source: "WHATSAPP",
    });
    expect(attributedContentId).toBe(contentId);
    expect(lead.firstTouchContentId).toBe(contentId);
    expect(lead.touches).toHaveLength(1);
    const conv = await recordConversion(f.brandId, { leadId: lead.id, value: 1499 });
    expect(conv.contentItemId).toBe(contentId);
    const r1 = await recordRevenue(f.brandId, {
      amount: 1499,
      leadId: lead.id,
      conversionId: conv.id,
      source: "WEBHOOK",
      externalId: "order_1",
    });
    const r2 = await recordRevenue(f.brandId, {
      amount: 1499,
      leadId: lead.id,
      source: "WEBHOOK",
      externalId: "order_1",
    });
    expect(r1.duplicate).toBe(false);
    expect(r2.duplicate).toBe(true);
    expect(r1.event.contentItemId).toBe(contentId);
    // Cross-tenant content ids are ignored
    const foreign = await recordRevenue(f.brandId, {
      amount: 10,
      contentItemId: (
        await prisma.contentItem.create({
          data: {
            brandId: f.otherBrandId,
            title: "x",
            format: "IMAGE",
            attributionCode: "zzzzzzzz",
          },
        })
      ).id,
    });
    expect(foreign.event.contentItemId).toBeNull();
  });

  it("performance dataset + recommendation loop learn from history; dashboard reflects ROI", async () => {
    await syncBrandPerformance(f.brandId);
    const rec = await prisma.contentPerformanceRecord.findUniqueOrThrow({
      where: { publicationId },
    });
    expect(rec).toMatchObject({
      leads: 1,
      conversions: 1,
      revenue: 1499,
      industry: "beauty",
      platform: "INSTAGRAM",
    });
    expect(rec.trendId).toBeTruthy();
    expect(rec.hookType).toBeTruthy();
    const signals = await loadBrandSignals(f.brandId);
    expect(signals.sample).toBe(1);
    expect(signals.approvalRate).toBeGreaterThan(0);
    const dash = await getBrandDashboard(f.ownerId, f.brandId);
    expect(dash.counts.published).toBe(1);
    expect(dash.counts.leads).toBe(1);
    expect(dash.counts.revenue).toBe(1509); // 1499 attributed + 10 unattributed (foreign content id ignored)
    expect(dash.northStar.leadsPerPublished).toBe(1);
    expect(dash.northStar.contentRoi).not.toBeNull();
    expect(dash.top.content[0]!.id).toBe(contentId);
    const rev = await getRevenueAttribution(f.ownerId, f.brandId);
    expect(rev.byContent[0]).toMatchObject({ id: contentId, revenue: 1499 });
    expect(rev.unattributed).toBe(10);
    await expect(getBrandDashboard(f.outsiderId, f.brandId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(waCode).toBeTruthy();
  });
});

describe("whatsapp approval loop", () => {
  it("sends a digest and processes an inbound approval", async () => {
    await generateOpportunities(f.brandId, { limit: 2 });
    const digest = await sendOpportunityDigest(f.brandId, "919999999999");
    expect(digest?.body).toMatch(/content ideas/);
    expect(digest?.relatedIds.length).toBeGreaterThan(0);
    const results = await handleInboundWhatsApp({
      from: "919999999999",
      to: "biz",
      text: "approve 1",
      id: "wamid.test.1",
    });
    expect(results[0]).toMatchObject({
      handled: true,
      action: "APPROVE",
      opportunityId: digest!.relatedIds[0],
    });
    expect(
      await prisma.contentOpportunity.findUniqueOrThrow({ where: { id: digest!.relatedIds[0]! } }),
    ).toMatchObject({ status: "APPROVED", source: "WHATSAPP" });
    const again = await handleInboundWhatsApp({
      from: "919999999999",
      to: "biz",
      text: "approve 1",
      id: "wamid.test.1",
    });
    expect(again[0]).toMatchObject({ duplicate: true });
    const reject = await handleInboundWhatsApp({
      from: "919999999999",
      to: "biz",
      text: "reject 2 too generic",
      id: "wamid.test.2",
    });
    if (reject[0]?.handled)
      expect(
        await prisma.contentOpportunity.findUniqueOrThrow({
          where: { id: digest!.relatedIds[1]! },
        }),
      ).toMatchObject({ status: "REJECTED", rejectionReason: "TOO_GENERIC" });
  }, 60000);
});

describe("competitors & billing", () => {
  it("adds competitors and derives insights", async () => {
    await addCompetitor(f.ownerId, f.brandId, {
      name: "GlowCo",
      platform: "INSTAGRAM",
      handle: "@glowco",
    });
    await addCompetitor(f.ownerId, f.brandId, {
      name: "DermX",
      platform: "INSTAGRAM",
      handle: "@dermx",
    });
    const intel = await getCompetitorIntelligence(f.ownerId, f.brandId);
    expect(intel.competitors).toHaveLength(2);
    expect(intel.competitors[0]!.recentPosts.length).toBeGreaterThan(0);
    expect(intel.insights.length).toBeGreaterThan(0);
    await expect(
      addCompetitor(f.viewerId, f.brandId, { name: "X", platform: "INSTAGRAM", handle: "@x" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("mock checkout upgrades plan and grants credits idempotently", async () => {
    const before = await getCreditBalance(f.orgId);
    const c = await createCheckout(f.ownerId, f.orgId, { kind: "PLAN", itemKey: "BUSINESS" });
    expect(c.free).toBe(false);
    expect(c.checkoutUrl).toContain("mock-checkout");
    await completeMockCheckout(f.ownerId, c.order.id);
    await completeMockCheckout(f.ownerId, c.order.id);
    expect(await getCreditBalance(f.orgId)).toBe(before + 700);
    expect(
      await prisma.subscription.findUniqueOrThrow({ where: { organizationId: f.orgId } }),
    ).toMatchObject({ plan: "BUSINESS" });
    await expect(
      createCheckout(f.viewerId, f.orgId, { kind: "CREDIT_PACK", itemKey: "PACK_100" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
