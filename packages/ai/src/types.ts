import type { z } from "zod";

export type ModelTier = "cheap" | "medium" | "premium";

export interface LLMRequest<TInput = unknown> {
  /** Stable task name; mock providers switch on this. */
  task: string;
  /** Structured input used by mock providers & for prompt building. */
  input: TInput;
  system: string;
  prompt: string;
  tier: ModelTier;
  maxTokens?: number;
  temperature?: number;
  /** When true the provider must return JSON parseable text. */
  json?: boolean;
}

export interface LLMResponse {
  text: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  costUsd: number;
}

export interface LLMProvider {
  readonly name: string;
  isAvailable(): boolean;
  modelForTier(tier: ModelTier): string;
  complete(req: LLMRequest): Promise<LLMResponse>;
}

export interface ImageRequest {
  prompt: string;
  negativePrompt?: string;
  width: number;
  height: number;
  seed?: number;
  brandColors?: string[];
  style?: string;
  label?: string;
}

export interface ImageResponse {
  bytes: Buffer;
  mimeType: string;
  provider: string;
  model: string;
  latencyMs: number;
  costUsd: number;
  width: number;
  height: number;
}

export interface ImageProvider {
  readonly name: string;
  isAvailable(): boolean;
  generate(req: ImageRequest): Promise<ImageResponse>;
}

export interface VideoRequest {
  prompt: string;
  durationSec: number;
  aspect: "9:16" | "16:9" | "1:1";
  referenceImageBytes?: Buffer;
}

export interface VideoResponse {
  /** Real providers return bytes; mock returns null and a `placeholder` flag so the
   * caller falls back to deterministic rendering. */
  bytes: Buffer | null;
  mimeType: string;
  placeholder: boolean;
  provider: string;
  model: string;
  latencyMs: number;
  costUsd: number;
  /** Live-provider accounting (BRD §4). Mock providers leave these unset. */
  externalId?: string | null;
  requestedDurationSec?: number;
  actualDurationSec?: number;
  resultUrl?: string | null;
}

export interface VideoProvider {
  readonly name: string;
  isAvailable(): boolean;
  generate(req: VideoRequest): Promise<VideoResponse>;
}

export interface SpeechRequest {
  text: string;
  language: string;
  voice?: string;
  speed?: number;
}

export interface SpeechResponse {
  bytes: Buffer;
  mimeType: string;
  durationSec: number;
  provider: string;
  model: string;
  latencyMs: number;
  costUsd: number;
}

export interface SpeechProvider {
  readonly name: string;
  isAvailable(): boolean;
  synthesize(req: SpeechRequest): Promise<SpeechResponse>;
}

export interface TranslationRequest {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
  mode?: "formal" | "colloquial" | "code-mixed";
}

export interface TranslationResponse {
  text: string;
  provider: string;
  model: string;
  latencyMs: number;
  costUsd: number;
}

export interface TranslationProvider {
  readonly name: string;
  isAvailable(): boolean;
  translate(req: TranslationRequest): Promise<TranslationResponse>;
}

export interface UsageRecord {
  kind: "LLM" | "IMAGE" | "VIDEO" | "TTS" | "TRANSLATION" | "RENDER";
  task: string;
  provider: string;
  model: string;
  tier: ModelTier;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
  costUsd: number;
  credits: number;
  status: "SUCCESS" | "FAILED";
  retryCount: number;
  error?: string;
  promptSummary?: string;
  /** Live media-provider accounting (BRD §4). */
  externalId?: string;
  requestedDurationSec?: number;
  actualDurationSec?: number;
  estimatedCostUsd?: number;
  resultUrl?: string;
}

export interface UsageContext {
  organizationId: string;
  brandId?: string;
  contentItemId?: string;
  versionId?: string;
}

export interface UsageRecorder {
  record(ctx: UsageContext, usage: UsageRecord): Promise<string | void>;
}

export type Schema<T> = z.ZodType<T>;
