/**
 * Pilot configuration and KPI definitions (BRD §14, §15, §23).
 *
 * Nothing here is hardcoded to a single city or price — OD-01 and OD-07 require both to be
 * configurable. Hyderabad is only the demo default.
 */

export const PILOT_STATUSES = ["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"] as const;
export type PilotStatus = (typeof PILOT_STATUSES)[number];

export const ONBOARDING_STATES = [
  "NOT_READY",
  "PARTIAL",
  "READY_TO_PUBLISH",
  "PILOT_ACTIVE",
] as const;
export type OnboardingState = (typeof ONBOARDING_STATES)[number];

export const SUPPORT_INTENSITIES = [
  "NO_MANUAL_HELP",
  "LIGHT_EDIT",
  "OPERATOR_EDIT",
  "OPERATOR_CREATED",
  "TECHNICAL_INTERVENTION",
] as const;
export type SupportIntensity = (typeof SUPPORT_INTENSITIES)[number];

export const SUPPORT_INTENSITY_LABELS: Record<SupportIntensity, string> = {
  NO_MANUAL_HELP: "No manual help",
  LIGHT_EDIT: "Light edit by owner",
  OPERATOR_EDIT: "GrowthOS operator edited",
  OPERATOR_CREATED: "GrowthOS operator created",
  TECHNICAL_INTERVENTION: "Engineer had to intervene",
};

/** Support levels that mean a human at GrowthOS touched the creative. */
export const OPERATOR_TOUCHED: SupportIntensity[] = [
  "OPERATOR_EDIT",
  "OPERATOR_CREATED",
  "TECHNICAL_INTERVENTION",
];

export const CREATIVE_VERDICTS = ["USE_AS_IS", "MINOR_EDIT", "MAJOR_EDIT", "REJECTED"] as const;
export type CreativeVerdict = (typeof CREATIVE_VERDICTS)[number];

export const CREATIVE_VERDICT_LABELS: Record<CreativeVerdict, string> = {
  USE_AS_IS: "Use as is",
  MINOR_EDIT: "Needed a minor edit",
  MAJOR_EDIT: "Needed a major edit",
  REJECTED: "Not usable",
};

export const VERDICT_REASONS = [
  "HOOK",
  "VISUALS",
  "BRAND_FIT",
  "LANGUAGE",
  "OFFER",
  "QUALITY",
  "GENERIC",
  "WRONG_TREND",
] as const;
export type VerdictReason = (typeof VERDICT_REASONS)[number];

export const VERDICT_REASON_LABELS: Record<VerdictReason, string> = {
  HOOK: "Hook didn't land",
  VISUALS: "Visuals",
  BRAND_FIT: "Doesn't fit the brand",
  LANGUAGE: "Language / tone",
  OFFER: "Wrong offer",
  QUALITY: "Production quality",
  GENERIC: "Too generic",
  WRONG_TREND: "Wrong trend",
};

export const PAYMENT_METHODS = ["UPI", "CARD", "CASH", "RAZORPAY", "OTHER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  UPI: "UPI",
  CARD: "Card",
  CASH: "Cash",
  RAZORPAY: "Razorpay",
  OTHER: "Other",
};

/** OD-07: founding pilot price offers are configuration, not constants in code paths. */
export const PILOT_PRICE_OPTIONS = [1499, 1999] as const;
export const DEFAULT_PILOT_PRICE_INR = Number(process.env.PILOT_DEFAULT_PRICE_INR ?? 1499);

/** OD-01: default demo city only. Any city string is accepted. */
export const DEFAULT_PILOT_CITY = process.env.PILOT_DEFAULT_CITY ?? "Hyderabad";

/**
 * Pilot success hypotheses (BRD §14). These are thresholds the KPI service measures
 * against — they are targets, not claims about current performance.
 */
export const PILOT_TARGETS = {
  /** ≥60% of pilot businesses publish ≥4 GrowthOS-assisted pieces within 30 days. */
  content4Plus30DayRate: 0.6,
  contentPiecesThreshold: 4,
  contentWindowDays: 30,
  /** Median opportunity approval rate ≥30%. */
  medianOpportunityApprovalRate: 0.3,
  /** ≥70% of approved content reaches published/exported. */
  approvedToPublishedRate: 0.7,
  /** ≥50% of active businesses record an attributable lead within 30 days. */
  attributableLeadBusinessRate: 0.5,
  leadWindowDays: 30,
  /** ≥25% record an attributable paid booking within 45 days. */
  paidBookingBusinessRate: 0.25,
  paidBookingWindowDays: 45,
} as const;

export interface KpiResult {
  key: string;
  label: string;
  /** Null when there is not enough data to compute honestly. */
  value: number | null;
  unit: "ratio" | "count" | "inr" | "seconds" | "days";
  /** Denominator/sample the value was computed from. */
  sampleSize: number;
  target?: number;
  meetsTarget?: boolean | null;
  /** Explains what was measured, including when the sample is too small to read. */
  note: string;
}

export function kpiMeetsTarget(
  value: number | null,
  target: number | undefined,
  sampleSize: number,
): boolean | null {
  if (value === null || target === undefined || sampleSize === 0) return null;
  return value >= target;
}

/**
 * Human-quotable booking reference (BRD §12). Deliberately not a database id:
 * short, unambiguous, and safe to read aloud over a phone.
 * Format: GOS-XXXX using an alphabet without look-alike characters.
 */
const REF_ALPHABET = "ACDEFGHJKMNPQRTUVWXY34679";

export function generateBookingReference(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < 4; i++) out += REF_ALPHABET[(bytes[i] ?? 0) % REF_ALPHABET.length];
  return `GOS-${out}`;
}

/** Accepts "GOS-7K2M", "gos 7k2m", "7K2M" and normalises to the canonical form. */
export function normalizeBookingReference(raw: string): string | null {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = cleaned.startsWith("GOS") ? cleaned.slice(3) : cleaned;
  if (body.length !== 4) return null;
  if (![...body].every((c) => REF_ALPHABET.includes(c))) return null;
  return `GOS-${body}`;
}

/** Onboarding checklist definition (BRD §20). */
export interface OnboardingStep {
  key: string;
  label: string;
  required: boolean;
  hint: string;
  /** True when a GrowthOS operator commonly has to do this for the salon. */
  operatorAssisted: boolean;
}

export const PILOT_ONBOARDING_STEPS: OnboardingStep[] = [
  {
    key: "business",
    label: "Business details complete",
    required: true,
    hint: "Name, industry and description on the Brand Brain.",
    operatorAssisted: false,
  },
  {
    key: "city",
    label: "City confirmed",
    required: true,
    hint: "Drives local trend relevance and the cohort it belongs to.",
    operatorAssisted: false,
  },
  {
    key: "services",
    label: "Services and prices loaded",
    required: true,
    hint: "At least 3 services so content can name a real offer and price.",
    operatorAssisted: true,
  },
  {
    key: "whatsapp",
    label: "Booking WhatsApp confirmed",
    required: true,
    hint: "Every tracked CTA lands here — attribution depends on it.",
    operatorAssisted: false,
  },
  {
    key: "tone",
    label: "Brand tone set",
    required: true,
    hint: "Voice and tone words so copy does not read generic.",
    operatorAssisted: true,
  },
  {
    key: "logo",
    label: "Logo uploaded",
    required: false,
    hint: "Used on the CTA end card.",
    operatorAssisted: true,
  },
  {
    key: "assets",
    label: "3+ usable assets",
    required: true,
    hint: "Real salon media keeps Reels off premium generation.",
    operatorAssisted: true,
  },
  {
    key: "beforeAfterRights",
    label: "Before/after rights confirmed",
    required: false,
    hint: "Required only if customer-identifiable media will be reused.",
    operatorAssisted: false,
  },
  {
    key: "language",
    label: "Content language chosen",
    required: true,
    hint: "English, Hindi or Hinglish for the first batch.",
    operatorAssisted: false,
  },
  {
    key: "trends",
    label: "First trend batch ready",
    required: true,
    hint: "Curated or live trends scored for this brand.",
    operatorAssisted: true,
  },
  {
    key: "opportunity",
    label: "First opportunity approved",
    required: true,
    hint: "Proves the owner understands the Blitz flow.",
    operatorAssisted: false,
  },
  {
    key: "trackingTested",
    label: "Tracking link tested",
    required: true,
    hint: "Click it once and confirm WhatsApp opens with the reference.",
    operatorAssisted: true,
  },
  {
    key: "bookingExplained",
    label: "Booking flow explained to staff",
    required: true,
    hint: "Staff must know to quote the reference when a customer books.",
    operatorAssisted: true,
  },
  {
    key: "paymentExplained",
    label: "Payment recording explained",
    required: true,
    hint: "Mark paid is how rupee revenue enters GrowthOS.",
    operatorAssisted: true,
  },
];
