// Centralised, transparent scoring configuration.
// Nothing in the app should hardcode weights; import from here.

export interface TrendScoringWeights {
  velocity: number;
  freshness: number;
  engagement: number;
  nicheRelevance: number;
  regionalRelevance: number;
  commercialFit: number;
  adaptability: number;
  brandSafety: number;
  saturationPenalty: number;
}

export const DEFAULT_TREND_WEIGHTS: TrendScoringWeights = {
  velocity: 0.22,
  freshness: 0.12,
  engagement: 0.12,
  nicheRelevance: 0.18,
  regionalRelevance: 0.08,
  commercialFit: 0.12,
  adaptability: 0.08,
  brandSafety: 0.08,
  saturationPenalty: 0.25, // subtracted proportional to saturation score
};

export const TREND_STATUS_THRESHOLDS = {
  // Velocity score (0-100) & freshness (0-100) → status
  hotVelocity: 80,
  risingVelocity: 55,
  emergingMaxAgeHours: 48,
  saturatedSaturation: 70,
  decliningVelocity: 50,
  decliningMinAgeHours: 96,
};

export const FRESHNESS_HALF_LIFE_HOURS = 72;

export interface RecommendationWeights {
  trendScore: number;
  brandRelevance: number;
  historicalApproval: number;
  formatPerformance: number;
  languagePerformance: number;
  conversionPerformance: number;
  industryBenchmark: number;
}

export const DEFAULT_RECOMMENDATION_WEIGHTS: RecommendationWeights = {
  trendScore: 0.3,
  brandRelevance: 0.2,
  historicalApproval: 0.12,
  formatPerformance: 0.13,
  languagePerformance: 0.08,
  conversionPerformance: 0.12,
  industryBenchmark: 0.05,
};

// Minimum sample size before brand-specific history overrides cohort priors.
export const MIN_SAMPLE_FOR_BRAND_SIGNAL = 3;

export const OPPORTUNITY_LIMITS = {
  perRunPerBrand: 8,
  minTrendScore: 35,
  maxOpenProposed: 40,
};

export const CREATIVE_ROUTER_CONFIG = {
  // Ordered cheapest → most expensive. Router picks first format satisfying objective/asset needs.
  ladder: [
    "TEXT_POST",
    "IMAGE",
    "MEME",
    "CAROUSEL",
    "SLIDESHOW",
    "TEMPLATE_REEL",
    "PRODUCT_REEL",
    "VOICEOVER_REEL",
    "AI_UGC",
    "GENERATIVE_VIDEO",
  ] as const,
  // Generative video only when all of these are true
  generativeVideoRequires: {
    minConfidence: 0.75,
    minCommercialRelevance: 0.7,
    objectiveIn: ["SALES", "LEADS"],
  },
};
