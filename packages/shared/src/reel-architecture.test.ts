import { describe, expect, it } from "vitest";
import {
  PREMIUM_SECONDS_POLICY,
  planReel,
  describeReelPlan,
  DEFAULT_REEL_BLUEPRINT,
} from "./reel-architecture";
import { PLANS } from "./plans";

const noAssets = {
  brandVideos: 0,
  brandImages: 0,
  beforeAfterImages: 0,
  testimonialAssets: 0,
  logo: true,
};
const salonAssets = {
  brandVideos: 2,
  brandImages: 6,
  beforeAfterImages: 3,
  testimonialAssets: 1,
  logo: true,
};

describe("RULE-01: a 30s Reel is not 30s of generative video", () => {
  it("keeps premium footage inside the 3–7s envelope for standard formats", () => {
    for (const justification of [0.55, 0.7, 0.8, 0.95]) {
      const plan = planReel({
        format: "TEMPLATE_REEL",
        assets: salonAssets,
        premiumSecondsRemaining: 48,
        justification,
        hasIdentityConsent: justification > 0.7,
      });
      expect(plan.premiumSeconds).toBeGreaterThanOrEqual(PREMIUM_SECONDS_POLICY.standardMin);
      expect(plan.premiumSeconds).toBeLessThanOrEqual(PREMIUM_SECONDS_POLICY.standardMax);
      expect(plan.withinStandardEnvelope).toBe(true);
      expect(plan.totalDurationSec).toBe(30);
    }
  });

  it("spends zero premium seconds when justification is low", () => {
    const plan = planReel({
      format: "TEMPLATE_REEL",
      assets: salonAssets,
      premiumSecondsRemaining: 48,
      justification: 0.3,
      hasIdentityConsent: true,
    });
    expect(plan.premiumSeconds).toBe(0);
    expect(plan.notes.join(" ")).toMatch(/below the premium threshold/);
    expect(plan.segments.every((s) => s.chosenSource !== "PREMIUM_AI_VIDEO")).toBe(true);
  });

  it("never exceeds the remaining plan budget", () => {
    const plan = planReel({
      format: "TEMPLATE_REEL",
      assets: noAssets,
      premiumSecondsRemaining: 2,
      justification: 0.95,
      hasIdentityConsent: true,
    });
    expect(plan.premiumSeconds).toBeLessThanOrEqual(2);
    const exhausted = planReel({
      format: "TEMPLATE_REEL",
      assets: noAssets,
      premiumSecondsRemaining: 0,
      justification: 0.95,
      hasIdentityConsent: true,
    });
    expect(exhausted.premiumSeconds).toBe(0);
    expect(exhausted.notes.join(" ")).toMatch(/exhausted/);
  });

  it("treats fully generative video as a metered exception", () => {
    const plan = planReel({
      format: "GENERATIVE_VIDEO",
      assets: noAssets,
      premiumSecondsRemaining: 48,
      justification: 0.9,
      hasIdentityConsent: true,
    });
    expect(plan.premiumSeconds).toBeGreaterThan(PREMIUM_SECONDS_POLICY.standardMax);
    expect(plan.notes.join(" ")).toMatch(/premium exception/);
  });
});

describe("asset-first composition", () => {
  it("prefers real salon footage and before/after proof over generation", () => {
    const plan = planReel({
      format: "TEMPLATE_REEL",
      assets: salonAssets,
      premiumSecondsRemaining: 48,
      justification: 0.6,
      hasIdentityConsent: false,
    });
    const demo = plan.segments.find((s) => s.role === "DEMO")!;
    const proof = plan.segments.find((s) => s.role === "PROOF")!;
    expect(demo.chosenSource).toBe("BRAND_VIDEO");
    expect(proof.chosenSource).toBe("BRAND_IMAGE");
    expect(proof.reason).toMatch(/before\/after/i);
    expect(plan.segments.find((s) => s.role === "CTA")!.chosenSource).toBe("TEMPLATE");
  });

  it("falls back to cheap sources when the brand has no assets at all", () => {
    const plan = planReel({
      format: "TEMPLATE_REEL",
      assets: noAssets,
      premiumSecondsRemaining: 0,
      justification: 0.4,
      hasIdentityConsent: false,
    });
    expect(plan.premiumSeconds).toBe(0);
    expect(plan.segments.map((s) => s.chosenSource)).not.toContain("BRAND_VIDEO");
    expect(plan.segments).toHaveLength(DEFAULT_REEL_BLUEPRINT.length);
  });

  it("scales segment durations for shorter reels and summarises the plan", () => {
    const plan = planReel({
      format: "TEMPLATE_REEL",
      durationSec: 15,
      assets: salonAssets,
      premiumSecondsRemaining: 48,
      justification: 0.6,
      hasIdentityConsent: false,
    });
    expect(plan.totalDurationSec).toBe(15);
    expect(Math.round(plan.segments.reduce((a, s) => a + s.durationSec, 0))).toBe(15);
    expect(describeReelPlan(plan)).toMatch(/premium footage/);
  });
});

describe("RULE-03: no plan offers unlimited premium video", () => {
  it("every plan has a finite premium-second ceiling", () => {
    for (const plan of Object.values(PLANS)) {
      expect(Number.isFinite(plan.premiumSecondsPerMonth)).toBe(true);
      expect(plan.premiumSecondsPerMonth).toBeLessThanOrEqual(450);
    }
    expect(PLANS.FREE.premiumSecondsPerMonth).toBe(0);
    // BRD §9.4: a 30-reel month costs ~48 premium seconds — the Business plan must cover it.
    expect(PLANS.BUSINESS.premiumSecondsPerMonth).toBeGreaterThanOrEqual(48);
  });
});
