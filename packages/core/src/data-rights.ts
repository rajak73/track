import { prisma } from "@growthos/db";
import { ForbiddenError, ValidationError } from "@growthos/shared";
import { authorizeBrand, authorizeOrg } from "./tenancy";
import { getStorage } from "./context";

/**
 * Data export and deletion tooling (production activation §46, §47).
 *
 * The retention *periods* are a legal decision that has not been made, and nothing here
 * invents one. What this provides is the capability those decisions will need: an authorized
 * admin can take their data out, and can remove or anonymize a person's data on request.
 *
 * Anonymization is the default for leads, because deleting a lead outright would silently
 * change historical revenue. Hard deletion stays available for when a lawful request requires
 * it, and says plainly what it will destroy.
 */

export interface OrganizationExport {
  exportedAt: string;
  organization: Record<string, unknown>;
  brands: Record<string, unknown>[];
  counts: Record<string, number>;
  /** Anything deliberately withheld, and why. */
  excluded: string[];
}

/**
 * Everything one organization's admin may take with them.
 *
 * Excludes provider tokens (a credential, not customer data), other tenants entirely, and
 * platform-internal cost figures that are ours rather than theirs.
 */
export async function exportOrganizationData(
  userId: string,
  organizationId: string,
): Promise<OrganizationExport> {
  const ctx = await authorizeOrg(userId, organizationId, "org:read");
  if (!["OWNER", "ADMIN"].includes(ctx.role))
    throw new ForbiddenError("Only an owner or admin can export organization data");

  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: organizationId },
    select: { id: true, name: true, slug: true, type: true, createdAt: true },
  });

  const brands = await prisma.brand.findMany({
    where: { organizationId },
    include: {
      brain: true,
      offerings: true,
      contentItems: {
        include: {
          versions: {
            select: {
              id: true,
              version: true,
              stage: true,
              caption: true,
              hook: true,
              createdAt: true,
            },
          },
          publications: {
            select: {
              id: true,
              platform: true,
              status: true,
              publishedAt: true,
              externalUrl: true,
              publishMode: true,
            },
          },
        },
      },
      leads: { include: { touches: true, conversions: true, revenueEvents: true } },
      trackingLinks: { select: { id: true, code: true, kind: true, label: true, createdAt: true } },
      performance: true,
    },
  });

  const counts = {
    brands: brands.length,
    offerings: brands.reduce((n, b) => n + b.offerings.length, 0),
    contentItems: brands.reduce((n, b) => n + b.contentItems.length, 0),
    leads: brands.reduce((n, b) => n + b.leads.length, 0),
    conversions: brands.reduce(
      (n, b) => n + b.leads.reduce((m, l) => m + l.conversions.length, 0),
      0,
    ),
    revenueEvents: brands.reduce(
      (n, b) => n + b.leads.reduce((m, l) => m + l.revenueEvents.length, 0),
      0,
    ),
    performanceRecords: brands.reduce((n, b) => n + b.performance.length, 0),
  };

  await prisma.auditLog.create({
    data: {
      organizationId,
      userId,
      action: "DATA_EXPORT",
      entity: "Organization",
      entityId: organizationId,
      metadata: counts,
    },
  });

  return {
    exportedAt: new Date().toISOString(),
    organization: org,
    brands: brands as unknown as Record<string, unknown>[],
    counts,
    excluded: [
      "Social account access and refresh tokens (credentials, not customer data)",
      "Other organizations' data",
      "GrowthOS internal provider cost and credit accounting",
    ],
  };
}

export interface LeadErasureResult {
  leadId: string;
  mode: "ANONYMIZED" | "DELETED";
  conversionsKept: number;
  revenueEventsKept: number;
}

/**
 * Removes a person from a lead while keeping the commercial record.
 *
 * This is what a data-principal erasure request usually needs: the salon's books still show
 * that a booking happened and what it was worth, but the person is no longer identifiable.
 */
export async function anonymizeLead(
  userId: string,
  brandId: string,
  leadId: string,
  reason: string,
): Promise<LeadErasureResult> {
  const ctx = await authorizeBrand(userId, brandId, "lead:manage");
  if (!reason?.trim()) throw new ValidationError("An erasure request needs a recorded reason");
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, brandId },
    include: { conversions: true, revenueEvents: true },
  });
  if (!lead) throw new ValidationError("Lead not found for this brand");

  await prisma.lead.update({
    where: { id: leadId },
    data: {
      name: "Removed on request",
      phone: null,
      email: null,
      notes: null,
      visitorId: null,
      metadata: { anonymizedAt: new Date().toISOString() },
    },
  });
  await prisma.auditLog.create({
    data: {
      organizationId: ctx.organizationId,
      userId,
      action: "LEAD_ANONYMIZED",
      entity: "Lead",
      entityId: leadId,
      metadata: { reason, conversions: lead.conversions.length },
    },
  });
  return {
    leadId,
    mode: "ANONYMIZED",
    conversionsKept: lead.conversions.length,
    revenueEventsKept: lead.revenueEvents.length,
  };
}

/**
 * Destroys the lead and everything attached to it.
 *
 * Historical revenue changes as a result, so this is not the default and the caller must
 * acknowledge it explicitly.
 */
export async function deleteLeadCompletely(
  userId: string,
  brandId: string,
  leadId: string,
  input: { reason: string; acknowledgeRevenueChange: boolean },
): Promise<LeadErasureResult> {
  const ctx = await authorizeBrand(userId, brandId, "lead:manage");
  if (!input.reason?.trim())
    throw new ValidationError("An erasure request needs a recorded reason");
  if (!input.acknowledgeRevenueChange)
    throw new ValidationError(
      "Deleting a lead also deletes its conversions and revenue, which changes historical totals. Use anonymizeLead, or acknowledge the change.",
    );
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, brandId },
    include: { conversions: true, revenueEvents: true },
  });
  if (!lead) throw new ValidationError("Lead not found for this brand");

  const removed = { conversions: lead.conversions.length, revenue: lead.revenueEvents.length };
  await prisma.$transaction([
    prisma.revenueEvent.deleteMany({ where: { leadId } }),
    prisma.conversion.deleteMany({ where: { leadId } }),
    prisma.attributionTouch.deleteMany({ where: { leadId } }),
    prisma.lead.delete({ where: { id: leadId } }),
  ]);
  await prisma.auditLog.create({
    data: {
      organizationId: ctx.organizationId,
      userId,
      action: "LEAD_DELETED",
      entity: "Lead",
      entityId: leadId,
      metadata: { reason: input.reason, removed },
    },
  });
  return { leadId, mode: "DELETED", conversionsKept: 0, revenueEventsKept: 0 };
}

export interface BrandDeletionResult {
  brandId: string;
  objectsDeleted: number;
  rowsCascaded: string[];
}

/**
 * Deletes a brand and its media. Relational cascades handle the rows; storage does not
 * cascade, so its objects are removed explicitly rather than left paying rent forever.
 */
export async function deleteBrandCompletely(
  userId: string,
  brandId: string,
  input: { reason: string; confirmBrandName: string },
): Promise<BrandDeletionResult> {
  const ctx = await authorizeBrand(userId, brandId, "brand:delete");
  if (input.confirmBrandName !== ctx.brand.name)
    throw new ValidationError("Type the brand name exactly to confirm deletion");

  const assets = await prisma.mediaAsset.findMany({
    where: { brandId },
    select: { storageKey: true },
  });
  const storage = getStorage();
  let objectsDeleted = 0;
  for (const a of assets) {
    try {
      await storage.delete(a.storageKey);
      objectsDeleted += 1;
    } catch {
      // Already gone is the desired end state.
    }
  }
  await prisma.auditLog.create({
    data: {
      organizationId: ctx.organizationId,
      userId,
      action: "BRAND_DELETED",
      entity: "Brand",
      entityId: brandId,
      metadata: { reason: input.reason, name: ctx.brand.name, objectsDeleted },
    },
  });
  await prisma.brand.delete({ where: { id: brandId } });

  return {
    brandId,
    objectsDeleted,
    rowsCascaded: [
      "content items and versions",
      "publications",
      "leads, conversions and revenue",
      "tracking links and clicks",
      "performance records",
      "media asset rows",
    ],
  };
}

/** Revokes a connected social account and destroys its stored tokens. */
export async function revokeSocialAccount(
  userId: string,
  brandId: string,
  socialAccountId: string,
): Promise<{ id: string; platform: string }> {
  const ctx = await authorizeBrand(userId, brandId, "integration:manage");
  const account = await prisma.socialAccount.findFirst({
    where: { id: socialAccountId, brandId },
  });
  if (!account) throw new ValidationError("Account not found for this brand");
  await prisma.socialAccount.update({
    where: { id: socialAccountId },
    data: {
      accessTokenEnc: null,
      refreshTokenEnc: null,
      tokenExpiresAt: null,
      status: "DISCONNECTED",
    },
  });
  await prisma.auditLog.create({
    data: {
      organizationId: ctx.organizationId,
      userId,
      action: "INTEGRATION_REVOKED",
      entity: "SocialAccount",
      entityId: socialAccountId,
      metadata: { platform: account.platform },
    },
  });
  return { id: account.id, platform: account.platform };
}
