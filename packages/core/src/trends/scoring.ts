import {
  clamp,
  DEFAULT_TREND_WEIGHTS,
  FRESHNESS_HALF_LIFE_HOURS,
  hoursBetween,
  round,
  TREND_STATUS_THRESHOLDS,
  type TrendScoringWeights,
  type TrendStatus,
} from "@growthos/shared";

export interface Snapshot {
  capturedAt: Date;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
}

export interface Velocities {
  viewVelocity: number;
  likeVelocity: number;
  commentVelocity: number;
  shareVelocity: number;
}

/** Per-hour deltas between the two most recent snapshots (or since publish when only one exists). */
export function computeVelocities(
  snapshots: Snapshot[],
  publishedAt: Date,
  now = new Date(),
): Velocities {
  const sorted = [...snapshots].sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
  const latest = sorted[sorted.length - 1];
  if (!latest) return { viewVelocity: 0, likeVelocity: 0, commentVelocity: 0, shareVelocity: 0 };
  const prev =
    sorted.length > 1
      ? sorted[sorted.length - 2]!
      : { capturedAt: publishedAt, views: 0, likes: 0, comments: 0, shares: 0, saves: 0 };
  const hours = Math.max(1, hoursBetween(prev.capturedAt, latest.capturedAt || now));
  return {
    viewVelocity: round((latest.views - prev.views) / hours, 2),
    likeVelocity: round((latest.likes - prev.likes) / hours, 2),
    commentVelocity: round((latest.comments - prev.comments) / hours, 2),
    shareVelocity: round((latest.shares - prev.shares) / hours, 2),
  };
}

export interface TrendScoreInput {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  publishedAt: Date;
  velocities: Velocities;
  nicheRelevance: number; // 0-100 (brand/industry independent baseline)
  regionalRelevance: number; // 0-100
  commercialIntent: number; // 0-100
  brandSafety: number; // 0-100
  adaptability: number; // 0-100
  creatorFollowers?: number;
}

export interface TrendScores {
  engagementRate: number;
  freshnessScore: number;
  velocityScore: number;
  saturationScore: number;
  overallTrendScore: number;
  trendStatus: TrendStatus;
  breakdown: Record<string, number>;
}

/** Log-scaled velocity → 0-100. ~316k views/hour = 100; HOT (80) ≈ 25k/hour; RISING (55) ≈ 1k/hour. */
export function velocityToScore(viewsPerHour: number): number {
  if (viewsPerHour <= 0) return 0;
  return clamp((Math.log10(viewsPerHour + 1) / 5.5) * 100, 0, 100);
}

export function freshnessFromAge(ageHours: number): number {
  return clamp(100 * Math.pow(0.5, ageHours / FRESHNESS_HALF_LIFE_HOURS), 0, 100);
}

/** Saturation grows with total volume + age; very old + very large = saturated. */
export function saturationFromVolume(views: number, ageHours: number): number {
  const volume = clamp((Math.log10(views + 1) / 7.5) * 100, 0, 100); // 30M views → 100
  const age = clamp((ageHours / 240) * 100, 0, 100); // 10 days → 100
  return clamp(volume * 0.6 + age * 0.4, 0, 100);
}

export function engagementRateOf(i: {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
}): number {
  if (i.views <= 0) return 0;
  return round((i.likes + i.comments * 2 + i.shares * 3 + i.saves * 2) / i.views, 4);
}

export function scoreTrend(
  input: TrendScoreInput,
  weights: TrendScoringWeights = DEFAULT_TREND_WEIGHTS,
  now = new Date(),
): TrendScores {
  const ageHours = hoursBetween(input.publishedAt, now);
  const engagementRate = engagementRateOf(input);
  const engagementScore = clamp((engagementRate / 0.12) * 100, 0, 100); // 12% weighted ER = max
  const freshnessScore = round(freshnessFromAge(ageHours), 1);
  const velocityScore = round(velocityToScore(input.velocities.viewVelocity), 1);
  const saturationScore = round(saturationFromVolume(input.views, ageHours), 1);
  const breakdown = {
    velocity: velocityScore * weights.velocity,
    freshness: freshnessScore * weights.freshness,
    engagement: engagementScore * weights.engagement,
    nicheRelevance: input.nicheRelevance * weights.nicheRelevance,
    regionalRelevance: input.regionalRelevance * weights.regionalRelevance,
    commercialFit: input.commercialIntent * weights.commercialFit,
    adaptability: input.adaptability * weights.adaptability,
    brandSafety: input.brandSafety * weights.brandSafety,
    saturationPenalty: -saturationScore * weights.saturationPenalty,
  };
  const raw = Object.values(breakdown).reduce((a, b) => a + b, 0);
  const overallTrendScore = round(clamp(raw, 0, 100), 1);
  const t = TREND_STATUS_THRESHOLDS;
  let trendStatus: TrendStatus;
  if (saturationScore >= t.saturatedSaturation && velocityScore < t.hotVelocity)
    trendStatus = "SATURATED";
  else if (velocityScore >= t.hotVelocity) trendStatus = "HOT";
  else if (velocityScore >= t.risingVelocity)
    trendStatus = ageHours <= t.emergingMaxAgeHours ? "EMERGING" : "RISING";
  else if (ageHours >= t.decliningMinAgeHours && velocityScore < t.decliningVelocity)
    trendStatus = "DECLINING";
  else if (ageHours <= t.emergingMaxAgeHours) trendStatus = "EMERGING";
  else trendStatus = "RISING";
  return {
    engagementRate,
    freshnessScore,
    velocityScore,
    saturationScore,
    overallTrendScore,
    trendStatus,
    breakdown: Object.fromEntries(Object.entries(breakdown).map(([k, v]) => [k, round(v, 2)])),
  };
}

export interface BrandFitInput {
  trendIndustries: string[];
  trendCategory: string;
  trendRegion: string;
  trendCity?: string | null;
  trendLanguage: string;
  trendCommercialIntent: number; // 0-100
  trendHashtags: string[];
  brandIndustry: string;
  brandRegion?: string | null;
  brandCity?: string | null;
  brandLanguages: string[];
  brandKeywords: string[]; // vocabulary + product names + usps (lowercased)
  brandObjectives: string[];
}

export interface BrandFit {
  nicheRelevance: number;
  regionalRelevance: number;
  commercialFit: number;
  overall: number;
  reasons: string[];
}

const ADJACENT: Record<string, string[]> = {
  beauty: ["salon", "fashion"],
  salon: ["beauty", "fashion"],
  fashion: ["beauty", "d2c"],
  restaurant: ["d2c"],
  fitness: ["healthcare"],
  d2c: ["fashion", "beauty"],
  saas: ["agency"],
  agency: ["saas", "d2c"],
};

/** Deterministic, explainable brand ↔ trend fit. */
export function computeBrandFit(i: BrandFitInput): BrandFit {
  const reasons: string[] = [];
  let niche = 25;
  if (i.trendIndustries.includes(i.brandIndustry)) {
    niche = 90;
    reasons.push(`Trend is native to ${i.brandIndustry}`);
  } else if (i.trendIndustries.some((t) => ADJACENT[i.brandIndustry]?.includes(t))) {
    niche = 60;
    reasons.push(`Adjacent niche (${i.trendIndustries.join(", ")})`);
  } else if (i.trendIndustries.length >= 3) {
    niche = 45;
    reasons.push("Broad lifestyle trend adaptable to most brands");
  }
  const text = `${i.trendCategory} ${i.trendHashtags.join(" ")}`.toLowerCase();
  const kwHits = i.brandKeywords
    .filter((k) => k.length > 3 && text.includes(k.toLowerCase()))
    .slice(0, 3);
  if (kwHits.length) {
    niche = clamp(niche + 5 * kwHits.length, 0, 100);
    reasons.push(`Mentions ${kwHits.join(", ")}`);
  }
  let regional = 50;
  const region = (i.brandRegion ?? "").toLowerCase();
  const tRegion = i.trendRegion.toLowerCase();
  if (i.trendCity && i.brandCity && i.trendCity.toLowerCase() === i.brandCity.toLowerCase()) {
    regional = 100;
    reasons.push(`Tagged for ${i.brandCity}, your city`);
  } else if (tRegion === "pan-india" || tRegion === "metro") regional = 70;
  else if (region && tRegion === region) {
    regional = 85;
    reasons.push(`Tagged for ${i.trendRegion} India, your region`);
  } else if (region && tRegion !== region) regional = 30;
  if (i.brandLanguages.includes(i.trendLanguage)) regional = clamp(regional + 10, 0, 100);
  else if (i.trendLanguage !== "en" && !i.brandLanguages.includes(i.trendLanguage)) {
    regional = clamp(regional - 15, 0, 100);
    reasons.push(`Original is in ${i.trendLanguage}; will need localization`);
  }
  let commercial = i.trendCommercialIntent;
  if (i.brandObjectives.includes("SALES") || i.brandObjectives.includes("LEADS")) {
    if (commercial >= 60) reasons.push("Strong buying intent matches your conversion goals");
  } else commercial = clamp(commercial * 0.8 + 20, 0, 100);
  const overall = round(niche * 0.5 + regional * 0.2 + commercial * 0.3, 1);
  return {
    nicheRelevance: round(niche, 1),
    regionalRelevance: round(regional, 1),
    commercialFit: round(commercial, 1),
    overall,
    reasons,
  };
}
