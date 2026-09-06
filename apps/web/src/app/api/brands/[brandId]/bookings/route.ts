import { z } from "zod";
import { authorizeBrand, recordBrandConversion } from "@growthos/core";
import { CONVERSION_TYPES, PAYMENT_METHODS } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

/**
 * Records an offline conversion against a tracked click (BR-019).
 *
 * The route is generic: a salon posts a booking, a restaurant an order, a gym a membership.
 * Salon field names (`serviceName`, `bookingDate`) are still accepted as aliases so the
 * pilot's existing clients keep working unchanged.
 */
const schema = z
  .object({
    customerName: z.string().min(1).max(120),
    phone: z.string().max(30).optional(),
    email: z.email().max(180).optional(),
    trackingCode: z.string().max(32).optional(),
    /** Human reference the customer quoted, e.g. "GOS-7K4M" (BRD §12). */
    bookingReference: z.string().max(32).optional(),
    reference: z.string().max(32).optional(),
    visitorId: z.string().max(64).optional(),
    /** Generic name of what was bought/booked. */
    offeringName: z.string().min(1).max(120).optional(),
    /** Salon alias for `offeringName`. */
    serviceName: z.string().min(1).max(120).optional(),
    conversionType: z.enum(CONVERSION_TYPES).optional(),
    /** When the outcome happens (appointment, reservation, delivery slot). */
    scheduledFor: z.iso.datetime().optional(),
    /** Salon alias for `scheduledFor`. */
    bookingDate: z.iso.datetime().optional(),
    amount: z.number().min(0).max(10_000_000),
    occurredAt: z.iso.datetime().optional(),
    note: z.string().max(500).optional(),
    paymentCollected: z.boolean().default(false),
    paymentMethod: z.enum(PAYMENT_METHODS).optional(),
    paymentReference: z.string().max(120).optional(),
  })
  .refine((b) => Boolean(b.offeringName ?? b.serviceName), {
    message: "offeringName is required",
    path: ["offeringName"],
  });

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  await authorizeBrand(user.id, params.brandId, "revenue:manage");
  const body = await parseBody(req, schema);
  const scheduled = body.scheduledFor ?? body.bookingDate;
  const r = await recordBrandConversion(user.id, params.brandId, {
    customerName: body.customerName,
    phone: body.phone,
    email: body.email,
    reference: body.reference ?? body.bookingReference,
    trackingCode: body.trackingCode,
    visitorId: body.visitorId,
    offeringName: body.offeringName ?? body.serviceName,
    conversionType: body.conversionType,
    scheduledFor: scheduled ? new Date(scheduled) : undefined,
    amount: body.amount,
    occurredAt: body.occurredAt ? new Date(body.occurredAt) : undefined,
    note: body.note,
    paymentCollected: body.paymentCollected,
    paymentMethod: body.paymentMethod,
    paymentReference: body.paymentReference,
    source: "WHATSAPP",
  });
  return ok(
    {
      leadId: r.lead.id,
      conversionId: r.conversion.id,
      revenueEventId: r.revenue?.id ?? null,
      attributedContentId: r.attributedContentId,
      conversionLabel: r.conversionLabel,
    },
    { status: 201 },
  );
});
