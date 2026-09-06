import OpenAI from "openai";
import type { LLMProvider, LLMRequest, LLMResponse, ModelTier } from "../types";
import { OPENAI_TIER_MODELS, tokenCostUsd } from "../pricing";

export class OpenAILLMProvider implements LLMProvider {
  readonly name = "openai";
  private client: OpenAI | null = null;

  constructor(private readonly apiKey = process.env.OPENAI_API_KEY) {}

  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }

  modelForTier(tier: ModelTier): string {
    return OPENAI_TIER_MODELS[tier];
  }

  private getClient(): OpenAI {
    if (!this.client) this.client = new OpenAI({ apiKey: this.apiKey });
    return this.client;
  }

  async complete(req: LLMRequest): Promise<LLMResponse> {
    const model = this.modelForTier(req.tier);
    const started = Date.now();
    const response = await this.getClient().chat.completions.create({
      model,
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.prompt },
      ],
      max_completion_tokens: req.maxTokens ?? 8000,
      ...(req.json ? { response_format: { type: "json_object" as const } } : {}),
    });
    const choice = response.choices[0];
    const text = choice?.message?.content ?? "";
    const inputTokens = response.usage?.prompt_tokens ?? 0;
    const outputTokens = response.usage?.completion_tokens ?? 0;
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
