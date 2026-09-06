import { z } from "zod";

/**
 * Salon vertical pack (BRD §5.1 beachhead, BR-003). The horizontal Brand Brain stays
 * intact; this adds the salon-specific structure the pilot needs: service menu with
 * real prices, booking WhatsApp, offers, asset inventory and verifiable claims.
 */

export const SALON_SERVICE_CATEGORIES = [
  "HAIR",
  "HAIR_COLOR",
  "HAIR_TREATMENT",
  "SKIN",
  "MAKEUP",
  "BRIDAL",
  "NAILS",
  "GROOMING",
  "SPA",
  "OTHER",
] as const;
export type SalonServiceCategory = (typeof SALON_SERVICE_CATEGORIES)[number];

export const SALON_SERVICE_CATEGORY_LABELS: Record<SalonServiceCategory, string> = {
  HAIR: "Hair cut & styling",
  HAIR_COLOR: "Hair colour",
  HAIR_TREATMENT: "Hair treatments",
  SKIN: "Skin & facials",
  MAKEUP: "Makeup",
  BRIDAL: "Bridal packages",
  NAILS: "Nails",
  GROOMING: "Men's grooming",
  SPA: "Spa & massage",
  OTHER: "Other",
};

export const salonServiceSchema = z.object({
  name: z.string().min(1).max(80),
  category: z.enum(SALON_SERVICE_CATEGORIES).default("OTHER"),
  priceMin: z.number().min(0).max(1_000_000),
  priceMax: z.number().min(0).max(1_000_000).optional(),
  durationMin: z.number().int().min(5).max(600).optional(),
  /** Marked popular services get preference when the engine picks what to feature. */
  popular: z.boolean().default(false),
});
export type SalonService = z.infer<typeof salonServiceSchema>;

export const salonOfferSchema = z.object({
  title: z.string().min(1).max(120),
  details: z.string().max(400).default(""),
  validTill: z.string().max(40).default(""),
});
export type SalonOffer = z.infer<typeof salonOfferSchema>;

/**
 * What visual proof the salon actually has. The Creative Router reads this to decide
 * whether a Reel can be composed from real assets instead of generated footage.
 */
export const assetInventorySchema = z.object({
  beforeAfter: z.number().int().min(0).default(0),
  interior: z.number().int().min(0).default(0),
  team: z.number().int().min(0).default(0),
  testimonials: z.number().int().min(0).default(0),
  serviceFootage: z.number().int().min(0).default(0),
});
export type AssetInventory = z.infer<typeof assetInventorySchema>;

/** RULE-07: claims used in creatives must be verifiable or explicitly marked user-supplied. */
export const brandClaimSchema = z.object({
  text: z.string().min(1).max(400),
  author: z.string().max(80).default(""),
  /** Set only when the business attaches evidence; drives the "verified" label. */
  verified: z.boolean().default(false),
  evidenceUrl: z.string().max(500).default(""),
});
export type BrandClaim = z.infer<typeof brandClaimSchema>;

export const salonProfileSchema = z.object({
  services: z.array(salonServiceSchema).default([]),
  offers: z.array(salonOfferSchema).default([]),
  bookingWhatsapp: z.string().max(30).default(""),
  assetInventory: assetInventorySchema.default({
    beforeAfter: 0,
    interior: 0,
    team: 0,
    testimonials: 0,
    serviceFootage: 0,
  }),
  claims: z.array(brandClaimSchema).default([]),
});
export type SalonProfile = z.infer<typeof salonProfileSchema>;

/** Normalises a WhatsApp number to the digits wa.me expects, or returns null. */
export function normalizeWhatsappNumber(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  if (withCountry.length < 11 || withCountry.length > 15) return null;
  return withCountry;
}

export function waMeLink(raw: string, prefilled?: string): string | null {
  const n = normalizeWhatsappNumber(raw);
  if (!n) return null;
  return prefilled
    ? `https://wa.me/${n}?text=${encodeURIComponent(prefilled)}`
    : `https://wa.me/${n}`;
}

/** Content objectives that make commercial sense for a salon (BRD §7.1 step 2). */
export const SALON_OBJECTIVES = [
  { key: "BOOKINGS", label: "Fill appointment slots", cta: "Book on WhatsApp" },
  { key: "CONSULTATION", label: "Drive consultations", cta: "DM for a free consult" },
  { key: "OFFER", label: "Push a current offer", cta: "Claim this offer" },
  { key: "AWARENESS", label: "Local awareness", cta: "Save this for later" },
] as const;
export type SalonObjective = (typeof SALON_OBJECTIVES)[number]["key"];

/**
 * Seed service menu used to make onboarding fast. Prices are typical Indian
 * metro-salon ranges and are always editable — they are USER_SUPPLIED once saved.
 */
export const SALON_SERVICE_TEMPLATES: SalonService[] = [
  {
    name: "Haircut & styling (women)",
    category: "HAIR",
    priceMin: 600,
    priceMax: 1500,
    durationMin: 60,
    popular: true,
  },
  {
    name: "Haircut (men)",
    category: "GROOMING",
    priceMin: 250,
    priceMax: 600,
    durationMin: 30,
    popular: true,
  },
  {
    name: "Global hair colour",
    category: "HAIR_COLOR",
    priceMin: 2500,
    priceMax: 6000,
    durationMin: 120,
    popular: true,
  },
  {
    name: "Keratin smoothening",
    category: "HAIR_TREATMENT",
    priceMin: 3500,
    priceMax: 8000,
    durationMin: 180,
    popular: true,
  },
  {
    name: "Hydra facial",
    category: "SKIN",
    priceMin: 1500,
    priceMax: 3500,
    durationMin: 60,
    popular: false,
  },
  {
    name: "Bridal makeup package",
    category: "BRIDAL",
    priceMin: 12000,
    priceMax: 35000,
    durationMin: 240,
    popular: true,
  },
  {
    name: "Party makeup",
    category: "MAKEUP",
    priceMin: 2500,
    priceMax: 6000,
    durationMin: 90,
    popular: false,
  },
  {
    name: "Gel manicure",
    category: "NAILS",
    priceMin: 800,
    priceMax: 1800,
    durationMin: 60,
    popular: false,
  },
  {
    name: "Head massage & spa",
    category: "SPA",
    priceMin: 700,
    priceMax: 2000,
    durationMin: 45,
    popular: false,
  },
];

export function priceLabel(s: SalonService): string {
  const fmt = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  return s.priceMax && s.priceMax > s.priceMin
    ? `${fmt(s.priceMin)} – ${fmt(s.priceMax)}`
    : fmt(s.priceMin);
}

export function averagePrice(s: SalonService): number {
  return s.priceMax && s.priceMax > s.priceMin
    ? Math.round((s.priceMin + s.priceMax) / 2)
    : s.priceMin;
}
