import { z } from "zod";
import type { SegmentRole } from "./reel-architecture";
import type { DataSourceClass } from "./provenance";

/**
 * Creator Mode vocabulary.
 *
 * GrowthOS has two product modes that share one content engine and do not share success
 * metrics. A business succeeds when content produces enquiries, bookings and rupees; a creator
 * succeeds when content produces reach, engagement and audience. Everything between the two —
 * trends, ideas, storyboard, generation, media, export — is the same machinery.
 *
 * This file is the creator counterpart to `verticals/` and it deliberately stops where that one
 * does: it supplies *vocabulary and defaults*, never behaviour. Core services read these
 * definitions; they never branch on a niche name.
 *
 * Why mode is not another vertical: a vertical describes what a business sells and how it
 * converts — offerings, conversion types, CTAs, attribution destinations. Every one of those
 * nouns is business-shaped. Creator Mode does not sell a different thing, it succeeds at a
 * different thing, which makes it an orthogonal axis rather than an eighth entry in a list
 * whose every field would be null. See docs/CREATOR_MODE_ARCHITECTURE.md.
 */

export const PRODUCT_MODES = ["BUSINESS", "CREATOR"] as const;
export type ProductMode = (typeof PRODUCT_MODES)[number];

export const PRODUCT_MODE_COPY: Record<
  ProductMode,
  { label: string; headline: string; oneLine: string }
> = {
  BUSINESS: {
    label: "I run a business",
    headline: "Business",
    oneLine: "Create content that brings enquiries, bookings and revenue.",
  },
  CREATOR: {
    label: "I create content",
    headline: "Creator",
    oneLine: "Know what to post and grow your audience.",
  },
};

/**
 * How ready Creator Mode is for real users. Mirrors `VerticalStatus` so a single honest
 * readiness vocabulary covers both modes and no surface has to invent its own wording.
 */
export const CREATOR_MODE_STATUS = "BETA" as const;

// =====================================================================
// NICHES
// =====================================================================

export const CREATOR_NICHES = [
  "TECHNOLOGY",
  "BEAUTY",
  "FASHION",
  "FITNESS",
  "FOOD",
  "TRAVEL",
  "EDUCATION",
  "FINANCE",
  "GAMING",
  "ENTERTAINMENT",
  "LIFESTYLE",
  "CAREER",
  "PHOTOGRAPHY",
  "PERSONAL_BRAND",
  "OTHER",
] as const;
export type CreatorNiche = (typeof CREATOR_NICHES)[number];

export interface CreatorNicheDefinition {
  key: CreatorNiche;
  label: string;
  /** Shown under the label when choosing a niche. One line, in the creator's words. */
  description: string;
  /** Trend categories worth surfacing for this niche. Consumed by the existing trend scorer. */
  trendCategories: string[];
  /** Pillars offered as a starting point. The creator may keep, edit or replace them. */
  suggestedPillars: ContentPillarKey[];
}

export const CREATOR_NICHE_REGISTRY: Record<CreatorNiche, CreatorNicheDefinition> = {
  TECHNOLOGY: {
    key: "TECHNOLOGY",
    label: "Technology",
    description: "Gadgets, apps, AI, software and how to use them.",
    trendCategories: ["TECH", "AI", "GADGETS", "PRODUCTIVITY"],
    suggestedPillars: ["EDUCATIONAL", "REVIEW", "TUTORIAL", "OPINION"],
  },
  BEAUTY: {
    key: "BEAUTY",
    label: "Beauty",
    description: "Skincare, makeup, hair and routines.",
    trendCategories: ["BEAUTY", "SKINCARE", "GRWM"],
    suggestedPillars: ["TUTORIAL", "REVIEW", "PERSONAL_EXPERIENCE", "TREND_REMIX"],
  },
  FASHION: {
    key: "FASHION",
    label: "Fashion",
    description: "Styling, outfits, thrift and occasion dressing.",
    trendCategories: ["FASHION", "STYLING", "OOTD"],
    suggestedPillars: ["TREND_REMIX", "LIST", "BEHIND_THE_SCENES", "OPINION"],
  },
  FITNESS: {
    key: "FITNESS",
    label: "Fitness",
    description: "Training, form, nutrition and progress.",
    trendCategories: ["FITNESS", "NUTRITION", "HOME_WORKOUT"],
    suggestedPillars: ["TUTORIAL", "PERSONAL_EXPERIENCE", "EDUCATIONAL", "LIST"],
  },
  FOOD: {
    key: "FOOD",
    label: "Food",
    description: "Recipes, reviews, street food and cooking technique.",
    trendCategories: ["FOOD", "RECIPE", "STREET_FOOD"],
    suggestedPillars: ["TUTORIAL", "REVIEW", "STORY", "BEHIND_THE_SCENES"],
  },
  TRAVEL: {
    key: "TRAVEL",
    label: "Travel",
    description: "Destinations, itineraries, budgets and logistics.",
    trendCategories: ["TRAVEL", "BUDGET_TRAVEL", "WEEKEND"],
    suggestedPillars: ["STORY", "LIST", "PERSONAL_EXPERIENCE", "EDUCATIONAL"],
  },
  EDUCATION: {
    key: "EDUCATION",
    label: "Education",
    description: "Exams, concepts, study method and coaching.",
    trendCategories: ["EDUCATION", "EXAMS", "STUDY"],
    suggestedPillars: ["EDUCATIONAL", "TUTORIAL", "LIST", "OPINION"],
  },
  FINANCE: {
    key: "FINANCE",
    label: "Finance",
    description: "Money basics, saving, investing and taxes.",
    trendCategories: ["FINANCE", "INVESTING", "PERSONAL_FINANCE"],
    suggestedPillars: ["EDUCATIONAL", "OPINION", "LIST", "STORY"],
  },
  GAMING: {
    key: "GAMING",
    label: "Gaming",
    description: "Gameplay, guides, reactions and setups.",
    trendCategories: ["GAMING", "ESPORTS", "SETUP"],
    suggestedPillars: ["REACTION", "TUTORIAL", "REVIEW", "ENTERTAINMENT"],
  },
  ENTERTAINMENT: {
    key: "ENTERTAINMENT",
    label: "Entertainment",
    description: "Film, music, comedy and pop culture.",
    trendCategories: ["ENTERTAINMENT", "FILM", "MUSIC"],
    suggestedPillars: ["REACTION", "OPINION", "TREND_REMIX", "ENTERTAINMENT"],
  },
  LIFESTYLE: {
    key: "LIFESTYLE",
    label: "Lifestyle",
    description: "Daily life, home, habits and routines.",
    trendCategories: ["LIFESTYLE", "ROUTINE", "HOME"],
    suggestedPillars: ["STORY", "BEHIND_THE_SCENES", "PERSONAL_EXPERIENCE", "LIST"],
  },
  CAREER: {
    key: "CAREER",
    label: "Career",
    description: "Jobs, interviews, workplace and skills.",
    trendCategories: ["CAREER", "JOBS", "INTERVIEW"],
    suggestedPillars: ["EDUCATIONAL", "STORY", "LIST", "OPINION"],
  },
  PHOTOGRAPHY: {
    key: "PHOTOGRAPHY",
    label: "Photography",
    description: "Shooting, editing, gear and technique.",
    trendCategories: ["PHOTOGRAPHY", "EDITING", "GEAR"],
    suggestedPillars: ["TUTORIAL", "BEHIND_THE_SCENES", "REVIEW", "EDUCATIONAL"],
  },
  PERSONAL_BRAND: {
    key: "PERSONAL_BRAND",
    label: "Personal brand",
    description: "Your own story, expertise and point of view.",
    trendCategories: ["PERSONAL_BRAND", "CAREER", "PRODUCTIVITY"],
    suggestedPillars: ["STORY", "OPINION", "EDUCATIONAL", "PERSONAL_EXPERIENCE"],
  },
  OTHER: {
    key: "OTHER",
    label: "Something else",
    description: "Tell us in your own words and we work from that.",
    trendCategories: [],
    suggestedPillars: ["EDUCATIONAL", "STORY", "OPINION", "ENTERTAINMENT"],
  },
};

export const CREATOR_NICHE_LIST: CreatorNicheDefinition[] = CREATOR_NICHES.map(
  (k) => CREATOR_NICHE_REGISTRY[k],
);

// =====================================================================
// PLATFORMS
// =====================================================================

/**
 * Where a creator publishes. Deliberately narrower than the `Platform` enum in the schema:
 * these are the short-form surfaces the reel architecture actually targets today, and the
 * product does not claim India-first TikTok support.
 */
export const CREATOR_PLATFORMS = ["INSTAGRAM", "YOUTUBE"] as const;
export type CreatorPlatform = (typeof CREATOR_PLATFORMS)[number];

/** The publishable output shape, which is what a recommendation actually targets. */
export const CONTENT_DESTINATIONS = ["INSTAGRAM_REEL", "YOUTUBE_SHORT"] as const;
export type ContentDestination = (typeof CONTENT_DESTINATIONS)[number];

export const CONTENT_DESTINATION_COPY: Record<
  ContentDestination,
  { label: string; platform: CreatorPlatform; aspect: string; maxSeconds: number }
> = {
  INSTAGRAM_REEL: {
    label: "Instagram Reel",
    platform: "INSTAGRAM",
    aspect: "9:16",
    maxSeconds: 90,
  },
  YOUTUBE_SHORT: {
    label: "YouTube Short",
    platform: "YOUTUBE",
    aspect: "9:16",
    maxSeconds: 60,
  },
};

export function destinationsFor(platforms: string[]): ContentDestination[] {
  const out = CONTENT_DESTINATIONS.filter((d) =>
    platforms.includes(CONTENT_DESTINATION_COPY[d].platform),
  );
  return out.length ? out : ["INSTAGRAM_REEL"];
}

// =====================================================================
// GOALS
// =====================================================================

/**
 * What the creator is trying to achieve. Every one of these is an audience outcome — none
 * promises income or brand deals, because GrowthOS cannot deliver either and saying so would
 * be the creator equivalent of an unearned revenue claim.
 */
export const CREATOR_GOALS = [
  "GROW_FOLLOWERS",
  "INCREASE_VIEWS",
  "IMPROVE_ENGAGEMENT",
  "POST_CONSISTENTLY",
  "BUILD_PERSONAL_BRAND",
  "GROW_SUBSCRIBERS",
  "DRIVE_PROFILE_VISITS",
] as const;
export type CreatorGoal = (typeof CREATOR_GOALS)[number];

export interface CreatorGoalDefinition {
  key: CreatorGoal;
  label: string;
  /** The metric this goal is judged by, so the performance page can lead with it. */
  primaryMetric: CreatorMetricKey;
  hint: string;
}

export const CREATOR_GOAL_REGISTRY: Record<CreatorGoal, CreatorGoalDefinition> = {
  GROW_FOLLOWERS: {
    key: "GROW_FOLLOWERS",
    label: "Grow followers",
    primaryMetric: "followersGained",
    hint: "More people choosing to keep seeing your work.",
  },
  INCREASE_VIEWS: {
    key: "INCREASE_VIEWS",
    label: "Increase views",
    primaryMetric: "views",
    hint: "Reach more people with each post.",
  },
  IMPROVE_ENGAGEMENT: {
    key: "IMPROVE_ENGAGEMENT",
    label: "Improve engagement",
    primaryMetric: "engagementRate",
    hint: "Fewer scrolls past, more likes, comments and saves.",
  },
  POST_CONSISTENTLY: {
    key: "POST_CONSISTENTLY",
    label: "Post consistently",
    primaryMetric: "postsPublished",
    hint: "Show up on a rhythm you can actually keep.",
  },
  BUILD_PERSONAL_BRAND: {
    key: "BUILD_PERSONAL_BRAND",
    label: "Build a personal brand",
    primaryMetric: "profileVisits",
    hint: "Be known for something specific.",
  },
  GROW_SUBSCRIBERS: {
    key: "GROW_SUBSCRIBERS",
    label: "Grow YouTube subscribers",
    primaryMetric: "subscribersGained",
    hint: "Turn Shorts viewers into subscribers.",
  },
  DRIVE_PROFILE_VISITS: {
    key: "DRIVE_PROFILE_VISITS",
    label: "Drive profile visits",
    primaryMetric: "profileVisits",
    hint: "Get people to look at everything else you have made.",
  },
};

export const CREATOR_GOAL_LIST: CreatorGoalDefinition[] = CREATOR_GOALS.map(
  (k) => CREATOR_GOAL_REGISTRY[k],
);

// =====================================================================
// CONTENT PILLARS
// =====================================================================

/**
 * Recurring themes a creator posts under. Pillars do for creator recommendation what offerings
 * do for business recommendation: they say what this account is *about*, so an idea can be
 * checked for fit rather than merely for trendiness.
 *
 * They are not offerings and must never be called services in Creator UI — nothing here is
 * sold, priced or booked.
 */
export const CONTENT_PILLAR_KEYS = [
  "EDUCATIONAL",
  "OPINION",
  "STORY",
  "TUTORIAL",
  "BEHIND_THE_SCENES",
  "REACTION",
  "TREND_REMIX",
  "LIST",
  "REVIEW",
  "PERSONAL_EXPERIENCE",
  "ENTERTAINMENT",
  "CUSTOM",
] as const;
export type ContentPillarKey = (typeof CONTENT_PILLAR_KEYS)[number];

export interface ContentPillarPreset {
  key: ContentPillarKey;
  label: string;
  description: string;
  /** Segment roles this pillar leans on hardest, used to bias the storyboard. */
  emphasises: SegmentRole[];
}

export const CONTENT_PILLAR_PRESETS: Record<ContentPillarKey, ContentPillarPreset> = {
  EDUCATIONAL: {
    key: "EDUCATIONAL",
    label: "Educational",
    description: "Teach one thing your audience did not know.",
    emphasises: ["HOOK", "DEMO", "BENEFITS"],
  },
  OPINION: {
    key: "OPINION",
    label: "Opinion",
    description: "Take a clear position and defend it.",
    emphasises: ["HOOK", "PROBLEM", "BENEFITS"],
  },
  STORY: {
    key: "STORY",
    label: "Story",
    description: "Something that happened, told with a beginning and an end.",
    emphasises: ["HOOK", "PROBLEM", "PROOF"],
  },
  TUTORIAL: {
    key: "TUTORIAL",
    label: "Tutorial",
    description: "Show the steps, in order, on camera.",
    emphasises: ["DEMO", "PROOF", "CTA"],
  },
  BEHIND_THE_SCENES: {
    key: "BEHIND_THE_SCENES",
    label: "Behind the scenes",
    description: "The process nobody usually sees.",
    emphasises: ["HOOK", "DEMO"],
  },
  REACTION: {
    key: "REACTION",
    label: "Reaction",
    description: "Respond to something happening in your niche, in your own words.",
    emphasises: ["HOOK", "PROBLEM", "BENEFITS"],
  },
  TREND_REMIX: {
    key: "TREND_REMIX",
    label: "Trend remix",
    description: "Take a rising format and do your own version of it.",
    emphasises: ["HOOK", "DEMO"],
  },
  LIST: {
    key: "LIST",
    label: "List",
    description: "Three to five things, tightly cut.",
    emphasises: ["HOOK", "BENEFITS", "CTA"],
  },
  REVIEW: {
    key: "REVIEW",
    label: "Review",
    description: "An honest verdict on something you actually used.",
    emphasises: ["PROOF", "BENEFITS", "CTA"],
  },
  PERSONAL_EXPERIENCE: {
    key: "PERSONAL_EXPERIENCE",
    label: "Personal experience",
    description: "What you tried, and what actually happened.",
    emphasises: ["HOOK", "PROBLEM", "PROOF"],
  },
  ENTERTAINMENT: {
    key: "ENTERTAINMENT",
    label: "Entertainment",
    description: "Made to be enjoyed, not to teach.",
    emphasises: ["HOOK", "DEMO"],
  },
  CUSTOM: {
    key: "CUSTOM",
    label: "Custom",
    description: "A theme you define yourself.",
    emphasises: ["HOOK"],
  },
};

export const CONTENT_PILLAR_LIST: ContentPillarPreset[] = CONTENT_PILLAR_KEYS.filter(
  (k) => k !== "CUSTOM",
).map((k) => CONTENT_PILLAR_PRESETS[k]);

// =====================================================================
// STORYBOARD LABELS
// =====================================================================

/**
 * The same six segments, named for the audience each mode is talking to. There is exactly one
 * storyboard engine; this is the only thing that differs, and it is a label lookup.
 */
export const SEGMENT_LABELS: Record<ProductMode, Record<SegmentRole, string>> = {
  BUSINESS: {
    HOOK: "Hook",
    PROBLEM: "Problem",
    DEMO: "Demo",
    PROOF: "Proof",
    BENEFITS: "Benefits",
    CTA: "Call to action",
  },
  CREATOR: {
    HOOK: "Hook",
    PROBLEM: "Set-up",
    DEMO: "Main value",
    PROOF: "Proof / demo",
    BENEFITS: "Payoff",
    CTA: "Call to action",
  },
};

export function segmentLabel(mode: ProductMode, role: SegmentRole): string {
  return SEGMENT_LABELS[mode][role];
}

// =====================================================================
// POSTING RHYTHM
// =====================================================================

export const POSTING_FREQUENCIES = ["DAILY", "FOUR_A_WEEK", "TWICE_A_WEEK", "WEEKLY"] as const;
export type PostingFrequency = (typeof POSTING_FREQUENCIES)[number];

export const POSTING_FREQUENCY_COPY: Record<
  PostingFrequency,
  { label: string; postsPerWeek: number }
> = {
  DAILY: { label: "Most days", postsPerWeek: 6 },
  FOUR_A_WEEK: { label: "About four times a week", postsPerWeek: 4 },
  TWICE_A_WEEK: { label: "Twice a week", postsPerWeek: 2 },
  WEEKLY: { label: "Once a week", postsPerWeek: 1 },
};

/** Days without a post after which Home should say something about it. */
export function quietDaysThreshold(frequency: PostingFrequency): number {
  return Math.max(2, Math.ceil(7 / POSTING_FREQUENCY_COPY[frequency].postsPerWeek) + 1);
}

// =====================================================================
// METRICS
// =====================================================================

/**
 * What Creator Mode measures. Revenue is deliberately absent: nothing in the creator product
 * produces rupees, so showing a revenue figure would be inventing one.
 */
export const CREATOR_METRIC_KEYS = [
  "views",
  "likes",
  "comments",
  "shares",
  "saves",
  "followersGained",
  "subscribersGained",
  "profileVisits",
  "engagementRate",
  "postsPublished",
] as const;
export type CreatorMetricKey = (typeof CREATOR_METRIC_KEYS)[number];

export interface CreatorMetricDefinition {
  key: CreatorMetricKey;
  label: string;
  /** True when a creator can reasonably read it off their own app and type it in. */
  manuallyEnterable: boolean;
  /** Derived metrics are computed, never entered or fetched. */
  derived?: boolean;
  hint: string;
}

export const CREATOR_METRICS: Record<CreatorMetricKey, CreatorMetricDefinition> = {
  views: {
    key: "views",
    label: "Views",
    manuallyEnterable: true,
    hint: "Plays this post got.",
  },
  likes: { key: "likes", label: "Likes", manuallyEnterable: true, hint: "" },
  comments: { key: "comments", label: "Comments", manuallyEnterable: true, hint: "" },
  shares: { key: "shares", label: "Shares", manuallyEnterable: true, hint: "" },
  saves: {
    key: "saves",
    label: "Saves",
    manuallyEnterable: true,
    hint: "Not shown on every account.",
  },
  followersGained: {
    key: "followersGained",
    label: "Followers gained",
    manuallyEnterable: true,
    hint: "From this post, if your app breaks it down.",
  },
  subscribersGained: {
    key: "subscribersGained",
    label: "Subscribers gained",
    manuallyEnterable: true,
    hint: "YouTube only.",
  },
  profileVisits: {
    key: "profileVisits",
    label: "Profile visits",
    manuallyEnterable: true,
    hint: "Not shown on every account.",
  },
  engagementRate: {
    key: "engagementRate",
    label: "Engagement rate",
    manuallyEnterable: false,
    derived: true,
    hint: "Likes, comments, shares and saves as a share of views.",
  },
  postsPublished: {
    key: "postsPublished",
    label: "Posts published",
    manuallyEnterable: false,
    derived: true,
    hint: "Counted by GrowthOS from what you marked as published.",
  },
};

/** The fields the manual-entry form offers, in the order a creator reads them off their app. */
export const MANUAL_METRIC_FIELDS: CreatorMetricKey[] = [
  "views",
  "likes",
  "comments",
  "shares",
  "saves",
  "followersGained",
  "subscribersGained",
  "profileVisits",
];

export function engagementRate(m: {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
}): number | null {
  if (!m.views) return null;
  return (m.likes + m.comments + m.shares + m.saves) / m.views;
}

/**
 * How a creator metric reached us, expressed in the platform's existing provenance vocabulary
 * so one badge component and one honesty rule cover both modes.
 *
 * The mapping matters more than it looks: a number a creator typed in is USER_SUPPLIED, and
 * showing it as though Instagram reported it is precisely the lie the provenance system exists
 * to prevent.
 */
export const CREATOR_METRIC_SOURCES = ["PLATFORM_REPORTED", "USER_SUPPLIED", "DEMO"] as const;
export type CreatorMetricSource = (typeof CREATOR_METRIC_SOURCES)[number];

export const CREATOR_METRIC_SOURCE_CLASS: Record<CreatorMetricSource, DataSourceClass> = {
  PLATFORM_REPORTED: "REAL",
  USER_SUPPLIED: "USER_SUPPLIED",
  DEMO: "SYNTHETIC",
};

export const CREATOR_METRIC_SOURCE_LABEL: Record<CreatorMetricSource, string> = {
  PLATFORM_REPORTED: "From the platform",
  USER_SUPPLIED: "Entered by you",
  DEMO: "Demo data",
};

export function creatorMetricSourceFor(sourceClass: DataSourceClass): CreatorMetricSource {
  if (sourceClass === "REAL" || sourceClass === "CURATED") return "PLATFORM_REPORTED";
  if (sourceClass === "USER_SUPPLIED") return "USER_SUPPLIED";
  return "DEMO";
}

// =====================================================================
// RECOMMENDATION LANGUAGE
// =====================================================================

/**
 * Why an idea was recommended, said the way a creator would say it. The ranking maths is
 * unchanged and shared; only the sentence differs, because "commercialFit 0.72" is not a
 * reason anybody can act on.
 */
export const CREATOR_REASONS = {
  RISING_FORMAT: "Rising format right now",
  NICHE_FIT: "Strong fit for your niche",
  PILLAR_MATCH: (pillar: string) => `Matches your ${pillar.toLowerCase()} pillar`,
  FRESH_TOPIC: "Fresh topic you have not covered",
  USES_FOOTAGE: "Works with footage you already have",
  WORKED_BEFORE: "Close to a post that worked for you",
  CONSISTENCY: "Keeps you posting on your rhythm",
} as const;

// =====================================================================
// LEARNING
// =====================================================================

/**
 * The order in which evidence is trusted when recommending to a creator. Earlier sources are
 * stronger. Stated as data so the performance page can show the creator which rung they are on
 * instead of implying the system knows more than it does.
 */
export const CREATOR_LEARNING_TIERS = [
  {
    key: "OWN_PERFORMANCE",
    label: "Your own published results",
    minPosts: 5,
    description: "What your audience actually responded to.",
  },
  {
    key: "OWN_DECISIONS",
    label: "What you approve and reject",
    minPosts: 1,
    description: "The ideas you said yes and no to.",
  },
  {
    key: "PILLAR_HISTORY",
    label: "Your content pillars",
    minPosts: 1,
    description: "The themes you chose to post under.",
  },
  {
    key: "NICHE_PRIORS",
    label: "Others in your niche",
    minPosts: 0,
    description: "General patterns for this kind of account.",
  },
  {
    key: "TREND_FIT",
    label: "Trend fit",
    minPosts: 0,
    description: "How well an idea matches what is rising.",
  },
] as const;
export type CreatorLearningTierKey = (typeof CREATOR_LEARNING_TIERS)[number]["key"];

/**
 * Which rung the account is actually on. Deliberately conservative: with four published posts
 * GrowthOS is not learning from performance, it is guessing from priors, and it should say so.
 */
export function creatorLearningTier(publishedWithMetrics: number, decisions: number) {
  if (publishedWithMetrics >= 5) return CREATOR_LEARNING_TIERS[0];
  if (decisions >= 1) return CREATOR_LEARNING_TIERS[1];
  return CREATOR_LEARNING_TIERS[3];
}

// =====================================================================
// SCHEMAS
// =====================================================================

export const productModeSchema = z.enum(PRODUCT_MODES);
export const creatorNicheSchema = z.enum(CREATOR_NICHES);
export const creatorGoalSchema = z.enum(CREATOR_GOALS);
export const creatorPlatformSchema = z.enum(CREATOR_PLATFORMS);
export const contentDestinationSchema = z.enum(CONTENT_DESTINATIONS);
export const postingFrequencySchema = z.enum(POSTING_FREQUENCIES);
export const contentPillarKeySchema = z.enum(CONTENT_PILLAR_KEYS);

export const manualMetricsSchema = z.object({
  postUrl: z.string().url().optional().or(z.literal("")),
  views: z.number().int().min(0).max(1_000_000_000),
  likes: z.number().int().min(0).max(1_000_000_000),
  comments: z.number().int().min(0).max(1_000_000_000),
  shares: z.number().int().min(0).max(1_000_000_000),
  saves: z.number().int().min(0).max(1_000_000_000),
  followersGained: z.number().int().min(0).max(100_000_000),
  subscribersGained: z.number().int().min(0).max(100_000_000),
  profileVisits: z.number().int().min(0).max(1_000_000_000),
});
export type ManualMetricsInput = z.infer<typeof manualMetricsSchema>;
