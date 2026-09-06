import { describe, expect, it } from "vitest";
import { attributeContent, computeRoi, linearAttribution } from "./attribution";
import { computeSignals, scoreCandidate } from "./recommendation";
import { deriveBrandInsights, deriveCompetitorInsights } from "./insights";

describe("attribution", () => {
  const touches = [
    { contentItemId: "a", occurredAt: new Date("2026-01-01") },
    { contentItemId: null, occurredAt: new Date("2026-01-02") },
    { contentItemId: "b", occurredAt: new Date("2026-01-03") },
  ];
  it("resolves first and last touch", () => {
    expect(attributeContent(touches, "FIRST_TOUCH")).toBe("a");
    expect(attributeContent(touches, "LAST_TOUCH")).toBe("b");
    expect(attributeContent([], "LAST_TOUCH")).toBeNull();
    expect(linearAttribution(touches)).toEqual({ a: 0.5, b: 0.5 });
  });
  it("computes ROI metrics safely", () => {
    const r = computeRoi({
      revenue: 50000,
      generationCostInr: 10000,
      leads: 20,
      conversions: 5,
      published: 10,
      approved: 12,
      created: 20,
    });
    expect(r.roi).toBe(4);
    expect(r.revenuePerPublished).toBe(5000);
    expect(r.leadConversionRate).toBe(0.25);
    expect(r.approvalRate).toBe(0.6);
    expect(
      computeRoi({
        revenue: 0,
        generationCostInr: 0,
        leads: 0,
        conversions: 0,
        published: 0,
        approved: 0,
        created: 0,
      }).roi,
    ).toBeNull();
  });
});

describe("recommendation", () => {
  const perf = [
    ...Array.from({ length: 4 }, (_, i) => ({
      contentFormat: "TEMPLATE_REEL",
      language: "hinglish",
      hookType: "TRANSFORMATION",
      trendCategory: "beauty",
      publishHourLocal: 19,
      views: 5000,
      leads: 6,
      conversions: 1,
      revenue: 4000,
      generationCredits: 6,
      i,
    })),
    ...Array.from({ length: 4 }, (_, i) => ({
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
      i,
    })),
  ];
  const decisions = [
    ...Array.from({ length: 5 }, () => ({
      format: "TEMPLATE_REEL",
      language: "hinglish",
      trendCategory: "beauty",
      status: "APPROVED",
    })),
    ...Array.from({ length: 4 }, () => ({
      format: "MEME",
      language: "en",
      trendCategory: "meme",
      status: "REJECTED",
      rejectionReason: "WRONG_TONE",
    })),
  ];
  it("prefers formats with proven lead performance and explains why", () => {
    const s = computeSignals(perf, decisions);
    expect(s.formatLeadIndex.TEMPLATE_REEL?.leadsPerPost).toBe(6);
    const reel = scoreCandidate(
      {
        trendScore: 70,
        brandRelevance: 70,
        format: "TEMPLATE_REEL",
        language: "hinglish",
        trendCategory: "beauty",
        industry: "beauty",
      },
      s,
    );
    const img = scoreCandidate(
      {
        trendScore: 70,
        brandRelevance: 70,
        format: "IMAGE",
        language: "en",
        trendCategory: "beauty",
        industry: "beauty",
      },
      s,
    );
    const meme = scoreCandidate(
      {
        trendScore: 70,
        brandRelevance: 70,
        format: "MEME",
        language: "en",
        trendCategory: "meme",
        industry: "beauty",
      },
      s,
    );
    expect(reel.score).toBeGreaterThan(img.score);
    expect(img.score).toBeGreaterThan(meme.score);
    expect(reel.explanation).toMatch(/1\.7x the average leads/);
    expect(reel.usesBrandHistory).toBe(true);
    expect(meme.explanation).toMatch(/rejected 100%/);
  });
  it("falls back to cohort priors and says so", () => {
    const s = computeSignals([], []);
    const r = scoreCandidate(
      {
        trendScore: 60,
        brandRelevance: 60,
        format: "PRODUCT_REEL",
        language: "en",
        industry: "restaurant",
      },
      s,
    );
    expect(r.usesBrandHistory).toBe(false);
    expect(r.explanation).toMatch(/cohort benchmarks/);
    expect(r.confidence).toBeLessThan(0.5);
  });
  it("derives insights", () => {
    const ins = deriveBrandInsights(perf, decisions);
    expect(ins.some((i) => i.kind === "FORMAT" && i.title.includes("Template Reel"))).toBe(true);
    expect(ins.some((i) => i.kind === "LANGUAGE")).toBe(true);
    expect(ins.some((i) => i.kind === "TIMING")).toBe(true);
    expect(ins.some((i) => i.kind === "TREND" && i.title.includes("Wrong Tone"))).toBe(true);
    expect(deriveBrandInsights([], [])[0]?.kind).toBe("COHORT");
  });
});

describe("competitor insights", () => {
  it("detects format shifts, gaps and hook patterns", () => {
    const now = new Date();
    const d = (daysAgo: number) => new Date(now.getTime() - daysAgo * 864e5);
    const posts = [
      ...Array.from({ length: 4 }, (_, i) => ({
        competitorName: "GlowCo",
        format: "TEMPLATE_REEL",
        hookType: "TRANSFORMATION",
        theme: "transformation",
        publishedAt: d(i + 1),
        views: 10000,
        likes: 800,
        comments: 40,
        shares: 60,
      })),
      {
        competitorName: "GlowCo",
        format: "TEMPLATE_REEL",
        hookType: "TRANSFORMATION",
        theme: "testimonial",
        publishedAt: d(40),
        views: 5000,
        likes: 200,
        comments: 10,
        shares: 5,
      },
      {
        competitorName: "DermX",
        format: "CAROUSEL",
        hookType: "CURIOSITY",
        theme: "education",
        publishedAt: d(3),
        views: 4000,
        likes: 150,
        comments: 20,
        shares: 10,
      },
      {
        competitorName: "DermX",
        format: "CAROUSEL",
        hookType: "CURIOSITY",
        theme: "education",
        publishedAt: d(9),
        views: 4000,
        likes: 150,
        comments: 20,
        shares: 10,
      },
      {
        competitorName: "DermX",
        format: "IMAGE",
        hookType: "TRANSFORMATION",
        theme: "testimonial",
        publishedAt: d(12),
        views: 2000,
        likes: 100,
        comments: 5,
        shares: 2,
      },
    ];
    const ins = deriveCompetitorInsights(posts, ["IMAGE"], now);
    expect(ins.find((i) => i.kind === "FORMAT_SHIFT")?.title).toContain("Template Reel");
    expect(ins.find((i) => i.kind === "GAP")?.title).toContain("Template Reel");
    expect(ins.find((i) => i.kind === "HOOK_PATTERN")?.title).toContain("Transformation");
    expect(ins.find((i) => i.kind === "FREQUENCY")).toBeTruthy();
  });
});

describe("classifyHook", () => {
  it("labels common Indian short-form hook patterns", async () => {
    const { classifyHook } = await import("./recommendation");
    expect(classifyHook("POV: HR said lunch is on us")).toBe("POV");
    expect(classifyHook("Keratin before/after reveal")).toBe("TRANSFORMATION");
    expect(classifyHook("3 mistakes brides make")).toBe("LISTICLE");
    expect(classifyHook("Can ₹500 get you through a day in Delhi?")).toBe("QUESTION");
    expect(classifyHook("Stop scrolling if you're in Mumbai")).toBe("PATTERN_INTERRUPT");
    expect(classifyHook("Our new menu is here")).toBe("STATEMENT");
  });
});
