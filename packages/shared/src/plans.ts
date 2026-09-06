export type PlanKey = "FREE" | "STARTER" | "BUSINESS" | "GROWTH" | "AGENCY";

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
}

/**
 * Pricing hypothesis from BRD §11.1. Premium seconds are sized from the §9.4 content mix:
 * a full 30-reel month uses ~48 seconds of premium footage.
 */
export const PLANS: Record<PlanKey, PlanDefinition> = {
  FREE: {
    key: "FREE",
    name: "Free",
    priceInrMonthly: 0,
    creditsPerMonth: 30,
    premiumSecondsPerMonth: 0,
    maxBrands: 1,
    maxSocialAccounts: 2,
    maxMembers: 1,
    audience: "Prospect / creator",
    features: ["Trend radar", "3 content ideas / week", "No premium AI footage", "Export only"],
  },
  STARTER: {
    key: "STARTER",
    name: "Starter",
    priceInrMonthly: 999,
    creditsPerMonth: 200,
    premiumSecondsPerMonth: 12,
    maxBrands: 1,
    maxSocialAccounts: 3,
    maxMembers: 2,
    audience: "Solo creator / very small business",
    features: [
      "1 brand",
      "Planning + low-cost formats",
      "12s premium footage / month",
      "Publishing + export",
    ],
  },
  BUSINESS: {
    key: "BUSINESS",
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
};

export const CREDIT_PACKS = [
  { key: "PACK_100", credits: 100, premiumSeconds: 6, priceInr: 499 },
  { key: "PACK_500", credits: 500, premiumSeconds: 30, priceInr: 1999 },
  { key: "PACK_2000", credits: 2000, premiumSeconds: 120, priceInr: 6999 },
] as const;
