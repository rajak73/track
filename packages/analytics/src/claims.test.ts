import { describe, expect, it } from "vitest";
import { claimStrength, containsCausalClaim, dataBasisNote, revenueClaim } from "./claims";

describe("RULE-06: revenue claims state the model and avoid causality", () => {
  it("always names the attribution model", () => {
    const s = revenueClaim("₹24,500", { sampleSize: 8, conversions: 6, model: "LAST_TOUCH" });
    expect(s).toContain("last-touch");
    expect(
      revenueClaim("₹1,000", { sampleSize: 8, conversions: 6, model: "FIRST_TOUCH" }),
    ).toContain("first-touch");
  });

  it("downgrades wording when the sample is thin", () => {
    expect(claimStrength({ sampleSize: 1, model: "LAST_TOUCH" })).toBe("INDICATIVE");
    expect(claimStrength({ sampleSize: 5, conversions: 1, model: "LAST_TOUCH" })).toBe("EMERGING");
    expect(claimStrength({ sampleSize: 5, conversions: 4, model: "LAST_TOUCH" })).toBe("SUPPORTED");
    expect(revenueClaim("₹500", { sampleSize: 1, model: "LAST_TOUCH" })).toMatch(/indicative only/);
  });

  it("never emits causal phrasing", () => {
    for (const ctx of [
      { sampleSize: 1, model: "LAST_TOUCH" as const },
      { sampleSize: 5, conversions: 2, model: "LAST_TOUCH" as const },
      { sampleSize: 20, conversions: 15, model: "FIRST_TOUCH" as const },
    ]) {
      expect(containsCausalClaim(revenueClaim("₹9,999", ctx))).toBe(false);
    }
    expect(containsCausalClaim("This Reel generated ₹40,000")).toBe(true);
    expect(containsCausalClaim("Bookings are guaranteed")).toBe(true);
  });
});

describe("BR-025: sparse data is disclosed, not hidden", () => {
  it("states when cohort priors are being used", () => {
    expect(
      dataBasisNote({ brandSamples: 0, usesBrandHistory: false, cohortLabel: "Hyderabad salons" }),
    ).toMatch(/no published history yet/);
    expect(
      dataBasisNote({ brandSamples: 0, usesBrandHistory: false, cohortLabel: "Hyderabad salons" }),
    ).toContain("Hyderabad salons");
    expect(dataBasisNote({ brandSamples: 2, usesBrandHistory: false })).toMatch(
      /limited \(2 posts\)/,
    );
    expect(dataBasisNote({ brandSamples: 1, usesBrandHistory: false })).toMatch(/1 post\)/);
  });

  it("credits brand history only when there is enough of it", () => {
    expect(dataBasisNote({ brandSamples: 9, usesBrandHistory: true })).toMatch(
      /this brand's own results across 9/,
    );
    expect(dataBasisNote({ brandSamples: 2, usesBrandHistory: true })).toMatch(
      /general benchmarks/,
    );
  });
});

describe("RULE-06 guard: generated explanations avoid causal phrasing", () => {
  it("recommendation explanations never claim causation", async () => {
    const { computeSignals, scoreCandidate } = await import("./recommendation");
    const perf = Array.from({ length: 6 }, () => ({
      contentFormat: "TEMPLATE_REEL",
      language: "hinglish",
      hookType: "TRANSFORMATION",
      trendCategory: "beauty",
      publishHourLocal: 19,
      views: 5000,
      leads: 6,
      conversions: 2,
      revenue: 4000,
      generationCredits: 6,
    }));
    const decisions = Array.from({ length: 4 }, () => ({
      format: "TEMPLATE_REEL",
      language: "hinglish",
      trendCategory: "beauty",
      status: "APPROVED",
    }));
    const signals = computeSignals(perf, decisions);
    for (const format of ["TEMPLATE_REEL", "IMAGE", "MEME"]) {
      const r = scoreCandidate(
        {
          trendScore: 70,
          brandRelevance: 70,
          format,
          language: "hinglish",
          trendCategory: "beauty",
          industry: "salon",
        },
        signals,
      );
      expect(containsCausalClaim(r.explanation)).toBe(false);
    }
    // Drives the mock generator repeatedly; asserts wording, not latency.
  }, 30_000);

  it("brand insights never claim causation", async () => {
    const { deriveBrandInsights } = await import("./insights");
    const perf = [
      ...Array.from({ length: 4 }, () => ({
        contentFormat: "VOICEOVER_REEL",
        language: "hinglish",
        hookType: "TRANSFORMATION",
        trendCategory: "beauty",
        publishHourLocal: 19,
        views: 5000,
        leads: 6,
        conversions: 1,
        revenue: 4000,
        generationCredits: 6,
      })),
      ...Array.from({ length: 4 }, () => ({
        contentFormat: "IMAGE",
        language: "en",
        hookType: "CURIOSITY",
        trendCategory: "beauty",
        publishHourLocal: 11,
        views: 3000,
        leads: 1,
        conversions: 0,
        revenue: 0,
        generationCredits: 2,
      })),
    ];
    const insights = deriveBrandInsights(perf, []);
    expect(insights.length).toBeGreaterThan(0);
    for (const i of insights) {
      expect(containsCausalClaim(i.explanation)).toBe(false);
      expect(containsCausalClaim(i.title)).toBe(false);
    }
    // Same: mock-generated insight text, not a performance assertion.
  }, 30_000);
});
