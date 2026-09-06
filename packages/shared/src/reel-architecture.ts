/**
 * Hybrid 30-second Reel architecture (BRD §9).
 *
 * RULE-01: a 30-second Reel is NOT 30 seconds of generative video. Premium footage is a
 * scarce, metered resource. This module is the single place that decides how a finished
 * Reel is composed and how many premium seconds it is allowed to consume.
 */
import type { ContentFormat } from "./enums";

export type SegmentRole = "HOOK" | "PROBLEM" | "DEMO" | "PROOF" | "BENEFITS" | "CTA";

export type MediaSource =
  | "PREMIUM_AI_VIDEO" // metered generative footage
  | "AI_IMAGE" // static AI image, cheap
  | "BRAND_VIDEO" // customer-supplied footage
  | "BRAND_IMAGE" // customer-supplied stills (incl. before/after)
  | "TEMPLATE" // deterministic branded template frame
  | "BROLL" // stock/licensed b-roll
  | "TEXT_CARD"; // pure typographic frame

export interface ReelSegmentSpec {
  role: SegmentRole;
  startSec: number;
  durationSec: number;
  /** Ordered by preference; the router picks the first source the brand can actually satisfy. */
  preferredSources: MediaSource[];
  /** True when this segment MAY use premium footage if justified and within budget. */
  premiumEligible: boolean;
  purpose: string;
}

/** Default 30s composition from BRD §9.2. */
export const DEFAULT_REEL_BLUEPRINT: ReelSegmentSpec[] = [
  {
    role: "HOOK",
    startSec: 0,
    durationSec: 3,
    preferredSources: ["PREMIUM_AI_VIDEO", "BRAND_VIDEO", "AI_IMAGE", "TEMPLATE"],
    premiumEligible: true,
    purpose: "Stop the scroll.",
  },
  {
    role: "PROBLEM",
    startSec: 3,
    durationSec: 4,
    preferredSources: ["BRAND_VIDEO", "AI_IMAGE", "PREMIUM_AI_VIDEO", "TEMPLATE"],
    premiumEligible: true,
    purpose: "Create relevance.",
  },
  {
    role: "DEMO",
    startSec: 7,
    durationSec: 7,
    preferredSources: ["BRAND_VIDEO", "BRAND_IMAGE", "BROLL", "TEMPLATE"],
    premiumEligible: false,
    purpose: "Show the actual offer.",
  },
  {
    role: "PROOF",
    startSec: 14,
    durationSec: 6,
    preferredSources: ["BRAND_IMAGE", "BRAND_VIDEO", "TEMPLATE"],
    premiumEligible: false,
    purpose: "Reduce uncertainty (before/after, testimonial).",
  },
  {
    role: "BENEFITS",
    startSec: 20,
    durationSec: 5,
    preferredSources: ["BROLL", "BRAND_IMAGE", "TEXT_CARD", "TEMPLATE"],
    premiumEligible: false,
    purpose: "Reinforce value.",
  },
  {
    role: "CTA",
    startSec: 25,
    durationSec: 5,
    preferredSources: ["TEMPLATE", "TEXT_CARD"],
    premiumEligible: false,
    purpose: "Create measurable action.",
  },
];

/** BRD §9.3: standard Reels should carry roughly 3–7 seconds of premium footage. */
export const PREMIUM_SECONDS_POLICY = {
  standardMin: 3,
  standardMax: 7,
  /** Absolute ceiling for any single non-exception creative. */
  hardCapPerReel: 10,
  /** Fully generative output is a premium exception, not the baseline. */
  exceptionFormats: ["GENERATIVE_VIDEO"] as ContentFormat[],
};

export interface PlannedSegment extends ReelSegmentSpec {
  chosenSource: MediaSource;
  /** Premium seconds actually allocated to this segment (0 for every non-premium source). */
  premiumSeconds: number;
  /** Why this source was chosen — surfaced to the user for explainability. */
  reason: string;
}

export interface ReelPlan {
  totalDurationSec: number;
  premiumSeconds: number;
  segments: PlannedSegment[];
  /** True when the plan respects the standard 3–7s premium envelope. */
  withinStandardEnvelope: boolean;
  notes: string[];
}

export interface AssetAvailability {
  brandVideos: number;
  brandImages: number;
  beforeAfterImages: number;
  testimonialAssets: number;
  logo: boolean;
}

export interface ReelPlanInput {
  format: ContentFormat;
  durationSec?: number;
  assets: AssetAvailability;
  /** Premium seconds the org may still spend this period. */
  premiumSecondsRemaining: number;
  /** 0..1 — how strongly the opportunity justifies premium footage. */
  justification: number;
  /** Whether an identity consent record exists for AI presenter footage. */
  hasIdentityConsent: boolean;
}

/**
 * Builds the concrete media plan for a Reel. Premium footage is allocated only to
 * premium-eligible segments, only while justification and the remaining budget allow,
 * and never beyond the per-Reel hard cap.
 */
export function planReel(input: ReelPlanInput): ReelPlan {
  const duration = input.durationSec ?? 30;
  const scale = duration / 30;
  const notes: string[] = [];
  const isException = PREMIUM_SECONDS_POLICY.exceptionFormats.includes(input.format);

  // Premium budget for this creative.
  let premiumBudget = 0;
  if (isException) {
    premiumBudget = Math.min(duration, input.premiumSecondsRemaining);
    notes.push("Fully generative format is a premium exception (BRD §9.3) and bills every second.");
  } else if (input.justification >= 0.75 && input.hasIdentityConsent) {
    premiumBudget = PREMIUM_SECONDS_POLICY.standardMax;
    notes.push(
      "High-justification opportunity with consented presenter: full premium hook + setup.",
    );
  } else if (input.justification >= 0.55) {
    premiumBudget = PREMIUM_SECONDS_POLICY.standardMin;
    notes.push("Standard premium envelope: a premium hook only.");
  } else {
    notes.push(
      "Justification below the premium threshold — composed entirely from assets and templates.",
    );
  }
  premiumBudget = Math.min(
    premiumBudget,
    PREMIUM_SECONDS_POLICY.hardCapPerReel,
    Math.max(0, input.premiumSecondsRemaining),
  );
  if (premiumBudget === 0 && input.premiumSecondsRemaining <= 0 && input.justification >= 0.55) {
    notes.push(
      "Premium seconds for this period are exhausted; falling back to asset-composed media.",
    );
  }

  let videos = input.assets.brandVideos;
  let beforeAfter = input.assets.beforeAfterImages;
  let images = input.assets.brandImages;
  let premiumLeft = premiumBudget;

  // A fully generative creative is the one case where every segment may draw premium footage.
  const blueprint: ReelSegmentSpec[] = isException
    ? DEFAULT_REEL_BLUEPRINT.map((s) => ({
        ...s,
        premiumEligible: s.role !== "CTA",
        preferredSources:
          s.role === "CTA"
            ? s.preferredSources
            : ([
                "PREMIUM_AI_VIDEO",
                ...s.preferredSources.filter((x) => x !== "PREMIUM_AI_VIDEO"),
              ] as MediaSource[]),
      }))
    : DEFAULT_REEL_BLUEPRINT;

  const segments: PlannedSegment[] = blueprint.map((spec) => {
    const durationSec = Number((spec.durationSec * scale).toFixed(2));
    for (const source of spec.preferredSources) {
      if (source === "PREMIUM_AI_VIDEO") {
        if (!spec.premiumEligible || premiumLeft <= 0) continue;
        const alloc = Number(Math.min(premiumLeft, durationSec).toFixed(2));
        premiumLeft = Number((premiumLeft - alloc).toFixed(2));
        return {
          ...spec,
          durationSec,
          chosenSource: source,
          premiumSeconds: alloc,
          reason: `Premium footage justified for the ${spec.role.toLowerCase()} segment.`,
        };
      }
      if (source === "BRAND_VIDEO") {
        if (videos <= 0) continue;
        videos -= 1;
        return {
          ...spec,
          durationSec,
          chosenSource: source,
          premiumSeconds: 0,
          reason: "Using your own footage — no generation cost.",
        };
      }
      if (source === "BRAND_IMAGE") {
        if (spec.role === "PROOF" && beforeAfter > 0) {
          beforeAfter -= 1;
          return {
            ...spec,
            durationSec,
            chosenSource: source,
            premiumSeconds: 0,
            reason: "Before/after proof from your asset library.",
          };
        }
        if (images <= 0) continue;
        images -= 1;
        return {
          ...spec,
          durationSec,
          chosenSource: source,
          premiumSeconds: 0,
          reason: "Composed from your uploaded images.",
        };
      }
      if (source === "AI_IMAGE") {
        return {
          ...spec,
          durationSec,
          chosenSource: source,
          premiumSeconds: 0,
          reason: "Static AI image with motion — far cheaper than generated video.",
        };
      }
      if (source === "BROLL" || source === "TEMPLATE" || source === "TEXT_CARD") {
        return {
          ...spec,
          durationSec,
          chosenSource: source,
          premiumSeconds: 0,
          reason:
            source === "TEMPLATE"
              ? "Deterministic branded template."
              : source === "TEXT_CARD"
                ? "Typographic frame with voiceover."
                : "Licensed b-roll with text overlay.",
        };
      }
    }
    return {
      ...spec,
      durationSec,
      chosenSource: "TEMPLATE",
      premiumSeconds: 0,
      reason: "Fallback to a deterministic branded template.",
    };
  });

  const premiumSeconds = Number(segments.reduce((a, s) => a + s.premiumSeconds, 0).toFixed(2));
  const withinStandardEnvelope =
    isException || premiumSeconds <= PREMIUM_SECONDS_POLICY.standardMax;
  if (!withinStandardEnvelope)
    notes.push("Plan exceeds the standard premium envelope and requires explicit approval.");
  return { totalDurationSec: duration, premiumSeconds, segments, withinStandardEnvelope, notes };
}

/** Human summary used on preview cards and approval dialogs. */
export function describeReelPlan(plan: ReelPlan): string {
  const sourceCounts = new Map<MediaSource, number>();
  for (const s of plan.segments)
    sourceCounts.set(s.chosenSource, (sourceCounts.get(s.chosenSource) ?? 0) + 1);
  const parts = [...sourceCounts].map(
    ([src, n]) => `${n}× ${src.toLowerCase().replace(/_/g, " ")}`,
  );
  return `${plan.totalDurationSec}s from ${parts.join(", ")} · ${plan.premiumSeconds}s premium footage`;
}
