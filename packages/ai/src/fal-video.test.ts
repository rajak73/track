import { describe, expect, it } from "vitest";
import {
  FalVideoProvider,
  PremiumBudgetExceededError,
  readFalVideoConfig,
  DEFAULT_FAL_MODEL,
} from "./providers/fal-video";

describe("BRD §4: premium video guardrails", () => {
  const config = {
    apiKey: "test-key",
    model: DEFAULT_FAL_MODEL,
    maxSecondsPerRender: 10,
    maxCostUsdPerRender: 1.5,
    costPerSecondUsd: 0.1,
  };

  it("is unavailable without a key and never claims to be real", () => {
    expect(readFalVideoConfig({} as NodeJS.ProcessEnv)).toBeNull();
    const p = new FalVideoProvider(null);
    expect(p.isAvailable()).toBe(false);
    expect(p.estimate(3).withinLimits).toBe(false);
    expect(p.estimate(3).reason).toMatch(/FAL_KEY/);
  });

  it("estimates cost before spending anything", () => {
    const p = new FalVideoProvider(config);
    const est = p.estimate(3);
    expect(est.seconds).toBe(3);
    expect(est.costUsd).toBeCloseTo(0.3, 4);
    expect(est.withinLimits).toBe(true);
    expect(est.model).toBe(DEFAULT_FAL_MODEL);
  });

  it("clamps the request to the per-render second cap", () => {
    const p = new FalVideoProvider(config);
    expect(p.estimate(30).seconds).toBe(10);
  });

  it("refuses a render whose estimate exceeds the cost cap", async () => {
    const p = new FalVideoProvider({ ...config, maxCostUsdPerRender: 0.1 });
    const est = p.estimate(5);
    expect(est.withinLimits).toBe(false);
    expect(est.reason).toMatch(/exceeds the per-render cap/);
    await expect(
      p.generate({ prompt: "x", durationSec: 5, aspect: "9:16" }),
    ).rejects.toBeInstanceOf(PremiumBudgetExceededError);
  });

  it("reads configuration from the environment", () => {
    const c = readFalVideoConfig({
      FAL_KEY: "k",
      VIDEO_MODEL: "fal-ai/ltx-video",
      MAX_PREMIUM_SECONDS_PER_RENDER: "6",
      MAX_PREMIUM_COST_PER_RENDER: "0.5",
    } as unknown as NodeJS.ProcessEnv);
    expect(c).toMatchObject({
      model: "fal-ai/ltx-video",
      maxSecondsPerRender: 6,
      maxCostUsdPerRender: 0.5,
    });
    expect(c!.costPerSecondUsd).toBe(0.02);
  });
});
