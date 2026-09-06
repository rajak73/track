import { z } from "zod";

/**
 * Vertical definition system.
 *
 * GrowthOS core is vertical-agnostic: it knows about Offerings, Conversions, CTAs and Assets.
 * A vertical pack supplies the *vocabulary and defaults* for one kind of business — it never
 * supplies business logic. Core services read these definitions; they never branch on a
 * vertical name.
 */

export const BUSINESS_VERTICALS = [
  "SALON",
  "RESTAURANT",
  "FITNESS",
  "D2C",
  "SAAS",
  "LOCAL_SERVICE",
  "OTHER",
] as const;
export type BusinessVertical = (typeof BUSINESS_VERTICALS)[number];

/**
 * How ready a vertical is for real customers. Shown in onboarding so we never imply a
 * vertical is production-ready when only its architecture is proven.
 */
export const VERTICAL_STATUSES = [
  "PILOT_READY",
  "BETA",
  "ARCHITECTURE_READY",
  "COMING_SOON",
] as const;
export type VerticalStatus = (typeof VERTICAL_STATUSES)[number];

export const VERTICAL_STATUS_LABELS: Record<VerticalStatus, string> = {
  PILOT_READY: "Pilot ready",
  BETA: "Beta",
  ARCHITECTURE_READY: "Architecture ready",
  COMING_SOON: "Coming soon",
};

/** Generic conversion vocabulary. Verticals choose a subset and relabel it. */
export const CONVERSION_TYPES = [
  "BOOKING",
  "APPOINTMENT",
  "RESERVATION",
  "PURCHASE",
  "ORDER",
  "SIGNUP",
  "TRIAL",
  "DEMO_REQUEST",
  "MEMBERSHIP",
  "SUBSCRIPTION",
  "ENQUIRY",
  "STORE_VISIT",
  "OFFER_REDEMPTION",
  "CUSTOM",
] as const;
export type ConversionType = (typeof CONVERSION_TYPES)[number];

/**
 * Past-tense verb per conversion type, for staff-facing actions ("Mark booked", "Mark ordered").
 * Keyed by the shared vocabulary, so no screen has to know which vertical it is showing.
 */
export const CONVERSION_PAST_TENSE: Record<ConversionType, string> = {
  BOOKING: "booked",
  APPOINTMENT: "booked",
  RESERVATION: "reserved",
  PURCHASE: "purchased",
  ORDER: "ordered",
  SIGNUP: "signed up",
  TRIAL: "started",
  DEMO_REQUEST: "requested",
  MEMBERSHIP: "enrolled",
  SUBSCRIPTION: "subscribed",
  ENQUIRY: "enquired",
  STORE_VISIT: "visited",
  OFFER_REDEMPTION: "redeemed",
  CUSTOM: "converted",
};

/** Generic call-to-action vocabulary. */
export const CTA_TYPES = [
  "BOOK_NOW",
  "WHATSAPP",
  "BUY_NOW",
  "ORDER_NOW",
  "RESERVE_TABLE",
  "START_TRIAL",
  "SIGN_UP",
  "REQUEST_DEMO",
  "CALL_NOW",
  "VISIT_STORE",
  "LEARN_MORE",
  "CUSTOM",
] as const;
export type CtaType = (typeof CTA_TYPES)[number];

/** Where a tracked CTA sends the viewer. Attribution is identical for all of them. */
export const ATTRIBUTION_DESTINATIONS = [
  "WHATSAPP",
  "WEBSITE",
  "STORE",
  "LEAD_FORM",
  "RESERVATION",
  "CALL",
  "CUSTOM",
] as const;
export type AttributionDestination = (typeof ATTRIBUTION_DESTINATIONS)[number];

/** Semantic asset types across every vertical. */
export const ASSET_TYPES = [
  "PRODUCT_IMAGE",
  "SERVICE_IMAGE",
  "BEFORE_AFTER",
  "TRANSFORMATION",
  "PROCESS_VIDEO",
  "UGC",
  "TESTIMONIAL",
  "SCREEN_RECORDING",
  "LOCATION",
  "INTERIOR",
  "MENU",
  "FOOD_IMAGE",
  "TEAM",
  "LOGO",
  "BRAND_ASSET",
  "OTHER",
] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  PRODUCT_IMAGE: "Product image",
  SERVICE_IMAGE: "Service image",
  BEFORE_AFTER: "Before / after",
  TRANSFORMATION: "Transformation",
  PROCESS_VIDEO: "Process video",
  UGC: "Customer UGC",
  TESTIMONIAL: "Testimonial",
  SCREEN_RECORDING: "Screen recording",
  LOCATION: "Location / exterior",
  INTERIOR: "Interior",
  MENU: "Menu",
  FOOD_IMAGE: "Food image",
  TEAM: "Team",
  LOGO: "Logo",
  BRAND_ASSET: "Brand asset",
  OTHER: "Other",
};

/** Asset types that show an identifiable customer often enough to warrant a consent prompt. */
export const CONSENT_SENSITIVE_ASSET_TYPES: AssetType[] = [
  "BEFORE_AFTER",
  "TRANSFORMATION",
  "TESTIMONIAL",
  "UGC",
];

/** One onboarding question a vertical needs answered. Rendered generically by the UI. */
export interface VerticalField {
  key: string;
  label: string;
  hint: string;
  type: "text" | "textarea" | "number" | "url" | "phone" | "list";
  required: boolean;
  placeholder?: string;
}

/** A named creative pattern this vertical's audience responds to. */
export interface CreativePattern {
  key: string;
  label: string;
  description: string;
  /** Content formats that express this pattern, cheapest first. */
  formats: string[];
  /** Asset types this pattern needs; the creative router checks availability. */
  requiresAssets: AssetType[];
}

/** Extra claim restrictions on top of the platform-wide rules. */
export interface ClaimPolicyExtension {
  key: string;
  /** Serialised so the policy stays declarative data, not code. */
  pattern: string;
  flags: string;
  kind: string;
  why: string;
}

export interface VerticalDefinition {
  key: BusinessVertical;
  label: string;
  description: string;
  status: VerticalStatus;

  /** What this vertical calls the thing it sells. Core always calls it an Offering. */
  offeringLabel: { singular: string; plural: string };
  /** Categories offered in the offering editor. Free text is always allowed. */
  offeringCategories: string[];

  /** Conversion types this vertical uses, with its own labels. First entry is the default. */
  conversionTypes: ConversionType[];
  conversionLabels: Partial<Record<ConversionType, string>>;
  /** What this vertical calls a conversion in navigation and reports. */
  conversionLabel: { singular: string; plural: string };

  /** Content objectives that make sense here. First is the default. */
  objectives: string[];
  /** CTAs offered, first is the default. */
  ctas: CtaType[];
  /** Where tracked CTAs usually point. */
  attributionDestinations: AttributionDestination[];

  assetTypes: AssetType[];
  /** Asset types that most improve creative quality for this vertical. */
  keyAssetTypes: AssetType[];

  creativePatterns: CreativePattern[];
  /** Trend categories worth surfacing. */
  trendCategories: string[];
  /** Industry keys (legacy `Brand.industry`) that map to this vertical. */
  industryKeys: string[];

  onboardingFields: VerticalField[];
  claimPolicy: ClaimPolicyExtension[];

  /** Example offerings used in seeds, fixtures and empty states. */
  exampleOfferings: { name: string; category: string; priceMin?: number; priceMax?: number }[];
}

export const ctaSchema = z.enum(CTA_TYPES);
export const conversionTypeSchema = z.enum(CONVERSION_TYPES);
export const assetTypeSchema = z.enum(ASSET_TYPES);
export const verticalSchema = z.enum(BUSINESS_VERTICALS);
