import Anthropic from "@anthropic-ai/sdk";
import type { LLMProvider, LLMRequest, LLMResponse, ModelTier } from "../types";
import { ANTHROPIC_TIER_MODELS, tokenCostUsd } from "../pricing";

/**
 * Anthropic adapter. Tiering: cheap→Haiku 4.5 (classification/extraction),
 * medium→Sonnet 5 (scripts, adaptation), premium→Opus 5 (deep brand/trend reasoning).
 */
export class AnthropicLLMProvider implements LLMProvider {
  readonly name = "anthropic";
  private client: Anthropic | null = null;

  constructor(private readonly apiKey = process.env.ANTHROPIC_API_KEY) {}

  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }

  modelForTier(tier: ModelTier): string {
    return ANTHROPIC_TIER_MODELS[tier];
  }

  private getClient(): Anthropic {
    if (!this.client) this.client = new Anthropic({ apiKey: this.apiKey });
    return this.client;
  }

  async complete(req: LLMRequest): Promise<LLMResponse> {
    const model = this.modelForTier(req.tier);
    const started = Date.now();
    const system = req.json
      ? `${req.system}\n\nRespond with a single valid JSON object only. No prose, no markdown fences.`
      : req.system;

    const params: Anthropic.MessageCreateParamsNonStreaming = {
      model,
      max_tokens: req.maxTokens ?? 8000,
      system,
      messages: [{ role: "user", content: req.prompt }],
    };
    // Adaptive thinking is supported on Sonnet 5 / Opus 5; Haiku 4.5 uses the older API shape, so we omit it there.
    if (req.tier !== "cheap") {
      params.thinking = { type: "adaptive" };
      params.output_config = { effort: req.tier === "premium" ? "high" : "medium" };
    }

    const response = await this.getClient().messages.create(params);
    if (response.stop_reason === "refusal") {
      throw new Error(`Anthropic refused request for task ${req.task}`);
    }
    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");

    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    return {
      text,
      provider: this.name,
      model,
      inputTokens,
      outputTokens,
      latencyMs: Date.now() - started,
      costUsd: tokenCostUsd(model, inputTokens, outputTokens),
    };
  }
}
