import {
  DEFAULT_RECOMMENDATION_WEIGHTS,
  MIN_SAMPLE_FOR_BRAND_SIGNAL,
  clamp,
  round,
  type RecommendationWeights,
} from "@growthos/shared";

/** A flattened performance row (subset of ContentPerformanceRecord). */
export interface PerfRow {
  contentFormat: string;
  language: string;
  hookType?: string | null;
  trendCategory?: string | null;
  publishHourLocal: number;
  views: number;
  leads: number;
  conversions: number;
  revenue: number;
  generationCredits: number;
}

export interface DecisionRow {
  format: string;
  language: string;
  trendCategory?: string | null;
  status: "APPROVED" | "REJECTED" | "PROPOSED" | "SAVED" | "EDIT_REQUESTED" | string;
  rejectionReason?: string | null;
}

export interface SignalStats {
  sample: number;
  approvalRate: number | null;
  formatLeadIndex: Record<string, { leadsPerPost: number; sample: number; revenuePerPost: number }>;
  languageLeadIndex: Record<string, { leadsPerPost: number; sample: number }>;
  categoryApproval: Record<string, { approvalRate: number; sample: number }>;
  bestHours: { hour: number; leadsPerPost: number; sample: number }[];
  overallLeadsPerPost: number;
}

export function computeSignals(perf: PerfRow[], decisions: DecisionRow[]): SignalStats {
  const byFormat = new Map<string, { leads: number; revenue: number; n: number }>();
  const byLang = new Map<string, { leads: number; n: number }>();
  const byHour = new Map<number, { leads: number; n: number }>();
  for (const r of perf) {
    const f = byFormat.get(r.contentFormat) ?? { leads: 0, revenue: 0, n: 0 };
    f.leads += r.leads;
    f.revenue += r.revenue;
    f.n += 1;
    byFormat.set(r.contentFormat, f);
    const l = byLang.get(r.language) ?? { leads: 0, n: 0 };
    l.leads += r.leads;
    l.n += 1;
    byLang.set(r.language, l);
    const h = byHour.get(r.publishHourLocal) ?? { leads: 0, n: 0 };
    h.leads += r.leads;
    h.n += 1;
    byHour.set(r.publishHourLocal, h);
  }
  const decided = decisions.filter((d) => d.status === "APPROVED" || d.status === "REJECTED");
  const approvals = decided.filter((d) => d.status === "APPROVED").length;
  const catMap = new Map<string, { a: number; n: number }>();
  for (const d of decided) {
    const key = d.trendCategory ?? "unknown";
    const c = catMap.get(key) ?? { a: 0, n: 0 };
    c.n += 1;
    if (d.status === "APPROVED") c.a += 1;
    catMap.set(key, c);
  }
  const totalLeads = perf.reduce((a, r) => a + r.leads, 0);
  return {
    sample: perf.length,
    approvalRate: decided.length ? approvals / decided.length : null,
    formatLeadIndex: Object.fromEntries(
      [...byFormat].map(([k, v]) => [
        k,
        { leadsPerPost: v.leads / v.n, revenuePerPost: v.revenue / v.n, sample: v.n },
      ]),
    ),
    languageLeadIndex: Object.fromEntries(
      [...byLang].map(([k, v]) => [k, { leadsPerPost: v.leads / v.n, sample: v.n }]),
    ),
    categoryApproval: Object.fromEntries(
      [...catMap].map(([k, v]) => [k, { approvalRate: v.a / v.n, sample: v.n }]),
    ),
    bestHours: [...byHour]
      .map(([hour, v]) => ({ hour, leadsPerPost: v.leads / v.n, sample: v.n }))
      .sort((a, b) => b.leadsPerPost - a.leadsPerPost),
    overallLeadsPerPost: perf.length ? totalLeads / perf.length : 0,
  };
}

/** Industry cohort priors used when a brand has too little data. Values are leads per post index (1 = average). */
/**
 * Cohort priors are keyed by VERTICAL (with legacy industry keys kept as aliases) so a new
 * vertical gets sensible defaults without touching the ranking engine (BRD §22).
 * These are static industry constants — never derived from another customer's data.
 */
export const COHORT_FORMAT_PRIORS: Record<string, Record<string, number>> = {
  beauty: {
    VOICEOVER_REEL: 1.3,
    TEMPLATE_REEL: 1.2,
    CAROUSEL: 1.1,
    IMAGE: 0.8,
    MEME: 0.6,
    SLIDESHOW: 0.9,
    PRODUCT_REEL: 1.15,
    TEXT_POST: 0.4,
  },
  salon: {
    TEMPLATE_REEL: 1.5,
    VOICEOVER_REEL: 1.1,
    CAROUSEL: 0.9,
    IMAGE: 0.9,
    MEME: 0.7,
    SLIDESHOW: 0.8,
    PRODUCT_REEL: 1.0,
    TEXT_POST: 0.4,
  },
  restaurant: {
    PRODUCT_REEL: 1.4,
    TEMPLATE_REEL: 1.2,
    SLIDESHOW: 1.1,
    MEME: 1.0,
    IMAGE: 0.9,
    CAROUSEL: 0.8,
    VOICEOVER_REEL: 1.0,
    TEXT_POST: 0.4,
  },
  fitness: {
    VOICEOVER_REEL: 1.4,
    TEMPLATE_REEL: 1.3,
    CAROUSEL: 0.9,
    IMAGE: 0.7,
    MEME: 0.8,
    SLIDESHOW: 0.8,
    PRODUCT_REEL: 0.9,
    TEXT_POST: 0.4,
  },
  d2c: {
    PRODUCT_REEL: 1.4,
    CAROUSEL: 1.1,
    VOICEOVER_REEL: 1.1,
    TEMPLATE_REEL: 1.0,
    IMAGE: 0.9,
    MEME: 0.9,
    SLIDESHOW: 0.9,
    TEXT_POST: 0.4,
  },
  saas: {
    SCREEN_RECORDING_REEL: 1.5,
    CAROUSEL: 1.3,
    VOICEOVER_REEL: 1.1,
    TEMPLATE_REEL: 0.9,
    MEME: 1.0,
    IMAGE: 0.7,
    TEXT_POST: 0.6,
  },
  RESTAURANT: {
    PRODUCT_REEL: 1.4,
    TEMPLATE_REEL: 1.2,
    SLIDESHOW: 1.1,
    MEME: 1.0,
    IMAGE: 0.9,
    CAROUSEL: 0.8,
    VOICEOVER_REEL: 1.0,
    TEXT_POST: 0.4,
  },
  SALON: {
    TEMPLATE_REEL: 1.5,
    VOICEOVER_REEL: 1.1,
    CAROUSEL: 0.9,
    IMAGE: 0.9,
    MEME: 0.7,
    SLIDESHOW: 0.8,
    PRODUCT_REEL: 1.0,
    TEXT_POST: 0.4,
  },
  D2C: {
    PRODUCT_REEL: 1.4,
    CAROUSEL: 1.1,
    VOICEOVER_REEL: 1.1,
    TEMPLATE_REEL: 1.0,
    IMAGE: 0.9,
    MEME: 0.9,
    SLIDESHOW: 0.9,
    TEXT_POST: 0.4,
  },
  SAAS: {
    SCREEN_RECORDING_REEL: 1.5,
    CAROUSEL: 1.3,
    VOICEOVER_REEL: 1.1,
    TEMPLATE_REEL: 0.9,
    MEME: 1.0,
    IMAGE: 0.7,
    TEXT_POST: 0.6,
  },
  FITNESS: {
    VOICEOVER_REEL: 1.4,
    TEMPLATE_REEL: 1.3,
    CAROUSEL: 0.9,
    IMAGE: 0.7,
    MEME: 0.8,
    SLIDESHOW: 0.8,
    PRODUCT_REEL: 0.9,
    TEXT_POST: 0.4,
  },
  LOCAL_SERVICE: {
    VOICEOVER_REEL: 1.2,
    CAROUSEL: 1.1,
    TEMPLATE_REEL: 1.0,
    IMAGE: 0.8,
    MEME: 0.7,
    SLIDESHOW: 0.8,
    TEXT_POST: 0.5,
  },
  OTHER: {
    TEMPLATE_REEL: 1.1,
    VOICEOVER_REEL: 1.1,
    CAROUSEL: 1.0,
    IMAGE: 0.8,
    MEME: 0.8,
    SLIDESHOW: 0.9,
    PRODUCT_REEL: 1.0,
    TEXT_POST: 0.5,
  },
  default: {
    TEMPLATE_REEL: 1.1,
    VOICEOVER_REEL: 1.1,
    CAROUSEL: 1.0,
    IMAGE: 0.8,
    MEME: 0.8,
    SLIDESHOW: 0.9,
    PRODUCT_REEL: 1.0,
    TEXT_POST: 0.5,
  },
};

export const COHORT_LANGUAGE_PRIORS: Record<string, number> = {
  hinglish: 1.2,
  hi: 1.15,
  en: 1.0,
  ta: 1.1,
  te: 1.1,
};

export interface CandidateInput {
  trendScore: number; // 0-100
  brandRelevance: number; // 0-100
  format: string;
  language: string;
  trendCategory?: string | null;
  /** Legacy industry key; used only when `vertical` is absent. */
  industry: string;
  /** Preferred cohort key. Falls back to `industry` then platform defaults. */
  vertical?: string;
}

export interface RecommendationScore {
  score: number; // 0-100
  confidence: number; // 0-1
  breakdown: Record<string, number>;
  explanation: string;
  usesBrandHistory: boolean;
}

/** Explainable V1 ranking. Combines trend score, brand fit and historical signals (or cohort priors). */
export function scoreCandidate(
  c: CandidateInput,
  signals: SignalStats,
  weights: RecommendationWeights = DEFAULT_RECOMMENDATION_WEIGHTS,
): RecommendationScore {
  const priors =
    (c.vertical ? COHORT_FORMAT_PRIORS[c.vertical] : undefined) ??
    COHORT_FORMAT_PRIORS[c.industry] ??
    COHORT_FORMAT_PRIORS.default!;
  const cohortLabel = c.vertical ? c.vertical.toLowerCase().replace(/_/g, " ") : c.industry;
  const reasons: string[] = [];
  const fmtHist = signals.formatLeadIndex[c.format];
  const enoughFormat = Boolean(fmtHist && fmtHist.sample >= MIN_SAMPLE_FOR_BRAND_SIGNAL);
  let formatPerf: number;
  if (enoughFormat && signals.overallLeadsPerPost > 0) {
    const ratio = fmtHist!.leadsPerPost / signals.overallLeadsPerPost;
    formatPerf = clamp(50 + (ratio - 1) * 50, 0, 100);
    const rounded = round(ratio, 1);
    reasons.push(
      rounded === 1
        ? `${labelFormat(c.format)} performs in line with this brand's average leads per post (${fmtHist!.sample} posts)`
        : `${labelFormat(c.format)} posts are associated with ${rounded}x this brand's average leads per post (${fmtHist!.sample} posts)`,
    );
  } else {
    formatPerf = clamp((priors[c.format] ?? 0.8) * 55, 0, 100);
    reasons.push(
      `${labelFormat(c.format)} scored on ${cohortLabel} cohort benchmarks (not enough brand data yet)`,
    );
  }
  const langHist = signals.languageLeadIndex[c.language];
  let langPerf: number;
  if (
    langHist &&
    langHist.sample >= MIN_SAMPLE_FOR_BRAND_SIGNAL &&
    signals.overallLeadsPerPost > 0
  ) {
    const ratio = langHist.leadsPerPost / signals.overallLeadsPerPost;
    langPerf = clamp(50 + (ratio - 1) * 50, 0, 100);
    if (ratio > 1.15)
      reasons.push(
        `${c.language} content is associated with ${round(ratio, 1)}x the average leads per post`,
      );
  } else langPerf = clamp((COHORT_LANGUAGE_PRIORS[c.language] ?? 1) * 55, 0, 100);

  let approval: number;
  const catApproval = c.trendCategory ? signals.categoryApproval[c.trendCategory] : undefined;
  if (catApproval && catApproval.sample >= MIN_SAMPLE_FOR_BRAND_SIGNAL) {
    approval = catApproval.approvalRate * 100;
    if (catApproval.approvalRate < 0.35)
      reasons.push(
        `You rejected ${round((1 - catApproval.approvalRate) * 100, 0)}% of ${c.trendCategory} ideas — ranked lower`,
      );
    else if (catApproval.approvalRate > 0.7)
      reasons.push(
        `You approved ${round(catApproval.approvalRate * 100, 0)}% of ${c.trendCategory} ideas`,
      );
  } else
    approval =
      signals.approvalRate != null && signals.sample >= MIN_SAMPLE_FOR_BRAND_SIGNAL
        ? signals.approvalRate * 100
        : 55;

  const conversion =
    enoughFormat && fmtHist!.revenuePerPost > 0
      ? clamp(50 + Math.log10(fmtHist!.revenuePerPost + 1) * 10, 0, 100)
      : 50;
  const benchmark = clamp((priors[c.format] ?? 0.8) * 60, 0, 100);
  const breakdown = {
    trendScore: c.trendScore * weights.trendScore,
    brandRelevance: c.brandRelevance * weights.brandRelevance,
    historicalApproval: approval * weights.historicalApproval,
    formatPerformance: formatPerf * weights.formatPerformance,
    languagePerformance: langPerf * weights.languagePerformance,
    conversionPerformance: conversion * weights.conversionPerformance,
    industryBenchmark: benchmark * weights.industryBenchmark,
  };
  const score = clamp(
    Object.values(breakdown).reduce((a, b) => a + b, 0),
    0,
    100,
  );
  const usesBrandHistory =
    enoughFormat || Boolean(catApproval && catApproval.sample >= MIN_SAMPLE_FOR_BRAND_SIGNAL);
  const confidence = clamp(
    0.4 + Math.min(signals.sample, 20) / 40 + (usesBrandHistory ? 0.15 : 0),
    0,
    0.95,
  );
  return {
    score: round(score, 1),
    confidence: round(confidence, 2),
    breakdown: Object.fromEntries(Object.entries(breakdown).map(([k, v]) => [k, round(v, 1)])),
    explanation: reasons.join(". ") + ".",
    usesBrandHistory,
  };
}

export function labelFormat(f: string): string {
  return f
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Heuristic hook-type classifier used for the performance dataset (hookType lineage). */
export function classifyHook(hook: string): string {
  const h = hook.toLowerCase();
  if (/^pov\b|\bpov:/.test(h)) return "POV";
  if (/before|after|transformation|glow.?up|day \d+ vs/.test(h)) return "TRANSFORMATION";
  if (/\b\d+\s+(mistakes|things|tips|ways|reasons|steps)|mistake/.test(h)) return "LISTICLE";
  if (/\?$|\bcan\b.*\?|kya|क्या/.test(h)) return "QUESTION";
  if (/\bvs\b|comparison|difference|farak/.test(h)) return "COMPARISON";
  if (/nobody tells|secret|raaz|what .* don'?t tell|wait for/.test(h)) return "CURIOSITY";
  if (/stop scrolling|ruk jao|this is your sign|watch this/.test(h)) return "PATTERN_INTERRUPT";
  if (/challenge|₹\d+|under ₹|budget/.test(h)) return "CHALLENGE";
  return "STATEMENT";
}
