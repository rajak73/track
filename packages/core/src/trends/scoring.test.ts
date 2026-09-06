import { describe, expect, it } from "vitest";
import {
  computeBrandFit,
  computeVelocities,
  freshnessFromAge,
  saturationFromVolume,
  scoreTrend,
  velocityToScore,
} from "./scoring";

const now = new Date("2026-09-05T12:00:00Z");
const h = (n: number) => new Date(now.getTime() - n * 36e5);

describe("trend scoring", () => {
  it("computes velocities from snapshots", () => {
    const v = computeVelocities(
      [
        { capturedAt: h(24), views: 1000, likes: 100, comments: 10, shares: 5, saves: 2 },
        { capturedAt: h(0), views: 25000, likes: 2500, comments: 250, shares: 125, saves: 50 },
      ],
      h(48),
      now,
    );
    expect(v.viewVelocity).toBe(1000);
    expect(v.likeVelocity).toBe(100);
  });
  it("scales helper functions sensibly", () => {
    expect(velocityToScore(0)).toBe(0);
    expect(velocityToScore(316227)).toBeCloseTo(100, 0);
    expect(freshnessFromAge(0)).toBe(100);
    expect(freshnessFromAge(72)).toBe(50);
    expect(saturationFromVolume(30_000_000, 240)).toBeCloseTo(100, 0);
  });
  it("classifies HOT, EMERGING, SATURATED and DECLINING trends", () => {
    const base = {
      likes: 1000,
      comments: 100,
      shares: 50,
      saves: 50,
      nicheRelevance: 70,
      regionalRelevance: 70,
      commercialIntent: 60,
      brandSafety: 90,
      adaptability: 70,
    };
    const hot = scoreTrend(
      {
        ...base,
        views: 500000,
        publishedAt: h(20),
        velocities: { viewVelocity: 100000, likeVelocity: 0, commentVelocity: 0, shareVelocity: 0 },
      },
      undefined,
      now,
    );
    expect(hot.trendStatus).toBe("HOT");
    expect(hot.overallTrendScore).toBeGreaterThan(55);
    const emerging = scoreTrend(
      {
        ...base,
        views: 20000,
        publishedAt: h(10),
        velocities: { viewVelocity: 800, likeVelocity: 0, commentVelocity: 0, shareVelocity: 0 },
      },
      undefined,
      now,
    );
    expect(emerging.trendStatus).toBe("EMERGING");
    const saturated = scoreTrend(
      {
        ...base,
        views: 12_000_000,
        publishedAt: h(300),
        velocities: { viewVelocity: 900, likeVelocity: 0, commentVelocity: 0, shareVelocity: 0 },
      },
      undefined,
      now,
    );
    expect(saturated.trendStatus).toBe("SATURATED");
    expect(saturated.overallTrendScore).toBeLessThan(hot.overallTrendScore);
    const declining = scoreTrend(
      {
        ...base,
        views: 90000,
        publishedAt: h(150),
        velocities: { viewVelocity: 5, likeVelocity: 0, commentVelocity: 0, shareVelocity: 0 },
      },
      undefined,
      now,
    );
    expect(declining.trendStatus).toBe("DECLINING");
    expect(Object.keys(hot.breakdown)).toContain("saturationPenalty");
  });
  it("brand fit rewards native niche and city match", () => {
    const fit = computeBrandFit({
      trendIndustries: ["salon", "beauty"],
      trendCategory: "beauty",
      trendRegion: "South",
      trendCity: "Hyderabad",
      trendLanguage: "hi",
      trendCommercialIntent: 70,
      trendHashtags: ["#keratin"],
      brandIndustry: "salon",
      brandRegion: "South",
      brandCity: "Hyderabad",
      brandLanguages: ["en", "hinglish"],
      brandKeywords: ["keratin", "bridal"],
      brandObjectives: ["LEADS"],
    });
    expect(fit.nicheRelevance).toBeGreaterThanOrEqual(90);
    expect(fit.regionalRelevance).toBeGreaterThanOrEqual(85);
    expect(fit.reasons).toContain("Tagged for Hyderabad, your city");
    const poor = computeBrandFit({
      trendIndustries: ["saas"],
      trendCategory: "business",
      trendRegion: "North",
      trendLanguage: "en",
      trendCommercialIntent: 30,
      trendHashtags: [],
      brandIndustry: "restaurant",
      brandRegion: "South",
      brandLanguages: ["en"],
      brandKeywords: [],
      brandObjectives: [],
    });
    expect(poor.overall).toBeLessThan(fit.overall);
  });
});
