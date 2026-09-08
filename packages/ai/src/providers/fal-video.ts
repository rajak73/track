import type { VideoProvider, VideoRequest, VideoResponse } from "../types";
import { PROVIDER_PRICING } from "../pricing";

/**
 * fal.ai video provider (BRD §4). Configurable model so we are not locked to one forever.
 *
 * Guardrails enforced here (not just in the caller):
 *  - never requests more than MAX_PREMIUM_SECONDS_PER_RENDER
 *  - refuses when the estimated cost exceeds MAX_PREMIUM_COST_PER_RENDER
 *  - reports the real duration and cost back for accounting
 */

export interface FalVideoConfig {
  apiKey: string;
  model: string;
  maxSecondsPerRender: number;
  maxCostUsdPerRender: number;
  /** USD per second of generated footage for the configured model. */
  costPerSecondUsd: number;
}

/**
 * Per-second rates come from the central pricing catalogue (§16), so a model or provider
 * change is one data edit. Override with VIDEO_COST_PER_SECOND_USD once a rate is negotiated.
 */
export const FAL_MODEL_COSTS: Record<string, number> = Object.fromEntries(
  PROVIDER_PRICING.filter((p) => p.unit === "per_video_second" && p.provider === "fal").map((p) => [
    p.model,
    p.usd,
  ]),
);

export const DEFAULT_FAL_MODEL = "fal-ai/minimax/video-01";

export function readFalVideoConfig(env: NodeJS.ProcessEnv = process.env): FalVideoConfig | null {
  const apiKey = env.FAL_KEY;
  if (!apiKey) return null;
  const model = env.VIDEO_MODEL || DEFAULT_FAL_MODEL;
  const costPerSecondUsd = env.VIDEO_COST_PER_SECOND_USD
    ? Number(env.VIDEO_COST_PER_SECOND_USD)
    : (FAL_MODEL_COSTS[model] ?? 0.1);
  return {
    apiKey,
    model,
    maxSecondsPerRender: Number(env.MAX_PREMIUM_SECONDS_PER_RENDER ?? 10),
    maxCostUsdPerRender: Number(env.MAX_PREMIUM_COST_PER_RENDER ?? 1.5),
    costPerSecondUsd,
  };
}

export class PremiumBudgetExceededError extends Error {
  constructor(
    message: string,
    readonly details: {
      requestedSec: number;
      allowedSec: number;
      estimatedCostUsd: number;
      maxCostUsd: number;
    },
  ) {
    super(message);
    this.name = "PremiumBudgetExceededError";
  }
}

export class FalVideoProvider implements VideoProvider {
  readonly name = "fal";
  constructor(private readonly config: FalVideoConfig | null = readFalVideoConfig()) {}

  isAvailable(): boolean {
    return this.config !== null;
  }

  /** Pre-flight cost estimate shown to the user before any spend (BRD §4). */
  estimate(durationSec: number): {
    seconds: number;
    costUsd: number;
    model: string;
    withinLimits: boolean;
    reason?: string;
  } {
    const c = this.config;
    if (!c)
      return {
        seconds: 0,
        costUsd: 0,
        model: "unavailable",
        withinLimits: false,
        reason: "FAL_KEY is not configured",
      };
    // Coerce before clamping. Math.min(NaN, cap) is NaN, NaN > maxCost is false, and the whole
    // guard would then wave the request through with a NaN duration — a malformed reelPlan or a
    // mistyped VIDEO_COST_PER_SECOND_USD was enough to defeat the cost ceiling entirely.
    const requested = Number(durationSec);
    const seconds = Number.isFinite(requested)
      ? Math.min(Math.max(requested, 0), c.maxSecondsPerRender)
      : 0;
    const perSecond = Number.isFinite(c.costPerSecondUsd) ? c.costPerSecondUsd : Number.NaN;
    const costUsd = Number((seconds * perSecond).toFixed(4));
    // `!(cost <= cap)` rather than `cost > cap`, so a NaN cost fails closed instead of passing.
    if (!(costUsd <= c.maxCostUsdPerRender)) {
      return {
        seconds,
        costUsd,
        model: c.model,
        withinLimits: false,
        reason: Number.isFinite(costUsd)
          ? `Estimated $${costUsd} exceeds the per-render cap of $${c.maxCostUsdPerRender}`
          : "Premium cost could not be determined, so the render was refused",
      };
    }
    return { seconds, costUsd, model: c.model, withinLimits: true };
  }

  async generate(req: VideoRequest): Promise<VideoResponse> {
    const c = this.config;
    if (!c) throw new Error("fal video provider is not configured");
    const est = this.estimate(req.durationSec);
    if (!est.withinLimits) {
      throw new PremiumBudgetExceededError(
        est.reason ?? "Premium render exceeds configured limits",
        {
          requestedSec: req.durationSec,
          allowedSec: c.maxSecondsPerRender,
          estimatedCostUsd: est.costUsd,
          maxCostUsd: c.maxCostUsdPerRender,
        },
      );
    }
    const started = Date.now();
    const res = await fetch(`https://fal.run/${c.model}`, {
      method: "POST",
      headers: { Authorization: `Key ${c.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        prompt: req.prompt,
        aspect_ratio: req.aspect,
        duration: Math.round(est.seconds),
        ...(req.referenceImageBytes
          ? { image_url: `data:image/png;base64,${req.referenceImageBytes.toString("base64")}` }
          : {}),
      }),
      signal: AbortSignal.timeout(300000),
    });
    if (!res.ok)
      throw new Error(`fal video failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as {
      video?: { url: string; duration?: number };
      request_id?: string;
      timings?: { inference?: number };
    };
    if (!data.video?.url) throw new Error("fal returned no video URL");
    const media = await fetch(data.video.url, { signal: AbortSignal.timeout(120000) });
    if (!media.ok) throw new Error(`Could not download generated video: ${media.status}`);
    const bytes = Buffer.from(await media.arrayBuffer());
    const actualDuration = data.video.duration ?? est.seconds;
    return {
      bytes,
      mimeType: "video/mp4",
      placeholder: false,
      provider: this.name,
      model: c.model,
      latencyMs: Date.now() - started,
      costUsd: Number((actualDuration * c.costPerSecondUsd).toFixed(4)),
      externalId: data.request_id ?? null,
      requestedDurationSec: est.seconds,
      actualDurationSec: actualDuration,
      resultUrl: data.video.url,
    };
  }
}
