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

/**
 * §19. The failure this exists to prevent is not a bug in our own call sites — it is a malformed
 * or hostile request reaching the provider and buying thirty seconds of generated video at roughly
 * six times the intended cost of a reel. The guard has to hold whatever number arrives.
 */
describe("§19 a malformed request cannot buy premium footage", () => {
  const config = {
    apiKey: "test-key",
    model: DEFAULT_FAL_MODEL,
    maxSecondsPerRender: 10,
    maxCostUsdPerRender: 1.5,
    costPerSecondUsd: 0.1,
  };
  const provider = new FalVideoProvider(config);

  it("never asks the provider for more seconds than the cap, whatever it is handed", () => {
    for (const requested of [20, 30, 60, 600, 99999]) {
      const est = provider.estimate(requested);
      expect(est.seconds, `${requested}s requested`).toBeLessThanOrEqual(
        config.maxSecondsPerRender,
      );
      // And the cost quoted is the clamped cost, not the requested one.
      expect(est.costUsd).toBeLessThanOrEqual(
        config.maxSecondsPerRender * config.costPerSecondUsd + 0.0001,
      );
    }
  });

  it("refuses before any network call when the clamped cost still exceeds the ceiling", async () => {
    // An expensive model: even the clamped 10s is over the $1.50 per-render cap.
    const pricey = new FalVideoProvider({ ...config, costPerSecondUsd: 0.5 });
    await expect(
      pricey.generate({ prompt: "x", durationSec: 60, aspect: "9:16" }),
    ).rejects.toBeInstanceOf(PremiumBudgetExceededError);
  });

  it("treats a nonsensical duration as zero rather than as unlimited", () => {
    for (const bad of [0, -5, Number.NaN]) {
      const est = provider.estimate(bad);
      expect(est.seconds, String(bad)).toBeLessThanOrEqual(0);
    }
  });

  it("cannot be widened past the config ceiling by the environment", () => {
    // MAX_PREMIUM_SECONDS_PER_RENDER is refused above 15 by validateConfig, but the provider must
    // not depend on that check having run — it reads whatever it is given and still clamps.
    const wide = readFalVideoConfig({
      FAL_KEY: "k",
      MAX_PREMIUM_SECONDS_PER_RENDER: "600",
      MAX_PREMIUM_COST_PER_RENDER: "1.5",
    } as NodeJS.ProcessEnv)!;
    const p = new FalVideoProvider(wide);
    // The seconds cap is wide, so the COST cap is what has to stop it — and it does.
    const est = p.estimate(600);
    expect(est.withinLimits).toBe(false);
    expect(est.reason).toMatch(/exceeds the per-render cap/);
  });
});
