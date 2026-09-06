import { describe, expect, it } from "vitest";
import { PREMIUM_SECONDS_POLICY } from "@growthos/shared";
import { routeCreative } from "./creative-router";

const noAssets = {
  brandVideos: 0,
  brandImages: 0,
  beforeAfterImages: 0,
  testimonialAssets: 0,
  logo: true,
};
const base = {
  objective: "ENGAGEMENT",
  confidence: 0.6,
  commercialRelevance: 0.5,
  assets: noAssets,
  plan: "BUSINESS" as const,
  premiumSecondsRemaining: 48,
  hasIdentityConsent: false,
};

describe("creative router: cheapest acceptable medium (BR-010)", () => {
  it("never picks a fully generative render for a low-confidence engagement idea", () => {
    const d = routeCreative({ ...base, trendFormat: "GENERATIVE_VIDEO" });
    expect(d.format).toBe("TEMPLATE_REEL");
    expect(d.premiumSeconds).toBeLessThanOrEqual(PREMIUM_SECONDS_POLICY.standardMax);
  });

  it("prefers existing brand assets before any generation", () => {
    expect(
      routeCreative({
        ...base,
        trendFormat: "VOICEOVER_REEL",
        assets: { ...noAssets, brandVideos: 2 },
      }).format,
    ).toBe("PRODUCT_REEL");
    expect(
      routeCreative({
        ...base,
        trendFormat: "TEMPLATE_REEL",
        assets: { ...noAssets, brandImages: 5 },
      }).format,
    ).toBe("SLIDESHOW");
    expect(
      routeCreative({
        ...base,
        trendFormat: "TEMPLATE_REEL",
        assets: { ...noAssets, beforeAfterImages: 4 },
      }).format,
    ).toBe("SLIDESHOW");
  });

  it("routes a salon booking objective with before/after proof to a voiceover reel", () => {
    const d = routeCreative({
      ...base,
      trendFormat: "VOICEOVER_REEL",
      objective: "BOOKINGS",
      assets: { ...noAssets, brandImages: 2, beforeAfterImages: 3 },
    });
    expect(d.format).toBe("VOICEOVER_REEL");
    expect(d.usesVoiceover).toBe(true);
  });

  it("matches static trends to cheap static formats with no reel plan", () => {
    expect(routeCreative({ ...base, trendFormat: "MEME" }).format).toBe("MEME");
    expect(routeCreative({ ...base, trendFormat: "CAROUSEL" }).format).toBe("CAROUSEL");
    const img = routeCreative({ ...base, trendFormat: "IMAGE" });
    expect(img.reelPlan).toBeNull();
    expect(img.premiumSeconds).toBe(0);
  });
});

describe("RULE-01 / RULE-03: premium footage is metered", () => {
  const justified = {
    ...base,
    trendFormat: "GENERATIVE_VIDEO",
    objective: "SALES",
    confidence: 0.9,
    commercialRelevance: 0.9,
  };

  it("keeps a hybrid reel inside the 3-7s premium envelope", () => {
    const d = routeCreative(justified);
    expect(d.reelPlan!.withinStandardEnvelope).toBe(true);
    expect(d.premiumSeconds).toBeLessThanOrEqual(PREMIUM_SECONDS_POLICY.standardMax);
    expect(d.reelPlan!.totalDurationSec).toBe(30);
  });

  it("allows AI UGC only with a consented identity and available seconds", () => {
    expect(routeCreative({ ...justified, hasIdentityConsent: true }).format).toBe("AI_UGC");
    expect(
      routeCreative({ ...justified, hasIdentityConsent: true, premiumSecondsRemaining: 1 }).format,
    ).toBe("TEMPLATE_REEL");
    const denied = routeCreative({
      ...base,
      trendFormat: "TEMPLATE_REEL",
      requestedFormat: "AI_UGC",
    });
    expect(denied.format).not.toBe("AI_UGC");
    expect(denied.reasons[0]).toMatch(/consent/i);
  });

  it("downgrades a user-requested fully generative video when seconds are short", () => {
    const d = routeCreative({
      ...justified,
      requestedFormat: "GENERATIVE_VIDEO",
      premiumSecondsRemaining: 5,
    });
    expect(d.format).not.toBe("GENERATIVE_VIDEO");
    expect(d.reasons[0]).toMatch(/only 5s remain/i);
    const ok = routeCreative({
      ...justified,
      requestedFormat: "GENERATIVE_VIDEO",
      premiumSecondsRemaining: 48,
    });
    expect(ok.format).toBe("GENERATIVE_VIDEO");
    expect(ok.premiumSeconds).toBeGreaterThan(PREMIUM_SECONDS_POLICY.standardMax);
  });

  it("bills premium seconds on top of base credits", () => {
    const cheap = routeCreative({
      ...base,
      trendFormat: "TEMPLATE_REEL",
      confidence: 0.2,
      commercialRelevance: 0.2,
    });
    const premium = routeCreative({ ...justified, hasIdentityConsent: true });
    expect(cheap.premiumSeconds).toBe(0);
    expect(premium.estimatedCredits).toBeGreaterThan(cheap.estimatedCredits);
  });

  it("honours a user-requested cheaper format", () => {
    expect(
      routeCreative({ ...base, trendFormat: "TEMPLATE_REEL", requestedFormat: "CAROUSEL" }).format,
    ).toBe("CAROUSEL");
  });
});
