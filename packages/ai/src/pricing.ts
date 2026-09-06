import type { ModelTier } from "./types";

/**
 * Provider pricing catalogue (production activation §16).
 *
 * One table, with the unit and the provenance of every number, so a provider or model change
 * is a data edit rather than a hunt through the codebase. `source` is deliberately explicit:
 * "published" is a rate card we read, "estimate" is our own guess, "negotiated" is a contract.
 * Cost estimates derived from an "estimate" row must never be presented as billed fact.
 */
export const PRICING_VERSION = "2026-09-06";

export type PriceUnit =
  | "per_1m_input_tokens"
  | "per_1m_output_tokens"
  | "per_image"
  | "per_video_second"
  | "per_1k_chars"
  | "flat";

export interface PriceEntry {
  provider: string;
  model: string;
  unit: PriceUnit;
  usd: number;
  source: "published" | "estimate" | "negotiated" | "free";
  effectiveFrom: string;
  note?: string;
}

export const PROVIDER_PRICING: PriceEntry[] = [
  // --- LLM (USD per 1M tokens) ---
  {
    provider: "anthropic",
    model: "claude-opus-5",
    unit: "per_1m_input_tokens",
    usd: 5,
    source: "published",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "anthropic",
    model: "claude-opus-5",
    unit: "per_1m_output_tokens",
    usd: 25,
    source: "published",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "anthropic",
    model: "claude-sonnet-5",
    unit: "per_1m_input_tokens",
    usd: 2,
    source: "published",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "anthropic",
    model: "claude-sonnet-5",
    unit: "per_1m_output_tokens",
    usd: 10,
    source: "published",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "anthropic",
    model: "claude-haiku-4-5",
    unit: "per_1m_input_tokens",
    usd: 1,
    source: "published",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "anthropic",
    model: "claude-haiku-4-5",
    unit: "per_1m_output_tokens",
    usd: 5,
    source: "published",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "openai",
    model: "gpt-5",
    unit: "per_1m_input_tokens",
    usd: 1.25,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "openai",
    model: "gpt-5",
    unit: "per_1m_output_tokens",
    usd: 10,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "openai",
    model: "gpt-5-mini",
    unit: "per_1m_input_tokens",
    usd: 0.25,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "openai",
    model: "gpt-5-mini",
    unit: "per_1m_output_tokens",
    usd: 2,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "openai",
    model: "gpt-5-nano",
    unit: "per_1m_input_tokens",
    usd: 0.05,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "openai",
    model: "gpt-5-nano",
    unit: "per_1m_output_tokens",
    usd: 0.4,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "mock",
    model: "mock-llm",
    unit: "per_1m_input_tokens",
    usd: 0,
    source: "free",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "mock",
    model: "mock-llm",
    unit: "per_1m_output_tokens",
    usd: 0,
    source: "free",
    effectiveFrom: "2026-01-01",
  },

  // --- Images ---
  {
    provider: "fal",
    model: "fal-flux-schnell",
    unit: "per_image",
    usd: 0.003,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "fal",
    model: "fal-flux-pro",
    unit: "per_image",
    usd: 0.05,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "mock",
    model: "mock-image",
    unit: "per_image",
    usd: 0,
    source: "free",
    effectiveFrom: "2026-01-01",
  },

  // --- Premium video (USD per generated second) ---
  {
    provider: "fal",
    model: "fal-ai/minimax/video-01",
    unit: "per_video_second",
    usd: 0.1,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "fal",
    model: "fal-ai/kling-video/v1/standard/text-to-video",
    unit: "per_video_second",
    usd: 0.07,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "fal",
    model: "fal-ai/ltx-video",
    unit: "per_video_second",
    usd: 0.02,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "fal",
    model: "fal-ai/luma-dream-machine",
    unit: "per_video_second",
    usd: 0.12,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "mock",
    model: "mock-video",
    unit: "per_video_second",
    usd: 0,
    source: "free",
    effectiveFrom: "2026-01-01",
  },

  // --- Speech and translation (USD per 1000 characters) ---
  {
    provider: "sarvam",
    model: "sarvam-tts",
    unit: "per_1k_chars",
    usd: 0.02,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "sarvam",
    model: "sarvam-translate",
    unit: "per_1k_chars",
    usd: 0.01,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "openai",
    model: "openai-tts",
    unit: "per_1k_chars",
    usd: 0.015,
    source: "estimate",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "mock",
    model: "mock-tts",
    unit: "per_1k_chars",
    usd: 0,
    source: "free",
    effectiveFrom: "2026-01-01",
  },
  {
    provider: "mock",
    model: "mock-translate",
    unit: "per_1k_chars",
    usd: 0,
    source: "free",
    effectiveFrom: "2026-01-01",
  },
];

export function priceOf(model: string, unit: PriceUnit): PriceEntry | undefined {
  return PROVIDER_PRICING.find((p) => p.model === model && p.unit === unit);
}

/** True when every number behind a cost came from a rate card rather than our own guess. */
export function priceIsPublished(model: string, unit: PriceUnit): boolean {
  const entry = priceOf(model, unit);
  return entry?.source === "published" || entry?.source === "free";
}

/** Token prices, derived from the catalogue so there is only one place to edit. */
export const MODEL_PRICING: Record<string, { input: number; output: number }> = Object.fromEntries(
  [...new Set(PROVIDER_PRICING.filter((p) => p.unit.startsWith("per_1m")).map((p) => p.model))].map(
    (model) => [
      model,
      {
        input: priceOf(model, "per_1m_input_tokens")?.usd ?? 2,
        output: priceOf(model, "per_1m_output_tokens")?.usd ?? 10,
      },
    ],
  ),
);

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

/** Per-call media estimates, derived from the same catalogue. */
export const MEDIA_PRICING = {
  "fal-flux-schnell": priceOf("fal-flux-schnell", "per_image")!.usd,
  "fal-flux-pro": priceOf("fal-flux-pro", "per_image")!.usd,
  "fal-video-5s": priceOf("fal-ai/minimax/video-01", "per_video_second")!.usd * 5,
  "sarvam-tts-per-1k-chars": priceOf("sarvam-tts", "per_1k_chars")!.usd,
  "sarvam-translate-per-1k-chars": priceOf("sarvam-translate", "per_1k_chars")!.usd,
  "openai-tts-per-1k-chars": priceOf("openai-tts", "per_1k_chars")!.usd,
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
