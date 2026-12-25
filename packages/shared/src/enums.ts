// Central string-literal unions mirroring Prisma enums. Kept here so that
// UI, services and tests can import them without depending on the Prisma client.

export const ORG_ROLES = ["OWNER", "ADMIN", "EDITOR", "REVIEWER", "VIEWER"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const PLATFORMS = ["INSTAGRAM", "YOUTUBE", "FACEBOOK", "LINKEDIN"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const CONTENT_FORMATS = [
  "TEXT_POST",
  "IMAGE",
  "CAROUSEL",
  "MEME",
  "SLIDESHOW",
  "TEMPLATE_REEL",
  "PRODUCT_REEL",
  "SCREEN_RECORDING_REEL",
  "VOICEOVER_REEL",
  "AI_UGC",
  "GENERATIVE_VIDEO",
] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export const VIDEO_FORMATS: ContentFormat[] = [
  "SLIDESHOW",
  "TEMPLATE_REEL",
  "PRODUCT_REEL",
  "SCREEN_RECORDING_REEL",
  "VOICEOVER_REEL",
  "AI_UGC",
  "GENERATIVE_VIDEO",
];

export const TREND_STATUSES = ["EMERGING", "RISING", "HOT", "SATURATED", "DECLINING"] as const;
export type TrendStatus = (typeof TREND_STATUSES)[number];

export const OPPORTUNITY_STATUSES = [
  "PROPOSED",
  "APPROVED",
  "REJECTED",
  "EDIT_REQUESTED",
  "SAVED",
  "GENERATING",
  "GENERATED",
  "SCHEDULED",
  "PUBLISHED",
] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

export const REJECTION_REASONS = [
  "NOT_MY_BRAND",
  "BAD_TREND",
  "WRONG_AUDIENCE",
  "TOO_GENERIC",
  "ALREADY_USED",
  "TOO_RISKY",
  "WRONG_TONE",
  "OTHER",
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const REJECTION_REASON_LABELS: Record<RejectionReason, string> = {
  NOT_MY_BRAND: "Not my brand",
  BAD_TREND: "Bad trend",
  WRONG_AUDIENCE: "Wrong audience",
  TOO_GENERIC: "Too generic",
  ALREADY_USED: "Already used",
  TOO_RISKY: "Too risky",
  WRONG_TONE: "Wrong tone",
  OTHER: "Other",
};

export const CONTENT_STATUSES = [
  "DRAFT",
  "NEEDS_APPROVAL",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHING",
  "PUBLISHED",
  "FAILED",
] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const PUBLICATION_STATUSES = [
  "QUEUED",
  "UPLOADING",
  "PROCESSING",
  "PUBLISHED",
  "FAILED",
  "RETRYING",
  "CANCELLED",
] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const JOB_STATUSES = [
  "QUEUED",
  "PROCESSING",
  "SUCCESS",
  "FAILED",
  "RETRYING",
  "CANCELLED",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_TYPES = [
  "BRAND_EXTRACTION",
  "TREND_INGESTION",
  "TREND_SCORING",
  "CONTENT_RECOMMENDATION",
  "COMPETITOR_ANALYSIS",
  "SCRIPT_GENERATION",
  "IMAGE_GENERATION",
  "VIDEO_GENERATION",
  "VIDEO_RENDER",
  "LOCALIZATION",
  "PUBLISHING",
  "ANALYTICS_SYNC",
  "LEAD_ATTRIBUTION",
  "REPORT_GENERATION",
  "WHATSAPP_DIGEST",
  "PERFORMANCE_DATASET_SYNC",
  "MEDIA_CLEANUP",
  "BILLING_RENEWAL",
] as const;
export type JobType = (typeof JOB_TYPES)[number];

export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CONVERTED", "LOST"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const ATTRIBUTION_MODELS = ["FIRST_TOUCH", "LAST_TOUCH"] as const;
export type AttributionModel = (typeof ATTRIBUTION_MODELS)[number];

export const GENERATION_KINDS = ["LLM", "IMAGE", "VIDEO", "TTS", "TRANSLATION", "RENDER"] as const;
export type GenerationKind = (typeof GENERATION_KINDS)[number];

/**
 * Platform-wide content objectives. Every vertical selects a subset from this list in its
 * pack — a vertical may not invent an objective the platform does not know, so analytics
 * and the recommender stay comparable across verticals.
 */
export const CONTENT_OBJECTIVES = [
  // Generic
  "AWARENESS",
  "ENGAGEMENT",
  "FOLLOWERS",
  "LEADS",
  "SALES",
  "FOOTFALL",
  // Vertical-specific outcomes
  "BOOKINGS",
  "APPOINTMENTS",
  "ORDERS",
  "RESERVATIONS",
  "VISIT_STORE",
  "WALK_INS",
  "OFFER_REDEMPTION",
  "SIGNUPS",
  "DEMOS",
  "TRIALS",
  "MEMBERSHIPS",
  "ENQUIRIES",
] as const;
export type ContentObjective = (typeof CONTENT_OBJECTIVES)[number];

export const TRACKING_LINK_KINDS = ["WEBSITE", "WHATSAPP", "LEAD_FORM", "CUSTOM"] as const;
export type TrackingLinkKind = (typeof TRACKING_LINK_KINDS)[number];
