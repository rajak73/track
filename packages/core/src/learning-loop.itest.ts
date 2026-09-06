import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { computeSignals, scoreCandidate } from "@growthos/analytics";
import { createFixture, type Fixture } from "./test-helpers";
import { loadBrandSignals } from "./recommendation-service";

let f: Fixture;
beforeAll(async () => {
  f = await createFixture();
}, 120000);

/**
 * BRD §27: the learning loop must demonstrably change ranking from real history,
 * and must not manufacture statistical certainty from a tiny sample (BR-025).
 */
describe("recommendation learning loop", () => {
  const candidate = {
    trendScore: 70,
    brandRelevance: 70,
    format: "TEMPLATE_REEL",
    language: "hinglish",
    trendCategory: "beauty",
    industry: "salon",
  };

  it("starts on cohort priors and says so when there is no history", async () => {
    const signals = await loadBrandSignals(f.brandId);
    const initial = scoreCandidate(candidate, signals);
    expect(signals.sample).toBe(0);
    expect(initial.usesBrandHistory).toBe(false);
    expect(initial.explanation).toMatch(/cohort benchmarks/);
    expect(initial.confidence).toBeLessThan(0.5);
  });

  it("does not claim brand-specific certainty from one or two posts", async () => {
    // Two posts is below MIN_SAMPLE_FOR_BRAND_SIGNAL — ranking must stay on priors.
    const thin = computeSignals(
      [
        {
          contentFormat: "TEMPLATE_REEL",
          language: "hinglish",
          hookType: "TRANSFORMATION",
          trendCategory: "beauty",
          publishHourLocal: 19,
          views: 4000,
          leads: 9,
          conversions: 3,
          revenue: 9000,
          generationCredits: 6,
        },
        {
          contentFormat: "TEMPLATE_REEL",
          language: "hinglish",
          hookType: "TRANSFORMATION",
          trendCategory: "beauty",
          publishHourLocal: 19,
          views: 4200,
          leads: 8,
          conversions: 2,
          revenue: 8000,
          generationCredits: 6,
        },
      ],
      [],
    );
    const scored = scoreCandidate(candidate, thin);
    expect(scored.usesBrandHistory).toBe(false);
    expect(scored.explanation).toMatch(/not enough brand data yet/);
    // Confidence may rise slightly with sample size but must stay well short of certainty.
    expect(scored.confidence).toBeLessThan(0.75);
  });

  it("raises the score and changes the explanation once real history exists", async () => {
    const before = scoreCandidate(candidate, await loadBrandSignals(f.brandId));

    // Record five approvals plus strong booking/revenue outcomes for template reels.
    const trend = await prisma.trend.create({
      data: {
        sourceProvider: "MANUAL",
        sourceExternalId: "learn-1",
        sourcePlatform: "INSTAGRAM",
        title: "Transformation trend",
        category: "beauty",
        publishedAt: new Date(),
        sourceClass: "CURATED",
      },
    });
    for (let i = 0; i < 5; i++) {
      const opp = await prisma.contentOpportunity.create({
        data: {
          brandId: f.brandId,
          trendId: trend.id,
          title: `opp ${i}`,
          reason: "r",
          hook: "h",
          concept: "c",
          format: "TEMPLATE_REEL",
          targetAudience: "a",
          language: "hinglish",
          cta: "Book on WhatsApp",
          status: "PUBLISHED",
          decidedAt: new Date(),
        },
      });
      const item = await prisma.contentItem.create({
        data: {
          brandId: f.brandId,
          opportunityId: opp.id,
          title: `item ${i}`,
          format: "TEMPLATE_REEL",
          language: "hinglish",
          attributionCode: `learn000${i}`,
          status: "PUBLISHED",
          publishedAt: new Date(),
        },
      });
      const account = await prisma.socialAccount.upsert({
        where: {
          brandId_platform_handle: { brandId: f.brandId, platform: "INSTAGRAM", handle: "learn" },
        },
        update: {},
        create: { brandId: f.brandId, platform: "INSTAGRAM", handle: "learn" },
      });
      const pub = await prisma.publication.create({
        data: {
          contentItemId: item.id,
          socialAccountId: account.id,
          platform: "INSTAGRAM",
          idempotencyKey: `learn-${i}`,
          scheduledFor: new Date(),
          status: "PUBLISHED",
          publishedAt: new Date(),
        },
      });
      await prisma.contentPerformanceRecord.create({
        data: {
          brandId: f.brandId,
          contentItemId: item.id,
          publicationId: pub.id,
          organizationId: f.orgId,
          trendId: trend.id,
          trendCategory: "beauty",
          industry: "salon",
          language: "hinglish",
          hook: "Transformation hook",
          hookType: "TRANSFORMATION",
          contentFormat: "TEMPLATE_REEL",
          platform: "INSTAGRAM",
          publishedAt: new Date(),
          publishHourLocal: 19,
          publishWeekday: 3,
          objective: "BOOKINGS",
          views: 5000,
          leads: 8,
          conversions: 3,
          revenue: 7500,
          generationCredits: 6,
        },
      });
    }
    // Weak-performing image posts give the comparison something to move against.
    for (let i = 0; i < 4; i++) {
      const item = await prisma.contentItem.create({
        data: {
          brandId: f.brandId,
          title: `img ${i}`,
          format: "IMAGE",
          language: "en",
          attributionCode: `learnimg${i}`,
          status: "PUBLISHED",
          publishedAt: new Date(),
        },
      });
      const account = await prisma.socialAccount.findFirstOrThrow({
        where: { brandId: f.brandId },
      });
      const pub = await prisma.publication.create({
        data: {
          contentItemId: item.id,
          socialAccountId: account.id,
          platform: "INSTAGRAM",
          idempotencyKey: `learnimg-${i}`,
          scheduledFor: new Date(),
          status: "PUBLISHED",
          publishedAt: new Date(),
        },
      });
      await prisma.contentPerformanceRecord.create({
        data: {
          brandId: f.brandId,
          contentItemId: item.id,
          publicationId: pub.id,
          organizationId: f.orgId,
          trendCategory: "beauty",
          industry: "salon",
          language: "en",
          hook: "Static hook",
          hookType: "STATEMENT",
          contentFormat: "IMAGE",
          platform: "INSTAGRAM",
          publishedAt: new Date(),
          publishHourLocal: 11,
          publishWeekday: 2,
          objective: "AWARENESS",
          views: 3000,
          leads: 1,
          conversions: 0,
          revenue: 0,
          generationCredits: 2,
        },
      });
    }

    const after = scoreCandidate(candidate, await loadBrandSignals(f.brandId));
    expect(after.usesBrandHistory).toBe(true);
    expect(after.score).toBeGreaterThan(before.score);
    expect(after.confidence).toBeGreaterThan(before.confidence);
    // The explanation must now cite this brand's own results, not cohort priors.
    expect(after.explanation).not.toMatch(/cohort benchmarks/);
    expect(after.explanation).toMatch(/average leads per post/);
    // RULE-06: still no causal language.
    expect(after.explanation).not.toMatch(/generated ₹|caused|guaranteed/i);

    // The weaker format must rank below the proven one.
    const weak = scoreCandidate(
      { ...candidate, format: "IMAGE", language: "en" },
      await loadBrandSignals(f.brandId),
    );
    expect(weak.score).toBeLessThan(after.score);
  }, 120000);
});
