import { prisma } from "@growthos/db";
import {
  NotFoundError,
  normalizeBookingReference,
  ValidationError,
  verticalRegistry,
  type ConversionType,
  type PaymentMethod,
} from "@growthos/shared";
import { createLead, recordConversion, recordRevenue } from "./attribution";
import { assertRealCustomerAllowed } from "./real-customer-mode";
import { findOfferingByName } from "./offerings";
import { syncContentPerformance } from "./performance";
import { authorizeBrand } from "./tenancy";

/**
 * Generic conversion recording (BRD §6, §10).
 *
 * This is the single path every vertical uses to record an offline or manually-observed
 * outcome: a salon booking, a restaurant order, a fitness membership, a D2C purchase.
 * Nothing here assumes WhatsApp, a booking, or a service.
 */

export interface RecordConversionInput {
  /** Who converted. */
  customerName: string;
  phone?: string;
  email?: string;
  /** Human reference the customer quoted, if the vertical uses one. */
  reference?: string;
  /** Raw tracking code, when known directly. */
  trackingCode?: string;
  visitorId?: string;
  /** What they converted on. Free text; matched to an Offering when possible. */
  offeringName?: string;
  /** Vertical-appropriate conversion type. Defaults to the vertical's first type. */
  conversionType?: ConversionType;
  /** When the converted thing happens (appointment, reservation). Omit for immediate outcomes. */
  scheduledFor?: Date;
  /** Expected or actual value. */
  amount: number;
  currency?: string;
  occurredAt?: Date;
  note?: string;
  /** True when money was actually collected — only then is a RevenueEvent written. */
  paymentCollected: boolean;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  /** Where this came from, for provenance. */
  source?: string;
}

export interface ConversionResult {
  lead: Awaited<ReturnType<typeof createLead>>["lead"];
  conversion: Awaited<ReturnType<typeof recordConversion>>;
  revenue: Awaited<ReturnType<typeof recordRevenue>>["event"] | null;
  attributedContentId: string | null;
  /** Vertical label for what was just recorded, e.g. "Booking" or "Order". */
  conversionLabel: string;
  matchedReference: string | null;
}

/**
 * Records a conversion against a tracked click when a reference or visitor is known.
 * Works identically for every vertical; the vertical only supplies vocabulary.
 */
export async function recordBrandConversion(
  userId: string,
  brandId: string,
  input: RecordConversionInput,
): Promise<ConversionResult> {
  const ctx = await authorizeBrand(userId, brandId, "revenue:manage");
  // The whole point of this call is to store a named customer, so the gate belongs here too.
  await assertRealCustomerAllowed(ctx.organizationId, "recording a customer conversion");
  const vertical = verticalRegistry.get(ctx.brand.vertical);
  if (!input.customerName?.trim()) throw new ValidationError("Customer name is required");
  if (input.amount < 0) throw new ValidationError("Amount cannot be negative");

  const conversionType =
    input.conversionType ?? (vertical.conversionTypes[0] as ConversionType) ?? "ENQUIRY";
  if (!vertical.conversionTypes.includes(conversionType)) {
    throw new ValidationError(
      `${vertical.label} does not use "${conversionType}". Available: ${vertical.conversionTypes.join(", ")}`,
    );
  }

  // Resolve the tracked click behind a quoted reference — the strongest attribution signal.
  let visitorId = input.visitorId;
  let trackingCode = input.trackingCode;
  let matchedReference: string | null = null;
  if (input.reference) {
    const normalized = normalizeBookingReference(input.reference);
    if (normalized) {
      const click = await prisma.clickEvent.findFirst({
        where: { reference: normalized, trackingLink: { brandId } },
        include: { trackingLink: true },
        orderBy: { occurredAt: "desc" },
      });
      if (click) {
        visitorId = visitorId ?? click.visitorId ?? undefined;
        trackingCode = trackingCode ?? click.trackingLink.code;
        matchedReference = normalized;
      }
    }
  }

  // Reuse an existing lead for this customer where possible so touches accumulate.
  const existing =
    input.phone || input.email
      ? await prisma.lead.findFirst({
          where: {
            brandId,
            OR: [
              ...(input.phone ? [{ phone: input.phone }] : []),
              ...(input.email ? [{ email: input.email.toLowerCase() }] : []),
            ],
          },
          orderBy: { createdAt: "desc" },
        })
      : null;

  const lead =
    existing ??
    (
      await createLead(brandId, {
        name: input.customerName.trim(),
        phone: input.phone,
        email: input.email,
        source: input.source ?? "MANUAL",
        trackingCode,
        visitorId,
        notes: input.note,
      })
    ).lead;

  const offering = input.offeringName
    ? await findOfferingByName(brandId, input.offeringName)
    : null;
  const conversion = await recordConversion(brandId, {
    leadId: lead.id,
    type: conversionType,
    value: input.amount,
    occurredAt: input.occurredAt,
    sourceClass: "USER_SUPPLIED",
    recordedById: userId,
    note: input.note,
    offeringName: input.offeringName ?? offering?.name,
    offeringId: offering?.id,
    scheduledFor: input.scheduledFor,
    reference: matchedReference,
  });

  let revenue = null;
  if (input.paymentCollected && input.amount > 0) {
    const r = await recordRevenue(brandId, {
      amount: input.amount,
      currency: input.currency ?? "INR",
      leadId: lead.id,
      conversionId: conversion.id,
      source: "MANUAL",
      sourceClass: "USER_SUPPLIED",
      verificationStatus: "UNVERIFIED",
      recordedById: userId,
      description: `${verticalRegistry.conversionLabel(ctx.brand.vertical, conversionType)}${input.offeringName ? `: ${input.offeringName}` : ""}`,
      paymentMethod: input.paymentMethod,
      paymentReference: input.paymentReference,
      occurredAt: input.occurredAt,
    });
    revenue = r.event;
  }

  // Keep the performance dataset current so manually-recorded outcomes reach the
  // learning loop — this applies to every vertical, not just salons.
  if (conversion.contentItemId)
    await syncContentPerformance(conversion.contentItemId).catch(() => undefined);

  const refreshed = await prisma.lead.findUniqueOrThrow({
    where: { id: lead.id },
    include: { touches: true },
  });
  return {
    lead: refreshed,
    conversion,
    revenue,
    attributedContentId: conversion.contentItemId,
    conversionLabel: verticalRegistry.conversionLabel(ctx.brand.vertical, conversionType),
    matchedReference,
  };
}

/** Marks an already-recorded conversion as paid (the "mark paid" step). */
export async function markConversionPaid(
  userId: string,
  brandId: string,
  conversionId: string,
  input: {
    amount: number;
    currency?: string;
    paymentMethod?: PaymentMethod;
    paymentReference?: string;
    occurredAt?: Date;
  },
) {
  await authorizeBrand(userId, brandId, "revenue:manage");
  const conversion = await prisma.conversion.findFirst({ where: { id: conversionId, brandId } });
  if (!conversion) throw new NotFoundError("Conversion not found");
  if (input.amount <= 0) throw new ValidationError("Amount must be greater than zero");
  const existing = await prisma.revenueEvent.findFirst({ where: { conversionId } });
  if (existing) throw new ValidationError("This conversion is already marked paid");

  const r = await recordRevenue(brandId, {
    amount: input.amount,
    currency: input.currency ?? "INR",
    leadId: conversion.leadId,
    conversionId: conversion.id,
    contentItemId: conversion.contentItemId ?? undefined,
    source: "MANUAL",
    sourceClass: "USER_SUPPLIED",
    verificationStatus: "UNVERIFIED",
    recordedById: userId,
    paymentMethod: input.paymentMethod,
    paymentReference: input.paymentReference,
    occurredAt: input.occurredAt,
  });
  if (conversion.contentItemId)
    await syncContentPerformance(conversion.contentItemId).catch(() => undefined);
  return r.event;
}

/** Conversions awaiting payment — the operator's "who still owes us" list. */
export async function listUnpaidConversions(userId: string, brandId: string) {
  await authorizeBrand(userId, brandId, "revenue:read");
  const rows = await prisma.conversion.findMany({
    where: { brandId, revenueEvents: { none: {} } },
    include: { lead: { select: { id: true, name: true, phone: true } } },
    orderBy: { occurredAt: "desc" },
    take: 50,
  });
  return rows;
}
