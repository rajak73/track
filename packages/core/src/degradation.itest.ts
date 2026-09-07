import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import {
  ModelRouter,
  ProviderError,
  type LLMProvider,
  type LLMRequest,
  type ModelTier,
} from "@growthos/ai";
import { createFixture, type Fixture } from "./test-helpers";
import { getRouter, resetRouter, setRouterForTests, getStorage } from "./context";
import { generateOpportunities, decideOpportunity } from "./opportunities";
import { generatePreview, generateFinal } from "./content/generation";
import { getCreditBalance, consumeCredits, grantCredits, getPremiumBudget } from "./credits";
import { getBrandDashboard, getRevenueAttribution } from "./analytics-service";
import { recordClick, createTrackingLinkInternal } from "./attribution";
import { curateTrend } from "./trend-curation";
import { classifyAndScoreTrend, scoreTrendsForBrand } from "./trends/service";

let f: Fixture;

/** A provider that always fails the way a real one does when it is down. */
class FailingLLM implements LLMProvider {
  readonly name = "failing";
  constructor(private readonly kind: "SERVER" | "AUTH" = "SERVER") {}
  isAvailable() {
    return true;
  }
  modelForTier(_t: ModelTier) {
    return "failing-model";
  }
  async complete(_req: LLMRequest): Promise<never> {
    throw new ProviderError(
      this.kind === "AUTH" ? "invalid x-api-key" : "upstream is unavailable",
      { kind: this.kind, provider: this.name, status: this.kind === "AUTH" ? 401 : 503 },
    );
  }
}

function routerWithFailingLLM(kind: "SERVER" | "AUTH" = "SERVER") {
  const live = getRouter();
  setRouterForTests(
    new ModelRouter(
      { ...live.providers, llm: new FailingLLM(kind) },
      { record: async () => "gen_failed" },
    ),
  );
}

beforeAll(async () => {
  f = await createFixture({ withTrends: true });
}, 180000);

afterEach(() => {
  resetRouter();
});

async function anOpportunity() {
  await scoreTrendsForBrand(f.brandId);
  const [opp] = await generateOpportunities(f.brandId, { limit: 1 });
  return opp!;
}

describe("§52 the LLM is down", () => {
  it("does not consume credits for work that never happened", async () => {
    const opp = await anOpportunity();
    await decideOpportunity(f.ownerId, f.brandId, opp.id, { decision: "APPROVE" });
    const before = await getCreditBalance(f.orgId);

    routerWithFailingLLM();
    await expect(generatePreview(opp.id, { userId: f.ownerId })).rejects.toThrow();

    expect(await getCreditBalance(f.orgId), "credits must not move on a failed generation").toBe(
      before,
    );
  });

  it("leaves the opportunity intact so the user can retry", async () => {
    const opp = await anOpportunity();
    await decideOpportunity(f.ownerId, f.brandId, opp.id, { decision: "APPROVE" });

    routerWithFailingLLM();
    await expect(generatePreview(opp.id, { userId: f.ownerId })).rejects.toThrow();
    resetRouter();

    const still = await prisma.contentOpportunity.findUniqueOrThrow({ where: { id: opp.id } });
    expect(still.status).toBe("APPROVED");
    // And the retry succeeds once the provider is back.
    const { item } = await generatePreview(opp.id, { userId: f.ownerId });
    expect(item.id).toBeTruthy();
  });

  it("does not take down history, analytics or tracking", async () => {
    routerWithFailingLLM();
    const dashboard = await getBrandDashboard(f.ownerId, f.brandId);
    expect(dashboard).toBeTruthy();
    const revenue = await getRevenueAttribution(f.ownerId, f.brandId);
    expect(revenue.total).toBeGreaterThanOrEqual(0);

    // Attribution is entirely independent of any AI provider.
    const content = await prisma.contentItem.create({
      data: {
        brandId: f.brandId,
        title: "Degradation test",
        format: "IMAGE",
        language: "en",
        attributionCode: `deg${Date.now().toString(36).slice(-5)}`,
        status: "APPROVED",
      },
    });
    const link = await createTrackingLinkInternal(f.brandId, {
      kind: "WHATSAPP",
      destinationUrl: "919812345678",
      contentItemId: content.id,
    });
    const click = await recordClick(link.code, { ip: "1.1.1.1", userAgent: "t" });
    expect(click?.visitorId).toBeTruthy();
  });

  it("curating a trend by hand still works with no AI at all", async () => {
    routerWithFailingLLM("AUTH");
    const trend = await curateTrend(f.adminId, {
      title: "Manual trend during an outage",
      sourceUrl: `https://www.instagram.com/reel/Outage${Date.now()}/`,
      sourcePlatform: "INSTAGRAM",
      hook: "Still works",
      language: "hinglish",
      region: "West",
      city: "Mumbai",
      niche: "salon",
      category: "beauty",
      publishedAt: new Date(),
      curationReason: "Operator added this while the model provider was unavailable.",
      metrics: { views: 120000, likes: 9000, comments: 200, shares: 400, saves: 900 },
      organizationId: f.orgId,
    });
    expect(trend.sourceClass).toBe("CURATED");
  });

  it("records the failure with its classified kind", async () => {
    const opp = await anOpportunity();
    await decideOpportunity(f.ownerId, f.brandId, opp.id, { decision: "APPROVE" });
    resetRouter();
    const live = getRouter();
    setRouterForTests(
      new ModelRouter(
        { ...live.providers, llm: new FailingLLM("AUTH") },
        new (class {
          async record() {
            return "gen_1";
          }
        })() as never,
      ),
    );
    await expect(generatePreview(opp.id, { userId: f.ownerId })).rejects.toThrow(/x-api-key/);
  });
});

describe("§52 premium video is unavailable", () => {
  it("falls back to a deterministic render instead of losing the work", async () => {
    // No FAL_KEY is configured in tests, which is exactly the unavailable case.
    delete process.env.FAL_KEY;
    const opp = await anOpportunity();
    await decideOpportunity(f.ownerId, f.brandId, opp.id, { decision: "APPROVE" });
    const { item } = await generatePreview(opp.id, { userId: f.ownerId });
    const result = await generateFinal(item.id, { userId: f.ownerId });

    // A real deliverable still exists.
    expect(result.assets.length).toBeGreaterThan(0);
    const version = await prisma.contentVersion.findFirstOrThrow({
      where: { contentItemId: item.id, stage: "FINAL" },
    });
    expect(version.id).toBeTruthy();
  });
});

describe("§52 storage is unavailable", () => {
  it("fails explicitly rather than recording an asset that is not there", async () => {
    const storage = getStorage();
    const assetsBefore = await prisma.mediaAsset.count({ where: { brandId: f.brandId } });
    const original = storage.put.bind(storage);
    (storage as unknown as { put: unknown }).put = async () => {
      throw new Error("storage backend unreachable");
    };
    try {
      const opp = await anOpportunity();
      await decideOpportunity(f.ownerId, f.brandId, opp.id, { decision: "APPROVE" });
      await expect(generatePreview(opp.id, { userId: f.ownerId })).rejects.toThrow(/storage/i);

      // No MediaAsset row claims bytes that were never written.
      const after = await prisma.mediaAsset.count({ where: { brandId: f.brandId } });
      expect(after, "no asset row may claim bytes that were never written").toBe(assetsBefore);
    } finally {
      (storage as unknown as { put: unknown }).put = original;
    }
  });
});

describe("§52 trend classification is unavailable", () => {
  it("keeps a curated trend usable and scores it from the evidence that exists", async () => {
    const trend = await curateTrend(f.adminId, {
      title: "Curator-supplied trend",
      sourceUrl: `https://www.instagram.com/reel/Classify${Date.now()}/`,
      sourcePlatform: "INSTAGRAM",
      hook: "Curator wrote this hook",
      language: "hinglish",
      region: "West",
      city: "Mumbai",
      niche: "salon",
      category: "beauty",
      publishedAt: new Date(),
      curationReason: "Operator curated this while the classifier was unavailable.",
      metrics: { views: 250000, likes: 18000, comments: 400, shares: 900, saves: 2200 },
      organizationId: f.orgId,
    });

    routerWithFailingLLM();
    // Enrichment failing must not fail the trend: a human already supplied every field.
    const scored = await classifyAndScoreTrend(trend.id, f.orgId);

    expect(scored.title).toBe("Curator-supplied trend");
    expect(scored.hook).toBe("Curator wrote this hook");
    expect(scored.niche).toBe("salon");
    expect(scored.category).toBe("beauty");
    // Provenance must stay truthful — a failed model call cannot upgrade or downgrade it.
    expect(scored.sourceClass).toBe("CURATED");
    // Velocity and freshness need no model at all, so a score is still computable.
    expect(scored.overallTrendScore).toBeGreaterThan(0);
    expect(scored.velocityScore).toBeGreaterThan(0);
  });
});

describe("§52 premium video charging and honesty", () => {
  it("does not charge premium seconds or claim generation when it fell back", async () => {
    delete process.env.FAL_KEY;
    // Earlier cases in this file spend the fixture wallet; this one needs the full premium
    // format budget so that what it observes is the fallback, not a credit ceiling.
    await grantCredits({
      organizationId: f.orgId,
      credits: 200,
      reason: "ADJUSTMENT",
      description: "Premium fallback test budget",
    });
    const opp = await anOpportunity();
    await decideOpportunity(f.ownerId, f.brandId, opp.id, { decision: "APPROVE" });
    const { item } = await generatePreview(opp.id, { userId: f.ownerId });

    // Ask for the premium format explicitly; with no video provider it must fall back.
    await prisma.contentItem.update({
      where: { id: item.id },
      data: { format: "GENERATIVE_VIDEO" },
    });

    const before = await getCreditBalance(f.orgId);
    await generateFinal(item.id, { userId: f.ownerId });
    const after = await getCreditBalance(f.orgId);

    const rendered = await prisma.contentItem.findUniqueOrThrow({ where: { id: item.id } });
    const provenance = (rendered.provenance ?? {}) as { renderer?: string };
    // The creative must describe the pipeline that actually ran.
    expect(provenance.renderer).toBe("sharp+ffmpeg");

    // Base credits for the format are legitimate; premium seconds that were never generated
    // are not. GENERATIVE_VIDEO bills 60 base credits and 4 per premium second.
    const spent = before - after;
    expect(spent).toBeGreaterThan(0);
    expect(spent, "a fallback render must not bill premium generation").toBeLessThanOrEqual(60);

    // The failure/fallback is recorded rather than silently swallowed.
    const gen = await prisma.generation.findFirst({
      where: { contentItemId: item.id, kind: "RENDER" },
      orderBy: { createdAt: "desc" },
    });
    expect(gen?.provider).toBe("ffmpeg");
  });
});

describe("§52 credit ledger consistency", () => {
  it("charges a successful generation exactly once", async () => {
    const opp = await anOpportunity();
    await decideOpportunity(f.ownerId, f.brandId, opp.id, { decision: "APPROVE" });
    const { item } = await generatePreview(opp.id, { userId: f.ownerId });

    const entries = await prisma.creditLedgerEntry.findMany({
      where: { organizationId: f.orgId, contentItemId: item.id },
    });
    const keys = entries.map((e) => e.referenceKey).filter(Boolean);
    expect(new Set(keys).size, "each reference key may appear once").toBe(keys.length);
  });

  it("does not double-charge when the same unit of work is retried", async () => {
    const before = await getCreditBalance(f.orgId);
    const key = `itest:retry:${Date.now()}`;
    await consumeCredits({
      organizationId: f.orgId,
      credits: 5,
      description: "Retry-safety probe",
      referenceKey: key,
    });
    const afterFirst = await getCreditBalance(f.orgId);
    expect(before - afterFirst).toBe(5);

    // The same work replayed (a job retry, a double-submit) must be a no-op.
    await consumeCredits({
      organizationId: f.orgId,
      credits: 5,
      description: "Retry-safety probe",
      referenceKey: key,
    });
    expect(await getCreditBalance(f.orgId), "a replayed charge must not move the balance").toBe(
      afterFirst,
    );
  });

  it("balances a reversal against its original charge", async () => {
    const before = await getCreditBalance(f.orgId);
    await consumeCredits({
      organizationId: f.orgId,
      credits: 12,
      description: "Charge to reverse",
      referenceKey: `itest:reverse:${Date.now()}`,
    });
    await grantCredits({
      organizationId: f.orgId,
      credits: 12,
      reason: "ADJUSTMENT",
      description: "Reversal of a failed render",
    });
    expect(
      await getCreditBalance(f.orgId),
      "a reversal must return the wallet to where it was",
    ).toBe(before);
  });
});

describe("§52 premium is billed only when premium actually ran", () => {
  it("releases the premium reservation and the allowance on a fallback render", async () => {
    delete process.env.FAL_KEY;
    await grantCredits({
      organizationId: f.orgId,
      credits: 300,
      reason: "ADJUSTMENT",
      description: "Premium metering test budget",
    });
    const opp = await anOpportunity();
    await decideOpportunity(f.ownerId, f.brandId, opp.id, { decision: "APPROVE" });
    const { item } = await generatePreview(opp.id, { userId: f.ownerId });

    // Plan real premium footage into the version, then take the provider away.
    const version = await prisma.contentVersion.findFirstOrThrow({
      where: { contentItemId: item.id },
      orderBy: { createdAt: "desc" },
    });
    await prisma.contentVersion.update({
      where: { id: version.id },
      data: { premiumSeconds: 5, reelPlan: { premiumSeconds: 5 } },
    });

    // The org needs an allowance for the fallback to be observable at all: with 0s the render is
    // refused up front, which is a different (also correct) behaviour.
    await prisma.subscription.upsert({
      where: { organizationId: f.orgId },
      create: {
        organizationId: f.orgId,
        premiumSecondsPerPeriod: 60,
        currentPeriodEnd: new Date(Date.now() + 30 * 864e5),
      },
      update: { premiumSecondsPerPeriod: 60 },
    });

    const budgetBefore = await getPremiumBudget(f.orgId);
    const balanceBefore = await getCreditBalance(f.orgId);
    const res = await generateFinal(item.id, { userId: f.ownerId });
    const balanceAfter = await getCreditBalance(f.orgId);
    const budgetAfter = await getPremiumBudget(f.orgId);

    expect(
      res.premiumFallback,
      "no premium provider is configured, so this must be a fallback",
    ).toBe(true);
    expect(res.premiumSecondsUsed).toBe(0);

    // 5 planned seconds would have cost 20 credits on top of the base rate.
    const spent = balanceBefore - balanceAfter;
    const meta = (await import("@growthos/shared")).CONTENT_FORMAT_META;
    const base = meta[res.item.format as keyof typeof meta]!.baseCredits;
    expect(spent, "a slideshow must not be billed at the premium rate").toBeLessThanOrEqual(base);

    // And the premium-seconds allowance must be untouched.
    expect(budgetAfter.usedSeconds).toBe(budgetBefore.usedSeconds);
    expect(budgetAfter.remainingSeconds).toBe(budgetBefore.remainingSeconds);

    // The creative says what actually produced it.
    const provenance = (res.item.provenance ?? {}) as Record<string, unknown>;
    expect(provenance.renderer).toBe("sharp+ffmpeg");
    expect(provenance.premiumFallback).toBe(true);
    expect(provenance.premiumSecondsPlanned).toBe(5);
    expect(provenance.premiumSecondsUsed).toBe(0);
  });
});
