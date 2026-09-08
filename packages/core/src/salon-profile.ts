import { prisma, type Prisma } from "@growthos/db";
import {
  salonProfileSchema,
  averagePrice,
  normalizeWhatsappNumber,
  waMeLink,
  type SalonProfile,
  type SalonService,
  ValidationError,
} from "@growthos/shared";
import { authorizeBrand } from "./tenancy";
import { setOfferings } from "./offerings";

/**
 * Salon vertical profile (BR-003). Stored on the Brand Brain so the horizontal model is
 * unchanged; salon-specific structure lives in dedicated columns rather than free text.
 */
export async function getSalonProfile(userId: string, brandId: string): Promise<SalonProfile> {
  const ctx = await authorizeBrand(userId, brandId, "brand:read");
  return readSalonProfile(ctx.brand.brain);
}

export function readSalonProfile(
  brain: {
    services?: unknown;
    offers?: unknown;
    bookingWhatsapp?: string;
    assetInventory?: unknown;
    claims?: unknown;
  } | null,
): SalonProfile {
  return salonProfileSchema.parse({
    services: brain?.services ?? [],
    offers: brain?.offers ?? [],
    bookingWhatsapp: brain?.bookingWhatsapp ?? "",
    assetInventory: brain?.assetInventory ?? {},
    claims: brain?.claims ?? [],
  });
}

/**
 * The one field on this screen that is not catalogue work.
 *
 * The booking number is where every tracked customer is sent. Changing it redirects the
 * business's enquiries to a different phone, which is not something the default invite role
 * should be able to do — everything else here is the menu, and keeping the menu current is
 * exactly an editor's job.
 */
const BOOKING_DESTINATION_FIELD = "bookingWhatsapp";

export async function updateSalonProfile(
  userId: string,
  brandId: string,
  patch: Partial<SalonProfile>,
) {
  await authorizeBrand(userId, brandId, "brand:read");
  const current = readSalonProfile(
    (await prisma.brandBrain.findUniqueOrThrow({ where: { brandId } })) as never,
  );
  // The screen sends the whole profile on every save, so "the field is in the payload" would
  // reject every editor. What matters is whether the number actually moves.
  const next = patch[BOOKING_DESTINATION_FIELD];
  const changesDestination = next !== undefined && next !== current.bookingWhatsapp;
  await authorizeBrand(userId, brandId, changesDestination ? "brand:update" : "offering:manage");
  const merged = salonProfileSchema.parse({ ...current, ...patch });
  if (merged.bookingWhatsapp && !normalizeWhatsappNumber(merged.bookingWhatsapp)) {
    throw new ValidationError("Enter a valid WhatsApp number, for example 98765 43210");
  }
  const updated = await prisma.brandBrain.update({
    where: { brandId },
    data: {
      services: merged.services as unknown as Prisma.InputJsonValue,
      offers: merged.offers as unknown as Prisma.InputJsonValue,
      bookingWhatsapp: merged.bookingWhatsapp,
      assetInventory: merged.assetInventory as unknown as Prisma.InputJsonValue,
      claims: merged.claims as unknown as Prisma.InputJsonValue,
      // Keep the horizontal fields in sync so generation prompts see the salon menu.
      whatsappLink: merged.bookingWhatsapp ? (waMeLink(merged.bookingWhatsapp) ?? "") : "",
      priceRange: priceRangeLabel(merged.services),
      // The salon editor is this vertical's offering editor, so write the generic
      // vertical-extension fields the core reads.
      verticalFields: {
        ...((
          await prisma.brandBrain.findUniqueOrThrow({
            where: { brandId },
            select: { verticalFields: true },
          })
        ).verticalFields as object),
        ...(merged.bookingWhatsapp ? { bookingWhatsapp: merged.bookingWhatsapp } : {}),
      } as Prisma.InputJsonValue,
    },
  });

  // Write through to the generic Offering table so every core service — opportunities,
  // creative routing, conversions, analytics — sees the menu without knowing about salons.
  if (patch.services) {
    await setOfferings(
      userId,
      brandId,
      merged.services.map((sv) => ({
        name: sv.name,
        category: sv.category,
        priceMin: sv.priceMin ?? null,
        priceMax: sv.priceMax ?? null,
        durationMin: sv.durationMin ?? null,
        popular: sv.popular,
      })),
    );
  }
  return { profile: merged, completeness: updated.completeness };
}

export function priceRangeLabel(services: SalonService[]): string {
  if (!services.length) return "";
  const min = Math.min(...services.map((s) => s.priceMin));
  const max = Math.max(...services.map((s) => s.priceMax ?? s.priceMin));
  const fmt = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  return `${fmt(min)} – ${fmt(max)}`;
}

/** Average ticket value, used to sanity-check manually entered booking revenue. */
export function averageTicketValue(services: SalonService[]): number {
  if (!services.length) return 0;
  const popular = services.filter((s) => s.popular);
  const pool = popular.length ? popular : services;
  return Math.round(pool.reduce((a, s) => a + averagePrice(s), 0) / pool.length);
}

/** Salon onboarding readiness for the pilot (drives the checklist in the UI). */
export interface SalonReadiness {
  ready: boolean;
  score: number;
  items: { key: string; label: string; done: boolean; required: boolean; hint: string }[];
}

export async function getSalonReadiness(userId: string, brandId: string): Promise<SalonReadiness> {
  const ctx = await authorizeBrand(userId, brandId, "brand:read");
  const profile = readSalonProfile(ctx.brand.brain);
  const [assetCount, accounts, publishedCount] = await Promise.all([
    prisma.mediaAsset.count({ where: { brandId, source: { in: ["UPLOAD", "SEED"] } } }),
    prisma.socialAccount.count({ where: { brandId, status: "CONNECTED" } }),
    prisma.contentItem.count({ where: { brandId, status: "PUBLISHED" } }),
  ]);
  const items = [
    {
      key: "services",
      label: "Service menu with prices",
      done: profile.services.length >= 3,
      required: true,
      hint: "Add at least 3 services so content can name a real offer and price.",
    },
    {
      key: "whatsapp",
      label: "Booking WhatsApp number",
      done: Boolean(normalizeWhatsappNumber(profile.bookingWhatsapp)),
      required: true,
      hint: "Every tracked CTA sends customers here — attribution needs it.",
    },
    {
      key: "assets",
      label: "Photos or before/after proof",
      done: assetCount >= 3 || profile.assetInventory.beforeAfter > 0,
      required: true,
      hint: "Real salon assets keep Reels off premium generation credits.",
    },
    {
      key: "voice",
      label: "Brand voice and city set",
      done: Boolean(ctx.brand.city && ctx.brand.brain?.brandVoice),
      required: true,
      hint: "Drives local trend relevance and tone.",
    },
    {
      key: "account",
      label: "Instagram or YouTube connected",
      done: accounts > 0,
      required: false,
      hint: "Optional: you can publish manually and still track attribution via the link.",
    },
    {
      key: "published",
      label: "First Reel published",
      done: publishedCount > 0,
      required: false,
      hint: "Attribution starts the moment the first tracked post is live.",
    },
  ];
  const required = items.filter((i) => i.required);
  const doneRequired = required.filter((i) => i.done).length;
  return {
    ready: doneRequired === required.length,
    score: Math.round((items.filter((i) => i.done).length / items.length) * 100),
    items,
  };
}
