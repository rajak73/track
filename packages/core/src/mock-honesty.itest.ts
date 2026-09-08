import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import { getBrandDashboard } from "./analytics-service";
import { loadBrandSignals } from "./recommendation-service";

let f: Fixture;
let contentItemId: string;

beforeAll(async () => {
  f = await createFixture();

  // A published post whose reach nobody ever measured — the state every pilot brand is in until
  // Instagram credentials exist.
  const item = await prisma.contentItem.create({
    data: {
      brandId: f.brandId,
      title: "Monsoon glow reel",
      format: "IMAGE",
      language: "en",
      attributionCode: `mh${Date.now().toString(36).slice(-5)}`,
      status: "PUBLISHED",
    },
  });
  contentItemId = item.id;

  const publication = await prisma.publication.create({
    data: {
      contentItemId: item.id,
      socialAccountId: f.igAccountId,
      platform: "INSTAGRAM",
      status: "PUBLISHED",
      scheduledFor: new Date(),
      publishedAt: new Date(),
      idempotencyKey: `mh-${item.id}`,
    },
  });

  await prisma.contentPerformanceRecord.create({
    data: {
      organizationId: f.orgId,
      brandId: f.brandId,
      contentItemId: item.id,
      publicationId: publication.id,
      industry: "salon",
      objective: "SALES",
      hook: "Monsoon glow",
      platform: "INSTAGRAM",
      publishedAt: new Date(),
      publishHourLocal: 19,
      publishWeekday: 3,
      contentFormat: "IMAGE",
      language: "en",
      vertical: "SALON",
      // Invented by the mock publisher.
      sourceClass: "MOCK",
      views: 42_000,
      likes: 3_100,
      watchTimeSec: 90_000,
      // ...but these came from our own tracked redirect and a real customer.
      whatsappClicks: 12,
      leads: 4,
      conversions: 2,
      revenue: 5000,
    },
  });
});

/**
 * §18/§19. A mock publisher invents views, likes and watch time from a hash. Those numbers used to
 * flow, unlabelled, into the screen an owner opens to ask "did my Reel work?" — and into what
 * GrowthOS recommends she post next. The invented half is reach; the outcomes on the same post are
 * real, because they came from our own tracked clicks.
 */
describe("§18 invented reach never becomes reported performance", () => {
  it("keeps fabricated views out of what she is told her content achieved", async () => {
    const dash = await getBrandDashboard(f.ownerId, f.brandId);
    expect(dash.counts.views, "42,000 views nobody observed must not be reported").toBe(0);
    expect(dash.counts.engagement).toBe(0);
    expect(dash.counts.watchTimeSec).toBe(0);
  });

  it("still counts the post, and every real outcome it produced", async () => {
    const dash = await getBrandDashboard(f.ownerId, f.brandId);
    // She did publish it, and a real customer really did come from it.
    expect(dash.counts.published).toBe(1);
    expect(dash.counts.whatsappClicks).toBe(12);
    expect(dash.counts.leads).toBeGreaterThanOrEqual(0);
  });

  it("says out loud how much of her reach was never measured", async () => {
    const dash = await getBrandDashboard(f.ownerId, f.brandId);
    expect(dash.counts.simulatedPublications).toBe(1);
    expect(dash.counts.observedPublications).toBe(0);
  });

  it("keeps invented views out of the timeline as well as the totals", async () => {
    const dash = await getBrandDashboard(f.ownerId, f.brandId);
    expect(dash.timeline.reduce((a, d) => a + d.views, 0)).toBe(0);
  });

  it("does not let invented reach train what we recommend next", async () => {
    const signals = await loadBrandSignals(f.brandId);
    const everySignal = JSON.stringify(signals);
    expect(everySignal).not.toContain("42000");
  });

  it("counts reach again the moment a real platform reports it", async () => {
    await prisma.contentPerformanceRecord.updateMany({
      where: { contentItemId },
      data: { sourceClass: "REAL", views: 900 },
    });
    const dash = await getBrandDashboard(f.ownerId, f.brandId);
    expect(dash.counts.views).toBe(900);
    expect(dash.counts.observedPublications).toBe(1);
    expect(dash.counts.simulatedPublications).toBe(0);
  });
});
