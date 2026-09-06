import type { z } from "zod";
import type {
  ImageProvider,
  LLMProvider,
  LLMRequest,
  ModelTier,
  SpeechProvider,
  TranslationProvider,
  UsageContext,
  UsageRecorder,
  VideoProvider,
  ImageRequest,
  VideoRequest,
  SpeechRequest,
  TranslationRequest,
} from "./types";
import { creditsForCost } from "./pricing";
import { extractJson, truncate, withRetry } from "./util";
import { classifyProviderError, withTimeout, PROVIDER_TIMEOUTS_MS, ProviderError } from "./errors";
import { tierForTask } from "./tasks/contracts";

export interface AIServices {
  llm: LLMProvider;
  image: ImageProvider;
  video: VideoProvider;
  speech: SpeechProvider;
  translation: TranslationProvider;
}

export interface RunLLMOptions<T> {
  task: string;
  input: unknown;
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  tier?: ModelTier;
  maxTokens?: number;
  ctx: UsageContext;
  /** Minimum credits to charge for this task even if provider cost is ~0. */
  minCredits?: number;
}

export interface RunResult<T> {
  data: T;
  provider: string;
  model: string;
  costUsd: number;
  credits: number;
  latencyMs: number;
  generationId?: string;
}

/**
 * AI Model Router: picks tier per task, calls the configured provider, validates JSON
 * output against a schema (with one repair retry), and records usage/cost.
 */
export class ModelRouter {
  constructor(
    private readonly services: AIServices,
    private readonly recorder: UsageRecorder,
  ) {}

  get providers(): AIServices {
    return this.services;
  }

  async runLLM<T>(opts: RunLLMOptions<T>): Promise<RunResult<T>> {
    const tier = opts.tier ?? tierForTask(opts.task);
    const req: LLMRequest = {
      task: opts.task,
      input: opts.input,
      system: opts.system,
      prompt: opts.prompt,
      tier,
      json: true,
      maxTokens: opts.maxTokens,
    };
    const provider = this.services.llm;
    const started = Date.now();
    try {
      const { value, retries } = await withRetry(
        async (attempt) => {
          try {
            const res = await withTimeout(
              provider.complete(
                attempt === 0
                  ? req
                  : {
                      ...req,
                      prompt: `${req.prompt}\n\nYour previous answer was not valid JSON matching the schema. Return ONLY the JSON object.`,
                    },
              ),
              PROVIDER_TIMEOUTS_MS.llm,
              `${provider.name} ${opts.task}`,
            );
            const parsed = opts.schema.safeParse(extractJson(res.text));
            if (!parsed.success)
              throw new Error(
                `Schema validation failed for ${opts.task}: ${parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`,
              );
            return { res, data: parsed.data };
          } catch (err) {
            // Classify once, here, so the retry policy and the recorded failure agree.
            throw classifyProviderError(err, provider.name);
          }
        },
        {
          attempts: 3,
          isRetryable: (err) => err instanceof ProviderError && err.retryable,
          retryDelayMs: (err) => (err instanceof ProviderError ? err.retryAfterMs : undefined),
        },
      );
      const credits = creditsForCost(value.res.costUsd, opts.minCredits ?? 0);
      const generationId = await this.recorder.record(opts.ctx, {
        kind: "LLM",
        task: opts.task,
        provider: value.res.provider,
        model: value.res.model,
        tier,
        inputTokens: value.res.inputTokens,
        outputTokens: value.res.outputTokens,
        latencyMs: value.res.latencyMs,
        costUsd: value.res.costUsd,
        credits,
        status: "SUCCESS",
        retryCount: retries,
        promptSummary: truncate(opts.prompt),
      });
      return {
        data: value.data,
        provider: value.res.provider,
        model: value.res.model,
        costUsd: value.res.costUsd,
        credits,
        latencyMs: Date.now() - started,
        generationId: generationId ?? undefined,
      };
    } catch (err) {
      await this.recorder.record(opts.ctx, {
        kind: "LLM",
        task: opts.task,
        provider: provider.name,
        model: provider.modelForTier(tier),
        tier,
        latencyMs: Date.now() - started,
        costUsd: 0,
        credits: 0,
        status: "FAILED",
        retryCount: 2,
        error:
          err instanceof ProviderError
            ? `${err.kind}: ${err.message}`
            : err instanceof Error
              ? err.message
              : String(err),
        promptSummary: truncate(opts.prompt),
      });
      throw err;
    }
  }

  async generateImage(req: ImageRequest, ctx: UsageContext, task = "image") {
    const started = Date.now();
    const p = this.services.image;
    try {
      const res = await p.generate(req);
      const credits = creditsForCost(res.costUsd, 1);
      const generationId = await this.recorder.record(ctx, {
        kind: "IMAGE",
        task,
        provider: res.provider,
        model: res.model,
        tier: "medium",
        latencyMs: res.latencyMs,
        costUsd: res.costUsd,
        credits,
        status: "SUCCESS",
        retryCount: 0,
        promptSummary: truncate(req.prompt),
      });
      return { ...res, credits, generationId: generationId ?? undefined };
    } catch (err) {
      await this.recorder.record(ctx, {
        kind: "IMAGE",
        task,
        provider: p.name,
        model: "-",
        tier: "medium",
        latencyMs: Date.now() - started,
        costUsd: 0,
        credits: 0,
        status: "FAILED",
        retryCount: 0,
        error: String(err),
      });
      throw err;
    }
  }

  async generateVideo(req: VideoRequest, ctx: UsageContext, task = "generative_video") {
    const p = this.services.video;
    const started = Date.now();
    try {
      const res = await p.generate(req);
      const credits = creditsForCost(res.costUsd, res.placeholder ? 0 : 20);
      const generationId = await this.recorder.record(ctx, {
        kind: "VIDEO",
        task,
        provider: res.provider,
        model: res.model,
        tier: "premium",
        latencyMs: res.latencyMs,
        costUsd: res.costUsd,
        credits,
        status: "SUCCESS",
        retryCount: 0,
        promptSummary: truncate(req.prompt),
        externalId: res.externalId ?? undefined,
        requestedDurationSec: res.requestedDurationSec ?? req.durationSec,
        actualDurationSec: res.actualDurationSec,
        estimatedCostUsd: res.costUsd,
        resultUrl: res.resultUrl ?? undefined,
      });
      return { ...res, credits, generationId: generationId ?? undefined };
    } catch (err) {
      await this.recorder.record(ctx, {
        kind: "VIDEO",
        task,
        provider: p.name,
        model: "-",
        tier: "premium",
        latencyMs: Date.now() - started,
        costUsd: 0,
        credits: 0,
        status: "FAILED",
        retryCount: 0,
        error: err instanceof Error ? err.message : String(err),
        requestedDurationSec: req.durationSec,
        promptSummary: truncate(req.prompt),
      });
      throw err;
    }
  }

  async synthesize(req: SpeechRequest, ctx: UsageContext, task = "voiceover") {
    const p = this.services.speech;
    const res = await p.synthesize(req);
    const credits = creditsForCost(res.costUsd, 1);
    const generationId = await this.recorder.record(ctx, {
      kind: "TTS",
      task,
      provider: res.provider,
      model: res.model,
      tier: "cheap",
      latencyMs: res.latencyMs,
      costUsd: res.costUsd,
      credits,
      status: "SUCCESS",
      retryCount: 0,
      promptSummary: truncate(req.text),
    });
    return { ...res, credits, generationId: generationId ?? undefined };
  }

  async translate(req: TranslationRequest, ctx: UsageContext, task = "translate") {
    const p = this.services.translation;
    const res = await p.translate(req);
    const credits = creditsForCost(res.costUsd, 0);
    await this.recorder.record(ctx, {
      kind: "TRANSLATION",
      task,
      provider: res.provider,
      model: res.model,
      tier: "cheap",
      latencyMs: res.latencyMs,
      costUsd: res.costUsd,
      credits,
      status: "SUCCESS",
      retryCount: 0,
      promptSummary: truncate(req.text),
    });
    return { ...res, credits };
  }
}
