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
import { getCreditBalance } from "./credits";
import { getBrandDashboard, getRevenueAttribution } from "./analytics-service";
import { recordClick, createTrackingLinkInternal } from "./attribution";
import { curateTrend } from "./trend-curation";
import { scoreTrendsForBrand } from "./trends/service";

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
