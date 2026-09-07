import {
  prisma,
  type DataSourceClass,
  type LeadStatus,
  type PaymentMethod,
  type Prisma,
  type TrackingLinkKind,
  type VerificationStatus,
} from "@growthos/db";
import { attributeContent } from "@growthos/analytics";
import {
  NotFoundError,
  randomCode,
  ValidationError,
  type AttributionModel,
} from "@growthos/shared";
import { sha256 } from "@growthos/integrations";
import { appUrl } from "./context";
import { authorizeBrand } from "./tenancy";
import { assertRealCustomerAllowed } from "./real-customer-mode";

export async function createTrackingLink(
  userId: string,
  brandId: string,
  input: { kind: TrackingLinkKind; destinationUrl: string; contentItemId?: string; label?: string },
) {
  await authorizeBrand(userId, brandId, "content:update");
  return createTrackingLinkInternal(brandId, input);
}

/**
 * Builds and validates a tracking destination (production activation §41).
 *
 * `/r/<code>` is a redirector on our domain, so a malformed or hostile destination would make
 * GrowthOS a phishing tool. Only http(s) is accepted, credentials in the URL are refused
 * (the classic "https://paytm.in@evil.example" trick), and anything unparseable is rejected
 * rather than coerced.
 */
export function buildDestinationUrl(kind: TrackingLinkKind, raw: string): URL {
  let destination = raw.trim();
  if (!destination) throw new ValidationError("A destination is required");
  if (kind === "WHATSAPP" && !/^https?:\/\//i.test(destination)) {
    const digits = destination.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15)
      throw new ValidationError("A WhatsApp destination needs a full phone number");
    destination = `https://wa.me/${digits}`;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(destination) && !/^https?:\/\//i.test(destination))
    throw new ValidationError("Tracking links may only point at http or https destinations");
  if (!/^https?:\/\//i.test(destination)) destination = `https://${destination}`;

  let url: URL;
  try {
    url = new URL(destination);
  } catch {
    throw new ValidationError(`Not a valid destination URL: ${raw.slice(0, 80)}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new ValidationError("Tracking links may only point at http or https destinations");
  if (url.username || url.password)
    throw new ValidationError("A destination URL may not contain credentials");
  if (!url.hostname.includes(".") && url.hostname !== "localhost")
    throw new ValidationError(`Not a valid destination host: ${url.hostname}`);
  return url;
}

export async function createTrackingLinkInternal(
  brandId: string,
  input: {
    kind: TrackingLinkKind;
    destinationUrl: string;
    contentItemId?: string;
    label?: string;
    publicationId?: string;
  },
) {
  const content = input.contentItemId
    ? await prisma.contentItem.findFirst({ where: { id: input.contentItemId, brandId } })
    : null;
  if (input.contentItemId && !content) throw new NotFoundError("Content not found");
  const url = buildDestinationUrl(input.kind, input.destinationUrl);
  if (input.kind !== "WHATSAPP") {
    url.searchParams.set("utm_source", "growthos");
    url.searchParams.set("utm_medium", "social");
    if (content) {
      url.searchParams.set("utm_campaign", content.objective.toLowerCase());
      url.searchParams.set("utm_content", content.attributionCode);
    }
  }
  let code = content
    ? `${content.attributionCode}${input.kind === "WHATSAPP" ? "w" : ""}`
    : randomCode(8);
  // Reuse the link only when it points at the same place. A different destination is a
  // different link: repointing one would silently change where already-published posts send
  // people, and returning the old one would hand the caller a link they did not ask for.
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await prisma.trackingLink.findUnique({ where: { code } });
    if (!existing) break;
    if (existing.destinationUrl === url.toString()) return existing;
    code = `${content?.attributionCode ?? randomCode(6)}${randomCode(4)}`;
  }
  return prisma.trackingLink.create({
    data: {
      brandId,
      contentItemId: content?.id,
      publicationId: input.publicationId,
      code,
      kind: input.kind,
      label: input.label,
      destinationUrl: url.toString(),
      utmSource: "growthos",
      utmMedium: "social",
      utmCampaign: content?.objective.toLowerCase(),
      utmContent: content?.attributionCode,
    },
  });
}

export function trackingUrl(code: string): string {
  return `${appUrl()}/r/${code}`;
}

/** Records a click and returns the redirect target. Visitor id lets later leads attach touches. */
export async function recordClick(
  code: string,
  meta: { visitorId?: string; ip?: string; userAgent?: string; referrer?: string },
) {
  const link = await prisma.trackingLink.findUnique({ where: { code } });
  if (!link) return null;
  const visitorId = meta.visitorId ?? randomCode(16);
  await prisma.$transaction([
    prisma.clickEvent.create({
      data: {
        trackingLinkId: link.id,
        visitorId,
        ipHash: meta.ip ? sha256(meta.ip).slice(0, 32) : null,
        userAgent: meta.userAgent?.slice(0, 300),
        referrer: meta.referrer?.slice(0, 500),
      },
    }),
    prisma.trackingLink.update({ where: { id: link.id }, data: { clicks: { increment: 1 } } }),
  ]);
  return { link, visitorId };
}

export interface CreateLeadInput {
  /** Provenance of this record (BR-004). Manual entry is USER_SUPPLIED; webhooks are REAL. */
  sourceClass?: DataSourceClass;
  /** User who entered it, when entered by a human (audit metadata, BRD §10.4). */
  recordedById?: string;
  name: string;
  phone?: string;
  email?: string;
  source?: string;
  contentItemId?: string;
  trackingCode?: string;
  visitorId?: string;
  notes?: string;
  metadata?: Record<string, unknown>;
}

/** Creates a lead and stitches attribution touches from tracking code / visitor clicks / explicit content. */
export async function createLead(
  brandId: string,
  input: CreateLeadInput,
  model: AttributionModel = "LAST_TOUCH",
) {
  const touches: {
    contentItemId: string | null;
    publicationId?: string | null;
    trackingLinkId?: string | null;
    channel: string;
    touchType: "CLICK" | "WHATSAPP" | "FORM" | "MANUAL";
    occurredAt: Date;
  }[] = [];
  if (input.visitorId) {
    const clicks = await prisma.clickEvent.findMany({
      where: { visitorId: input.visitorId, trackingLink: { brandId } },
      include: { trackingLink: true },
      orderBy: { occurredAt: "asc" },
    });
    for (const c of clicks)
      touches.push({
        contentItemId: c.trackingLink.contentItemId,
        publicationId: c.trackingLink.publicationId,
        trackingLinkId: c.trackingLinkId,
        channel: c.trackingLink.kind === "WHATSAPP" ? "WHATSAPP" : "WEBSITE",
        touchType: c.trackingLink.kind === "WHATSAPP" ? "WHATSAPP" : "CLICK",
        occurredAt: c.occurredAt,
      });
  }
  if (input.trackingCode) {
    const link = await prisma.trackingLink.findFirst({
      where: { code: input.trackingCode, brandId },
    });
    if (link && !touches.some((t) => t.trackingLinkId === link.id))
      touches.push({
        contentItemId: link.contentItemId,
        publicationId: link.publicationId,
        trackingLinkId: link.id,
        channel: link.kind === "WHATSAPP" ? "WHATSAPP" : "WEBSITE",
        touchType: link.kind === "WHATSAPP" ? "WHATSAPP" : "FORM",
        occurredAt: new Date(),
      });
  }
  if (input.contentItemId) {
    const content = await prisma.contentItem.findFirst({
      where: { id: input.contentItemId, brandId },
    });
    if (content)
      touches.push({
        contentItemId: content.id,
        channel: "DIRECT",
        touchType: "MANUAL",
        occurredAt: new Date(),
      });
  }
  const first = attributeContent(touches, "FIRST_TOUCH");
  const last = attributeContent(touches, "LAST_TOUCH");
  const lead = await prisma.lead.create({
    data: {
      brandId,
      name: input.name,
      phone: input.phone,
      email: input.email?.toLowerCase(),
      source: input.source ?? "MANUAL",
      visitorId: input.visitorId,
      firstTouchContentId: first,
      lastTouchContentId: last,
      notes: input.notes,
      sourceClass: input.sourceClass ?? "USER_SUPPLIED",
      recordedById: input.recordedById,
      metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      touches: {
        create: touches.map((t, i) => ({
          contentItemId: t.contentItemId,
          publicationId: t.publicationId ?? null,
          trackingLinkId: t.trackingLinkId ?? null,
          channel: t.channel,
          touchType: t.touchType,
          occurredAt: t.occurredAt,
          weight: touches.length ? 1 / touches.length : 1,
          ...(i === 0 ? {} : {}),
        })),
      },
    },
    include: { touches: true },
  });
  return { lead, attributedContentId: model === "FIRST_TOUCH" ? first : last };
}

export async function createLeadForUser(userId: string, brandId: string, input: CreateLeadInput) {
  const ctx = await authorizeBrand(userId, brandId, "lead:manage");
  // A lead is a real person's name and phone number. This is the point where that enters the
  // system through the product, so this is where the data gate has to hold (BRD §15).
  await assertRealCustomerAllowed(ctx.organizationId, "recording a lead");
  return createLead(brandId, { ...input, sourceClass: "USER_SUPPLIED", recordedById: userId });
}

export async function updateLeadStatus(
  userId: string,
  brandId: string,
  leadId: string,
  status: LeadStatus,
) {
  await authorizeBrand(userId, brandId, "lead:manage");
  const lead = await prisma.lead.findFirst({ where: { id: leadId, brandId } });
  if (!lead) throw new NotFoundError("Lead not found");
  return prisma.lead.update({ where: { id: leadId }, data: { status } });
}

export async function listLeads(
  userId: string,
  brandId: string,
  filters: { status?: LeadStatus; from?: Date; to?: Date } = {},
) {
  await authorizeBrand(userId, brandId, "lead:read");
  return prisma.lead.findMany({
    where: {
      brandId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.from ? { createdAt: { gte: filters.from, lte: filters.to } } : {}),
    },
    include: {
      firstTouchContent: { select: { id: true, title: true } },
      lastTouchContent: { select: { id: true, title: true } },
      conversions: true,
      revenueEvents: true,
      touches: { orderBy: { occurredAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });
}

/** Conversion event; attributes content by the active model (last touch by default). */
export async function recordConversion(
  brandId: string,
  input: {
    leadId: string;
    type?: string;
    value?: number;
    occurredAt?: Date;
    sourceClass?: DataSourceClass;
    recordedById?: string;
    note?: string;
    offeringName?: string;
    offeringId?: string;
    scheduledFor?: Date;
    reference?: string | null;
  },
  model: AttributionModel = "LAST_TOUCH",
) {
  const lead = await prisma.lead.findFirst({
    where: { id: input.leadId, brandId },
    include: { touches: true },
  });
  if (!lead) throw new NotFoundError("Lead not found");
  const contentId =
    attributeContent(
      lead.touches.map((t) => ({ contentItemId: t.contentItemId, occurredAt: t.occurredAt })),
      model,
    ) ?? (model === "FIRST_TOUCH" ? lead.firstTouchContentId : lead.lastTouchContentId);
  const conversion = await prisma.conversion.create({
    data: {
      brandId,
      leadId: lead.id,
      contentItemId: contentId,
      sourceClass: input.sourceClass ?? "USER_SUPPLIED",
      recordedById: input.recordedById,
      note: input.note,
      offeringName: input.offeringName,
      offeringId: input.offeringId,
      scheduledFor: input.scheduledFor,
      reference: input.reference ?? undefined,
      type: input.type ?? "PURCHASE",
      value: input.value,
      occurredAt: input.occurredAt ?? new Date(),
    },
  });
  await prisma.lead.update({ where: { id: lead.id }, data: { status: "CONVERTED" } });
  return conversion;
}

export async function recordConversionForUser(
  userId: string,
  brandId: string,
  input: { leadId: string; type?: string; value?: number; occurredAt?: Date },
) {
  const ctx = await authorizeBrand(userId, brandId, "revenue:manage");
  await assertRealCustomerAllowed(ctx.organizationId, "recording a conversion");
  return recordConversion(brandId, {
    ...input,
    sourceClass: "USER_SUPPLIED",
    recordedById: userId,
  });
}

export interface RevenueInput {
  /** REAL for verified payment webhooks; USER_SUPPLIED for manual entry (BR-020, §12.1). */
  sourceClass?: DataSourceClass;
  verificationStatus?: VerificationStatus;
  recordedById?: string;
  note?: string;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  amount: number;
  currency?: string;
  leadId?: string;
  conversionId?: string;
  contentItemId?: string;
  source?: string;
  externalId?: string;
  description?: string;
  occurredAt?: Date;
}

/** Revenue event with idempotency on (brand, source, externalId) and content attribution resolution. */
export async function recordRevenue(
  brandId: string,
  input: RevenueInput,
  model: AttributionModel = "LAST_TOUCH",
) {
  if (input.externalId) {
    const dup = await prisma.revenueEvent.findUnique({
      where: {
        brandId_source_externalId: {
          brandId,
          source: input.source ?? "MANUAL",
          externalId: input.externalId,
        },
      },
    });
    if (dup) return { event: dup, duplicate: true as const };
  }
  let contentItemId = input.contentItemId ?? null;
  let leadId = input.leadId ?? null;
  const conversionId = input.conversionId ?? null;
  if (conversionId) {
    const c = await prisma.conversion.findFirst({ where: { id: conversionId, brandId } });
    if (c) {
      contentItemId ??= c.contentItemId;
      leadId ??= c.leadId;
    }
  }
  if (!contentItemId && leadId) {
    const lead = await prisma.lead.findFirst({
      where: { id: leadId, brandId },
      include: { touches: true },
    });
    if (lead)
      contentItemId =
        attributeContent(
          lead.touches.map((t) => ({ contentItemId: t.contentItemId, occurredAt: t.occurredAt })),
          model,
        ) ?? (model === "FIRST_TOUCH" ? lead.firstTouchContentId : lead.lastTouchContentId);
  }
  if (contentItemId) {
    const owned = await prisma.contentItem.findFirst({
      where: { id: contentItemId, brandId },
      select: { id: true },
    });
    if (!owned) contentItemId = null;
  }
  const event = await prisma.revenueEvent.create({
    data: {
      brandId,
      leadId,
      conversionId,
      contentItemId,
      source: input.source ?? "MANUAL",
      externalId: input.externalId,
      sourceClass:
        input.sourceClass ?? (input.source && input.source !== "MANUAL" ? "REAL" : "USER_SUPPLIED"),
      verificationStatus:
        input.verificationStatus ??
        (input.source && input.source !== "MANUAL" ? "VERIFIED" : "UNVERIFIED"),
      recordedById: input.recordedById,
      note: input.note,
      paymentMethod: input.paymentMethod,
      paymentReference: input.paymentReference,
      amount: input.amount,
      currency: input.currency ?? "INR",
      description: input.description,
      attributionModel: model,
      occurredAt: input.occurredAt ?? new Date(),
    },
  });
  return { event, duplicate: false as const };
}

export async function recordRevenueForUser(userId: string, brandId: string, input: RevenueInput) {
  const ctx = await authorizeBrand(userId, brandId, "revenue:manage");
  await assertRealCustomerAllowed(ctx.organizationId, "recording a payment");
  const result = await recordRevenue(brandId, {
    ...input,
    sourceClass: "USER_SUPPLIED",
    verificationStatus: "UNVERIFIED",
    recordedById: userId,
  });
  // Keep the performance dataset current so the learning loop sees manual revenue.
  if (!result.duplicate && result.event.contentItemId) {
    const { syncContentPerformance } = await import("./performance");
    await syncContentPerformance(result.event.contentItemId).catch(() => undefined);
  }
  return result;
}

/** Lead attribution job: (re)computes first/last touch from touches — used after late clicks arrive. */
export async function recomputeLeadAttribution(leadId: string) {
  const lead = await prisma.lead.findUniqueOrThrow({
    where: { id: leadId },
    include: { touches: true },
  });
  const touches = lead.touches.map((t) => ({
    contentItemId: t.contentItemId,
    occurredAt: t.occurredAt,
  }));
  return prisma.lead.update({
    where: { id: leadId },
    data: {
      firstTouchContentId: attributeContent(touches, "FIRST_TOUCH"),
      lastTouchContentId: attributeContent(touches, "LAST_TOUCH"),
    },
  });
}

/** Match an inbound webhook lead to an existing lead by phone/email in the same brand. */
export async function findLeadByContact(
  brandId: string,
  contact: { email?: string; phone?: string },
) {
  if (!contact.email && !contact.phone) return null;
  return prisma.lead.findFirst({
    where: {
      brandId,
      OR: [
        ...(contact.email ? [{ email: contact.email.toLowerCase() }] : []),
        ...(contact.phone ? [{ phone: contact.phone }] : []),
      ],
    },
    orderBy: { createdAt: "desc" },
  });
}
