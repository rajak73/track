import { prisma, type Prisma } from "@growthos/db";
import {
  normalizeWhatsappNumber,
  verticalRegistry,
  waMeLink,
  type AssetType,
  type AttributionDestination,
  type CtaType,
  type VerticalDefinition,
} from "@growthos/shared";
import { listOfferings, priceBand, type OfferingView } from "./offerings";

/**
 * Generic business profile (BRD §3).
 *
 * The vertical-agnostic view of a brand that every core service reads: what it sells, where
 * its tracked CTAs point, which assets it has. Salon-specific storage still exists behind
 * `salon-profile.ts`, but no core service reads it any more.
 */
export interface BusinessProfile {
  brandId: string;
  vertical: VerticalDefinition;
  offerings: OfferingView[];
  priceBand: string;
  /** Assets the brand actually has, by semantic type. */
  assetCounts: Record<string, number>;
  availableAssetTypes: AssetType[];
  /** Where a tracked CTA should send viewers, best first. */
  destinations: { kind: AttributionDestination; value: string; label: string }[];
  primaryCta: CtaType;
  /** Vertical-extension fields kept on the Brand Brain (e.g. cuisine, storeUrl). */
  fields: Record<string, string>;
  /** True when at least one tracked destination exists — attribution is impossible without one. */
  canAttribute: boolean;
}

type BrainLike = Prisma.BrandBrainGetPayload<object> | null;

function readFields(brain: BrainLike): Record<string, string> {
  const raw = (brain?.verticalFields ?? {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw))
    if (typeof v === "string" && v.trim()) out[k] = v.trim();
  return out;
}

/**
 * Resolves the tracked destinations for a brand, in the order the vertical prefers.
 * A salon lands on WhatsApp; a D2C brand lands on its store; a SaaS product on its signup page.
 */
export function resolveDestinations(
  vertical: VerticalDefinition,
  fields: Record<string, string>,
  brain: BrainLike,
): BusinessProfile["destinations"] {
  const out: BusinessProfile["destinations"] = [];
  const whatsapp = normalizeWhatsappNumber(fields.bookingWhatsapp ?? brain?.whatsappLink ?? "");
  const website = fields.storeUrl || fields.orderUrl || brain?.website || "";
  const reservation = fields.reservationUrl ?? "";

  for (const kind of vertical.attributionDestinations) {
    if (kind === "WHATSAPP" && whatsapp) out.push({ kind, value: whatsapp, label: "WhatsApp" });
    if (kind === "STORE" && website) out.push({ kind, value: website, label: "Store" });
    if (kind === "WEBSITE" && website) out.push({ kind, value: website, label: "Website" });
    if (kind === "RESERVATION" && reservation)
      out.push({ kind, value: reservation, label: "Reservations" });
    if (kind === "CALL" && whatsapp) out.push({ kind, value: whatsapp, label: "Phone" });
    if (kind === "LEAD_FORM" && website) out.push({ kind, value: website, label: "Lead form" });
  }
  // De-duplicate by value, keeping the vertical's preferred order.
  const seen = new Set<string>();
  return out.filter((d) => (seen.has(d.value) ? false : (seen.add(d.value), true)));
}

export async function getBusinessProfile(brandId: string): Promise<BusinessProfile> {
  const brand = await prisma.brand.findUniqueOrThrow({
    where: { id: brandId },
    include: { brain: true },
  });
  const vertical = verticalRegistry.get(brand.vertical);
  const [offerings, assets] = await Promise.all([
    listOfferings(brandId),
    prisma.mediaAsset.groupBy({
      by: ["assetType"],
      where: { brandId, source: { in: ["UPLOAD", "SEED"] } },
      _count: true,
    }),
  ]);
  const assetCounts: Record<string, number> = {};
  for (const a of assets) if (a.assetType) assetCounts[a.assetType] = a._count;
  const fields = readFields(brand.brain);
  const destinations = resolveDestinations(vertical, fields, brand.brain);

  return {
    brandId,
    vertical,
    offerings,
    priceBand: priceBand(offerings),
    assetCounts,
    availableAssetTypes: Object.keys(assetCounts).filter(
      (k) => (assetCounts[k] ?? 0) > 0,
    ) as AssetType[],
    destinations,
    primaryCta: (vertical.ctas[0] as CtaType) ?? "LEARN_MORE",
    fields,
    canAttribute: destinations.length > 0,
  };
}

/** Builds the tracked destination URL for a CTA, whatever the vertical. */
export function destinationUrl(profile: BusinessProfile, prefilled?: string): string | null {
  const primary = profile.destinations[0];
  if (!primary) return null;
  if (primary.kind === "WHATSAPP" || primary.kind === "CALL")
    return waMeLink(primary.value, prefilled);
  return /^https?:\/\//.test(primary.value) ? primary.value : `https://${primary.value}`;
}

/** Readiness signal shared by onboarding and the pilot cockpit, for every vertical. */
export interface ProfileReadiness {
  hasOfferings: boolean;
  hasDestination: boolean;
  hasKeyAssets: boolean;
  missing: string[];
  ready: boolean;
}

export function profileReadiness(profile: BusinessProfile): ProfileReadiness {
  const v = profile.vertical;
  const hasOfferings = profile.offerings.length >= 3;
  const hasDestination = profile.canAttribute;
  const hasKeyAssets = v.keyAssetTypes.some((t) => (profile.assetCounts[t] ?? 0) > 0);
  const missing: string[] = [];
  if (!hasOfferings)
    missing.push(`At least 3 ${v.offeringLabel.plural.toLowerCase()} with real prices`);
  if (!hasDestination)
    missing.push(
      `A tracked destination (${v.attributionDestinations.slice(0, 2).join(" or ").toLowerCase()})`,
    );
  if (!hasKeyAssets)
    missing.push(
      `Usable ${v.keyAssetTypes.map((t) => t.toLowerCase().replace(/_/g, " ")).join(" or ")} assets`,
    );
  return { hasOfferings, hasDestination, hasKeyAssets, missing, ready: missing.length === 0 };
}
