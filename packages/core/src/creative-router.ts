import {
  verticalRegistry,
  type AssetType,
  type BusinessVertical,
  CONTENT_FORMAT_META,
  CREATIVE_ROUTER_CONFIG,
  PLANS,
  planReel,
  PREMIUM_SECONDS_POLICY,
  type AssetAvailability,
  type ContentFormat,
  type PlanKey,
  type ReelPlan,
} from "@growthos/shared";

export interface RouterInput {
  /** Format suggested by the trend (what the trend looks like). */
  trendFormat: string;
  objective: string;
  confidence: number; // 0-1
  commercialRelevance: number; // 0-1
  assets: AssetAvailability;
  plan: PlanKey;
  /** Premium generative seconds still available this period (BRD §9.3, RULE-03). */
  premiumSecondsRemaining: number;
  hasIdentityConsent: boolean;
  /** User-forced format (from edit) wins when feasible. */
  requestedFormat?: string | null;
  /** Target duration for video formats. */
  durationSec?: number;
  /**
   * The brand's vertical. The routing ENGINE is identical for every vertical; the vertical
   * only supplies which creative patterns its audience responds to (BRD §12).
   */
  vertical?: BusinessVertical;
  /** Semantic asset types the brand actually has, used to match vertical patterns. */
  availableAssetTypes?: AssetType[];
}

export interface RouterDecision {
  format: ContentFormat;
  estimatedCredits: number;
  tier: number;
  reasons: string[];
  needsFinalRender: boolean;
  /** The vertical creative pattern this decision expresses, when one matched. */
  pattern?: { key: string; label: string } | null;
  usesVoiceover: boolean;
  /**
   * True when the render includes ANY premium generated seconds — the 3–7s hybrid hook,
   * not only the fully-generative format. Check `format === "GENERATIVE_VIDEO"` for that.
   */
  usesPremiumFootage: boolean;
  /** Concrete hybrid composition for video formats (BR-011). Null for static formats. */
  reelPlan: ReelPlan | null;
  premiumSeconds: number;
}

function isFormat(f: string): f is ContentFormat {
  return f in CONTENT_FORMAT_META;
}

/**
 * Cost-efficient creative router (BR-010).
 *
 * Two decisions happen here:
 *   1. Which format is the cheapest medium that can still meet the objective.
 *   2. For video formats, how the 30s is composed and how many premium seconds it may
 *      consume — delegated to the shared reel architecture so the policy lives in one place.
 *
 * Premium generative footage is gated on objective, confidence, plan budget and consent.
 */
export function routeCreative(i: RouterInput): RouterDecision {
  const reasons: string[] = [];
  // Vertical patterns whose required assets this brand actually has. The engine below is
  // unchanged for every vertical — this only reorders which format it prefers first.
  const vertical = verticalRegistry.get(i.vertical);
  const patterns = verticalRegistry.availablePatterns(i.vertical, i.availableAssetTypes ?? []);
  const preferredFormats = patterns.flatMap((p) => p.formats);
  const patternFor = (format: string) => {
    const p = patterns.find((x) => x.formats.includes(format));
    return p ? { key: p.key, label: p.label } : null;
  };
  const trendIsVideo = CONTENT_FORMAT_META[i.trendFormat]?.isVideo ?? true;
  const plan = PLANS[i.plan];
  const cfg = CREATIVE_ROUTER_CONFIG.generativeVideoRequires;
  const premiumRemaining = Math.max(
    0,
    Math.min(i.premiumSecondsRemaining, plan.premiumSecondsPerMonth + 1000),
  );

  /** How strongly this opportunity justifies spending premium seconds. */
  const justification = Math.min(
    1,
    i.confidence * 0.55 +
      i.commercialRelevance * 0.45 +
      (cfg.objectiveIn.includes(i.objective) ? 0.12 : 0),
  );

  const decide = (format: ContentFormat, why: string): RouterDecision => {
    const meta = CONTENT_FORMAT_META[format]!;
    reasons.push(why);
    const matched = patternFor(format);
    if (matched) reasons.push(`Matches the ${vertical.label} pattern "${matched.label}"`);
    const reelPlan = meta.isVideo
      ? planReel({
          format,
          durationSec: i.durationSec,
          assets: i.assets,
          premiumSecondsRemaining: premiumRemaining,
          justification,
          hasIdentityConsent: i.hasIdentityConsent,
        })
      : null;
    if (reelPlan) reasons.push(...reelPlan.notes);
    const premiumSeconds = reelPlan?.premiumSeconds ?? 0;
    // Premium footage is billed on top of the format's base credits.
    const premiumCredits = Math.ceil(premiumSeconds * 4);
    return {
      format,
      estimatedCredits: meta.baseCredits + premiumCredits,
      tier: meta.tier,
      reasons,
      pattern: patternFor(format),
      needsFinalRender: format !== "TEXT_POST",
      usesVoiceover: format === "VOICEOVER_REEL" || format === "AI_UGC",
      usesPremiumFootage: premiumSeconds > 0,
      reelPlan,
      premiumSeconds,
    };
  };

  if (i.requestedFormat && isFormat(i.requestedFormat)) {
    const f = i.requestedFormat;
    if (f === "GENERATIVE_VIDEO" && premiumRemaining < (i.durationSec ?? 30)) {
      reasons.push(
        `Fully generative video needs ${i.durationSec ?? 30}s of premium footage; only ${premiumRemaining}s remain on the ${plan.name} plan. Downgraded to a hybrid Reel.`,
      );
    } else if (f === "AI_UGC" && !i.hasIdentityConsent) {
      reasons.push("AI UGC requires a consented identity record; downgraded.");
    } else {
      return decide(f, "Format chosen by you.");
    }
  }

  if (!trendIsVideo) {
    if (i.trendFormat === "MEME")
      return decide("MEME", "Trend is a meme format: cheapest matching medium.");
    if (i.trendFormat === "CAROUSEL")
      return decide("CAROUSEL", "Trend is a carousel: template slides, no video render.");
    if (i.trendFormat === "TEXT_POST") return decide("TEXT_POST", "Text-first trend.");
    return decide("IMAGE", "Static trend: single branded image.");
  }

  // Video trend — pick the cheapest video medium we can actually produce.
  // Prefer a format the vertical's own creative patterns call for, when the assets allow it.
  if (
    preferredFormats.length &&
    i.assets.brandVideos > 0 &&
    preferredFormats.includes("PRODUCT_REEL")
  )
    return decide(
      "PRODUCT_REEL",
      `Using ${i.assets.brandVideos} existing brand video asset(s) — no generation needed`,
    );
  if (i.assets.brandVideos > 0)
    return decide(
      "PRODUCT_REEL",
      `Using ${i.assets.brandVideos} of your own video asset(s) — no generation cost for the demo segment.`,
    );
  if (i.trendFormat === "SCREEN_RECORDING_REEL")
    return decide(
      "SCREEN_RECORDING_REEL",
      "Screen-recording trend: template captions over screen capture.",
    );
  if (i.assets.brandImages + i.assets.beforeAfterImages >= 3) {
    if (
      i.trendFormat === "VOICEOVER_REEL" &&
      (i.objective === "LEADS" || i.objective === "SALES" || i.objective === "BOOKINGS")
    ) {
      return decide(
        "VOICEOVER_REEL",
        "Conversion objective + voiceover trend: TTS over your existing images.",
      );
    }
    return decide(
      "SLIDESHOW",
      `Composing ${i.assets.brandImages + i.assets.beforeAfterImages} of your images into a slideshow reel.`,
    );
  }
  if (i.trendFormat === "VOICEOVER_REEL" && i.confidence >= 0.6)
    return decide(
      "VOICEOVER_REEL",
      "Voiceover trend with good confidence: TTS over branded templates.",
    );

  const wantsGenerative =
    i.confidence >= cfg.minConfidence &&
    i.commercialRelevance >= cfg.minCommercialRelevance &&
    cfg.objectiveIn.includes(i.objective);
  if (
    wantsGenerative &&
    i.hasIdentityConsent &&
    premiumRemaining >= PREMIUM_SECONDS_POLICY.standardMin
  ) {
    return decide(
      "AI_UGC",
      "High-confidence conversion opportunity with a consented presenter — premium hook justified.",
    );
  }
  return decide(
    "TEMPLATE_REEL",
    "Default: branded template reel with text overlays (deterministic render).",
  );
}
