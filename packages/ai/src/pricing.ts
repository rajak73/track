import type { ModelTier } from "./types";

/** USD per 1M tokens. Anthropic prices are first-party API rates. Others are estimates. */
export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  "claude-opus-5": { input: 5, output: 25 },
  "claude-sonnet-5": { input: 2, output: 10 },
  "claude-haiku-4-5": { input: 1, output: 5 },
  "gpt-5": { input: 1.25, output: 10 },
  "gpt-5-mini": { input: 0.25, output: 2 },
  "gpt-5-nano": { input: 0.05, output: 0.4 },
  "mock-llm": { input: 0, output: 0 },
};

export const ANTHROPIC_TIER_MODELS: Record<ModelTier, string> = {
  cheap: "claude-haiku-4-5",
  medium: "claude-sonnet-5",
  premium: "claude-opus-5",
};

export const OPENAI_TIER_MODELS: Record<ModelTier, string> = {
  cheap: "gpt-5-nano",
  medium: "gpt-5-mini",
  premium: "gpt-5",
};

/** Flat per-call estimates for non-token media providers (USD). */
export const MEDIA_PRICING = {
  "fal-flux-schnell": 0.003,
  "fal-flux-pro": 0.05,
  "fal-video-5s": 0.5,
  "sarvam-tts-per-1k-chars": 0.02,
  "sarvam-translate-per-1k-chars": 0.01,
  "openai-tts-per-1k-chars": 0.015,
  "mock-image": 0,
  "mock-video": 0,
  "mock-tts": 0,
  "mock-translate": 0,
};

export function tokenCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const p = MODEL_PRICING[model] ?? { input: 2, output: 10 };
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
}

/** Credits are the customer-facing unit; 1 credit ≈ ₹5. Cost mapping keeps a healthy margin. */
export const CREDITS_PER_USD = 20; // $1 of provider cost = 20 credits (₹100) — >5x margin at ₹5/credit
export function creditsForCost(costUsd: number, minimum = 0): number {
  return Math.max(minimum, Math.ceil(costUsd * CREDITS_PER_USD));
}

/** Approximate token count for budgeting/mock accounting (~4 chars/token). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
