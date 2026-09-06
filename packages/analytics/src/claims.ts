/**
 * Honest reporting helpers (BRD RULE-06, BR-022, BR-025).
 *
 * Every customer-facing performance number must state the attribution model it came from
 * and must not imply causality when only attribution is known. These helpers produce the
 * exact wording used across the dashboard, reports and recommendation explanations.
 */
import type { AttributionModel } from "@growthos/shared";

export const ATTRIBUTION_MODEL_LABELS: Record<AttributionModel, string> = {
  FIRST_TOUCH: "first-touch",
  LAST_TOUCH: "last-touch",
};

export const ATTRIBUTION_MODEL_DESCRIPTIONS: Record<AttributionModel, string> = {
  FIRST_TOUCH: "Credited to the first content the customer interacted with.",
  LAST_TOUCH: "Credited to the last content the customer interacted with before converting.",
};

/** Minimum published posts before per-brand performance is described as a pattern. */
export const MIN_POSTS_FOR_PATTERN = 3;
/** Minimum conversions before revenue-per-post is described as anything but indicative. */
export const MIN_CONVERSIONS_FOR_REVENUE_CLAIM = 3;

export type ClaimStrength = "INDICATIVE" | "EMERGING" | "SUPPORTED";

export interface ClaimContext {
  sampleSize: number;
  conversions?: number;
  model: AttributionModel;
}

export function claimStrength(ctx: ClaimContext): ClaimStrength {
  if (
    ctx.sampleSize >= MIN_POSTS_FOR_PATTERN &&
    (ctx.conversions ?? 0) >= MIN_CONVERSIONS_FOR_REVENUE_CLAIM
  )
    return "SUPPORTED";
  if (ctx.sampleSize >= MIN_POSTS_FOR_PATTERN) return "EMERGING";
  return "INDICATIVE";
}

/**
 * Wraps a revenue figure in language that names the model and avoids causal claims.
 * Never returns phrasing such as "this Reel generated ₹X".
 */
export function revenueClaim(amountLabel: string, ctx: ClaimContext): string {
  const model = ATTRIBUTION_MODEL_LABELS[ctx.model];
  switch (claimStrength(ctx)) {
    case "SUPPORTED":
      return `${amountLabel} attributed under ${model} across ${ctx.sampleSize} posts`;
    case "EMERGING":
      return `${amountLabel} attributed under ${model} — based on ${ctx.sampleSize} posts, still early`;
    default:
      return `${amountLabel} attributed under ${model} — indicative only, too few data points to read as a pattern`;
  }
}

/** Disclosure shown wherever a recommendation leans on cohort priors instead of brand history (BR-025). */
export function dataBasisNote(input: {
  brandSamples: number;
  usesBrandHistory: boolean;
  cohortLabel?: string;
}): string {
  if (input.usesBrandHistory && input.brandSamples >= MIN_POSTS_FOR_PATTERN) {
    return `Based on this brand's own results across ${input.brandSamples} published posts.`;
  }
  const cohort = input.cohortLabel ? ` for ${input.cohortLabel}` : "";
  return input.brandSamples === 0
    ? `This brand has no published history yet, so ranking uses trend evidence and general benchmarks${cohort}.`
    : `Brand history is limited (${input.brandSamples} post${input.brandSamples === 1 ? "" : "s"}), so ranking blends it with general benchmarks${cohort}.`;
}

/** Guardrail used in tests and code review: rejects causal verbs in generated copy. */
const CAUSAL_PATTERNS = [
  /\bgenerated\s+₹/i,
  /\bcaused\b/i,
  /\bdrove\s+₹/i,
  /\bguaranteed\b/i,
  /\bwill\s+(?:earn|make)\b/i,
];
export function containsCausalClaim(text: string): boolean {
  return CAUSAL_PATTERNS.some((re) => re.test(text));
}
