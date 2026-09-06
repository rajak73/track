import { beforeAll, afterEach, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import {
  assertWithinSpendLimits,
  getSpendSnapshot,
  spendLimits,
  SpendLimitExceededError,
  estimatePremiumCostUsd,
} from "./spend-guard";

let f: Fixture;
const saved = { ...process.env };

beforeAll(async () => {
  f = await createFixture();
}, 120000);

afterEach(async () => {
  process.env = { ...saved };
  await prisma.generation.deleteMany({ where: { organizationId: f.orgId } });
});

async function spend(usd: number, brandId?: string) {
  await prisma.generation.create({
    data: {
      organizationId: f.orgId,
      brandId: brandId ?? f.brandId,
      kind: "VIDEO",
      task: "premium_hook",
      provider: "fal",
      model: "fal-ai/minimax/video-01",
      costUsd: usd,
      credits: 0,
      status: "SUCCESS",
    },
  });
}

describe("§17 provider spend guards", () => {
  it("uses strict caps outside production", () => {
    process.env.APP_ENV = "development";
    expect(spendLimits().maxDailyUsd).toBe(5);
    process.env.APP_ENV = "production";
    expect(spendLimits().maxDailyUsd).toBe(50);
  });

  it("allows spend below the limit", async () => {
    process.env.APP_ENV = "development";
    await spend(1);
    await expect(
      assertWithinSpendLimits({
        organizationId: f.orgId,
        brandId: f.brandId,
        estimatedUsd: 0.5,
      }),
    ).resolves.toBeTruthy();
  });

  it("refuses the request that would cross a brand's monthly cap", async () => {
    process.env.APP_ENV = "development";
    process.env.MAX_MONTHLY_BRAND_PROVIDER_COST_USD = "2";
    await spend(1.9);
    const err = await assertWithinSpendLimits({
      organizationId: f.orgId,
      brandId: f.brandId,
      estimatedUsd: 0.5,
    }).catch((e) => e);
    expect(err).toBeInstanceOf(SpendLimitExceededError);
    expect(err.message).toMatch(/this brand this month/);
    // The message carries both currencies so an operator can act on it.
    expect(err.message).toMatch(/₹/);
    expect(err.details.wouldSpendUsd).toBe(0.5);
  });

  it("counts platform spend across organizations for the daily cap", async () => {
    process.env.APP_ENV = "development";
    process.env.MAX_DAILY_PROVIDER_COST_USD = "1";
    await spend(0.9);
    await expect(
      assertWithinSpendLimits({ organizationId: null, brandId: null, estimatedUsd: 0.5 }),
    ).rejects.toThrow(/platform today/);
  });

  it("ignores spend outside the window", async () => {
    process.env.APP_ENV = "development";
    process.env.MAX_DAILY_PROVIDER_COST_USD = "1";
    const old = await prisma.generation.create({
      data: {
        organizationId: f.orgId,
        brandId: f.brandId,
        kind: "VIDEO",
        task: "premium_hook",
        provider: "fal",
        model: "m",
        costUsd: 5,
        credits: 0,
        status: "SUCCESS",
      },
    });
    await prisma.generation.update({
      where: { id: old.id },
      data: { createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000) },
    });
    const snapshot = await getSpendSnapshot(f.orgId, f.brandId);
    expect(snapshot.dailyUsd).toBe(0);
  });

  it("estimates zero premium cost when no video provider is configured", () => {
    delete process.env.FAL_KEY;
    expect(estimatePremiumCostUsd(5)).toBe(0);
    expect(estimatePremiumCostUsd(0)).toBe(0);
  });

  it("estimates real money once a video key exists", () => {
    process.env.FAL_KEY = "test-key-not-real";
    process.env.VIDEO_COST_PER_SECOND_USD = "0.1";
    expect(estimatePremiumCostUsd(5)).toBeCloseTo(0.5, 4);
  });
});
