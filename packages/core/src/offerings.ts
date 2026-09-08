import { prisma, type Prisma } from "@growthos/db";
import { NotFoundError, verticalRegistry, ValidationError } from "@growthos/shared";
import { authorizeBrand } from "./tenancy";

/**
 * Offerings — the generic model of what a brand sells (BRD §7).
 *
 * A salon Service, a restaurant Menu item, a D2C Product and a SaaS Plan are all Offerings.
 * Vertical vocabulary (what to call it, which categories exist) comes from the registry;
 * this service is identical for every vertical.
 */

export interface OfferingInput {
  name: string;
  description?: string;
  category?: string;
  priceMin?: number | null;
  priceMax?: number | null;
  currency?: string;
  durationMin?: number | null;
  popular?: boolean;
  priority?: number;
  metadata?: Record<string, unknown>;
}

export interface OfferingView {
  id: string;
  name: string;
  description: string;
  category: string;
  priceMin: number | null;
  priceMax: number | null;
  currency: string;
  durationMin: number | null;
  popular: boolean;
  priority: number;
  active: boolean;
  metadata: Record<string, unknown>;
}

function toView(o: Prisma.OfferingGetPayload<object>): OfferingView {
  return {
    id: o.id,
    name: o.name,
    description: o.description,
    category: o.category,
    priceMin: o.priceMin === null ? null : Number(o.priceMin),
    priceMax: o.priceMax === null ? null : Number(o.priceMax),
    currency: o.currency,
    durationMin: o.durationMin,
    popular: o.popular,
    priority: o.priority,
    active: o.active,
    metadata: (o.metadata ?? {}) as Record<string, unknown>,
  };
}

export async function listOfferings(
  brandId: string,
  includeInactive = false,
): Promise<OfferingView[]> {
  const rows = await prisma.offering.findMany({
    where: { brandId, ...(includeInactive ? {} : { active: true }) },
    orderBy: [{ priority: "desc" }, { name: "asc" }],
  });
  return rows.map(toView);
}

export async function listOfferingsForUser(
  userId: string,
  brandId: string,
  includeInactive = false,
) {
  await authorizeBrand(userId, brandId, "brand:read");
  return listOfferings(brandId, includeInactive);
}

/** Replaces a brand's offerings in one operation, preserving ids for unchanged names. */
export async function setOfferings(
  userId: string,
  brandId: string,
  inputs: OfferingInput[],
): Promise<OfferingView[]> {
  const ctx = await authorizeBrand(userId, brandId, "offering:manage");
  const vertical = verticalRegistry.get(ctx.brand.vertical);
  const seen = new Set<string>();
  for (const i of inputs) {
    const name = i.name.trim();
    if (!name)
      throw new ValidationError(
        `Every ${vertical.offeringLabel.singular.toLowerCase()} needs a name`,
      );
    if (seen.has(name.toLowerCase()))
      throw new ValidationError(
        `Duplicate ${vertical.offeringLabel.singular.toLowerCase()}: ${name}`,
      );
    seen.add(name.toLowerCase());
    if (i.priceMin != null && i.priceMax != null && i.priceMax < i.priceMin) {
      throw new ValidationError(`${name}: maximum price cannot be below the minimum`);
    }
  }

  const existing = await prisma.offering.findMany({ where: { brandId } });
  const keep = new Set<string>();
  const out: OfferingView[] = [];
  for (const i of inputs) {
    const name = i.name.trim();
    const prior = existing.find((e) => e.name.toLowerCase() === name.toLowerCase());
    const data = {
      name,
      description: i.description ?? prior?.description ?? "",
      category: i.category ?? prior?.category ?? "OTHER",
      priceMin: i.priceMin ?? null,
      priceMax: i.priceMax ?? null,
      currency: i.currency ?? "INR",
      durationMin: i.durationMin ?? null,
      popular: i.popular ?? false,
      priority: i.priority ?? (i.popular ? 10 : 0),
      active: true,
      metadata: (i.metadata ?? {}) as Prisma.InputJsonValue,
    };
    const saved = prior
      ? await prisma.offering.update({ where: { id: prior.id }, data })
      : await prisma.offering.create({ data: { brandId, ...data } });
    keep.add(saved.id);
    out.push(toView(saved));
  }
  // Offerings the brand removed are deactivated rather than deleted, so historical
  // conversions and performance records keep resolving.
  await prisma.offering.updateMany({
    where: { brandId, id: { notIn: [...keep] } },
    data: { active: false },
  });
  return out;
}

export async function getOffering(brandId: string, offeringId: string) {
  const o = await prisma.offering.findFirst({ where: { id: offeringId, brandId } });
  if (!o) throw new NotFoundError("Offering not found");
  return toView(o);
}

/** Best-effort match of a free-text name to one of the brand's offerings. */
export async function findOfferingByName(
  brandId: string,
  name: string,
): Promise<OfferingView | null> {
  if (!name?.trim()) return null;
  const exact = await prisma.offering.findFirst({
    where: { brandId, name: { equals: name.trim(), mode: "insensitive" } },
  });
  if (exact) return toView(exact);
  const partial = await prisma.offering.findFirst({
    where: { brandId, name: { contains: name.trim(), mode: "insensitive" } },
  });
  return partial ? toView(partial) : null;
}

/** Price band across the brand's offerings, used in Brand Brain context and content copy. */
export function priceBand(offerings: OfferingView[], currency = "₹"): string {
  const prices = offerings
    .flatMap((o) => [o.priceMin, o.priceMax])
    .filter((p): p is number => typeof p === "number" && p > 0);
  if (!prices.length) return "";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max
    ? `${currency}${min.toLocaleString("en-IN")}`
    : `${currency}${min.toLocaleString("en-IN")} – ${currency}${max.toLocaleString("en-IN")}`;
}

/** Average value of an offering, used for revenue expectations. */
export function averageValue(o: OfferingView): number {
  if (o.priceMin != null && o.priceMax != null) return (o.priceMin + o.priceMax) / 2;
  return o.priceMin ?? o.priceMax ?? 0;
}

export function averageTicket(offerings: OfferingView[]): number {
  const vals = offerings.map(averageValue).filter((v) => v > 0);
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
}
