import type { ProductMode } from "./creator";

export type PlanKey =
  | "FREE"
  | "STARTER"
  | "BUSINESS"
  | "GROWTH"
  | "AGENCY"
  | "CREATOR_FREE"
  | "CREATOR"
  | "CREATOR_PRO";

export interface PlanDefinition {
  key: PlanKey;
  name: string;
  priceInrMonthly: number;
  creditsPerMonth: number;
  /**
   * Hard monthly ceiling on premium generative footage (BRD RULE-03: no plan offers
   * economically unlimited premium video). Measured in seconds of rendered premium media,
   * which is the unit the 30s Reel architecture actually consumes (BRD §9.3).
   */
  premiumSecondsPerMonth: number;
  maxBrands: number;
  maxSocialAccounts: number;
  maxMembers: number;
  features: string[];
  audience: string;

  /** Which product mode this plan is sold for. Business plans are never offered to creators. */
  mode: ProductMode;

  /**
   * Monthly ceiling on *finished pieces of content* — the second metered resource, separate
   * from premium seconds on purpose. A finished Reel built from the creator's own footage and
   * a finished Reel containing five seconds of generated video cost wildly different amounts,
   * so one quota can never govern both: a plan may allow twenty finished pieces and still only
   * fifteen premium seconds.
   *
   * `null` means the plan does not meter finished content at all. Every Business plan is null
   * because Business billing is metered by credits and premium seconds and must stay exactly
   * as it was; this meter exists for Creator Mode.
   */
  finishedContentPerMonth: number | null;
  /** Monthly ceiling on generated ideas. `null` = not metered. */
  ideasPerMonth: number | null;
  /** How far back performance history is readable. `null` = unlimited. */
  historyDays: number | null;
  /** How many output languages the plan may use. `null` = unlimited. */
  maxLanguages: number | null;
}

/**
 * Pricing hypothesis from BRD §11.1. Premium seconds are sized from the §9.4 content mix:
 * a full 30-reel month uses ~48 seconds of premium footage.
 */
export const PLANS: Record<PlanKey, PlanDefinition> = {
  FREE: {
    key: "FREE",
    mode: "BUSINESS",
    finishedContentPerMonth: null,
    ideasPerMonth: null,
    historyDays: null,
    maxLanguages: null,
    name: "Free",
    priceInrMonthly: 0,
    creditsPerMonth: 30,
    premiumSecondsPerMonth: 0,
    maxBrands: 1,
    maxSocialAccounts: 2,
    maxMembers: 1,
    audience: "Prospect / very small business",
    features: ["Trend radar", "3 content ideas / week", "No premium AI footage", "Export only"],
  },
  STARTER: {
    key: "STARTER",
    mode: "BUSINESS",
    finishedContentPerMonth: null,
    ideasPerMonth: null,
    historyDays: null,
    maxLanguages: null,
    name: "Starter",
    priceInrMonthly: 999,
    creditsPerMonth: 200,
    premiumSecondsPerMonth: 12,
    maxBrands: 1,
    maxSocialAccounts: 3,
    maxMembers: 2,
    audience: "Very small business",
    features: [
      "1 brand",
      "Planning + low-cost formats",
      "12s premium footage / month",
      "Publishing + export",
    ],
  },
  BUSINESS: {
    key: "BUSINESS",
    mode: "BUSINESS",
    finishedContentPerMonth: null,
    ideasPerMonth: null,
    historyDays: null,
    maxLanguages: null,
    name: "Business",
    priceInrMonthly: 2499,
    creditsPerMonth: 700,
    premiumSecondsPerMonth: 48,
    maxBrands: 3,
    maxSocialAccounts: 6,
    maxMembers: 5,
    audience: "Serious local business (salon, cafe, studio)",
    features: [
      "3 brands",
      "~30 Reels / month",
      "48s premium footage",
      "WhatsApp lead tracking",
      "Revenue attribution",
    ],
  },
  GROWTH: {
    key: "GROWTH",
    mode: "BUSINESS",
    finishedContentPerMonth: null,
    ideasPerMonth: null,
    historyDays: null,
    maxLanguages: null,
    name: "Growth",
    priceInrMonthly: 5999,
    creditsPerMonth: 2000,
    premiumSecondsPerMonth: 150,
    maxBrands: 10,
    maxSocialAccounts: 20,
    maxMembers: 15,
    audience: "Growing local / D2C brand",
    features: [
      "10 brands",
      "150s premium footage",
      "Competitor intelligence",
      "Learning loop on brand history",
    ],
  },
  AGENCY: {
    key: "AGENCY",
    mode: "BUSINESS",
    finishedContentPerMonth: null,
    ideasPerMonth: null,
    historyDays: null,
    maxLanguages: null,
    name: "Agency",
    priceInrMonthly: 14999,
    creditsPerMonth: 6000,
    premiumSecondsPerMonth: 450,
    maxBrands: 50,
    maxSocialAccounts: 100,
    maxMembers: 50,
    audience: "Agency / multi-brand operator",
    features: [
      "50 client brands",
      "Pooled 450s premium footage",
      "Client approval workflows",
      "White-label reporting",
    ],
  },

  // -------------------------------------------------------------------
  // CREATOR PLANS
  //
  // Two meters, never one. `finishedContentPerMonth` counts finished pieces;
  // `premiumSecondsPerMonth` counts generated video seconds inside them. The gap between the
  // two numbers is the whole economic point: a creator on CREATOR gets twenty finished Reels a
  // month but only fifteen seconds of premium AI across all of them, because one premium second
  // costs roughly eleven times what a whole reel from their own footage does.
  //
  // Prices here are a hypothesis, not public truth. Nothing outside this table reads a rupee
  // figure — surfaces read entitlements — so the founder can change any of these without
  // touching a component. See PRICING_IS_PROVISIONAL.
  // -------------------------------------------------------------------
  CREATOR_FREE: {
    key: "CREATOR_FREE",
    mode: "CREATOR",
    name: "Creator Free",
    priceInrMonthly: 0,
    creditsPerMonth: 40,
    // Zero, not "a little". A free tier that hands out generated video is a free tier that
    // gets farmed, and premium seconds are the one resource with real per-unit cost.
    premiumSecondsPerMonth: 0,
    finishedContentPerMonth: 4,
    ideasPerMonth: 12,
    historyDays: 30,
    maxLanguages: 1,
    maxBrands: 1,
    maxSocialAccounts: 2,
    maxMembers: 1,
    audience: "Creator trying GrowthOS",
    features: [
      "12 ideas / month",
      "4 finished Reels / month",
      "Your own footage and templates",
      "No premium AI footage",
      "30 days of history",
    ],
  },
  CREATOR: {
    key: "CREATOR",
    mode: "CREATOR",
    name: "Creator",
    priceInrMonthly: 599,
    creditsPerMonth: 250,
    premiumSecondsPerMonth: 15,
    finishedContentPerMonth: 20,
    ideasPerMonth: 60,
    historyDays: 180,
    maxLanguages: 2,
    maxBrands: 1,
    maxSocialAccounts: 3,
    maxMembers: 1,
    audience: "Creator posting weekly",
    features: [
      "60 ideas / month",
      "20 finished Reels / month",
      "15s premium AI footage / month",
      "Two languages",
      "Learns from your results",
    ],
  },
  CREATOR_PRO: {
    key: "CREATOR_PRO",
    mode: "CREATOR",
    name: "Creator Pro",
    priceInrMonthly: 1499,
    creditsPerMonth: 700,
    premiumSecondsPerMonth: 45,
    finishedContentPerMonth: 50,
    ideasPerMonth: 150,
    historyDays: null,
    maxLanguages: null,
    maxBrands: 3,
    maxSocialAccounts: 6,
    maxMembers: 2,
    audience: "Creator posting most days",
    features: [
      "150 ideas / month",
      "50 finished Reels / month",
      "45s premium AI footage / month",
      "Every language",
      "Full history",
      "Up to 3 creator profiles",
    ],
  },
};

/**
 * Every rupee figure in PLANS is a working hypothesis awaiting founder sign-off, and surfaces
 * that quote a price must say so rather than presenting it as settled. Entitlements are real;
 * prices are not yet.
 */
export const PRICING_IS_PROVISIONAL = true;

export function plansForMode(mode: ProductMode): PlanDefinition[] {
  return (Object.keys(PLANS) as PlanKey[])
    .map((k) => PLANS[k])
    .filter((p) => p.mode === mode)
    .sort((a, b) => a.priceInrMonthly - b.priceInrMonthly);
}

export function defaultPlanFor(mode: ProductMode): PlanKey {
  return mode === "CREATOR" ? "CREATOR_FREE" : "FREE";
}

export function isCreatorPlan(plan: PlanKey): boolean {
  return PLANS[plan].mode === "CREATOR";
}

export const CREDIT_PACKS = [
  { key: "PACK_100", credits: 100, premiumSeconds: 6, priceInr: 499 },
  { key: "PACK_500", credits: 500, premiumSeconds: 30, priceInr: 1999 },
  { key: "PACK_2000", credits: 2000, premiumSeconds: 120, priceInr: 6999 },
] as const;
