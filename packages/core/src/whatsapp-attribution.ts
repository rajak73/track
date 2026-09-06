import { prisma } from "@growthos/db";
import {
  generateBookingReference,
  normalizeBookingReference,
  randomCode,
  waMeLink,
} from "@growthos/shared";
import { sha256 } from "@growthos/integrations";
import { getBusinessProfile } from "./business-profile";
import { recordBrandConversion } from "./conversions";

/**
 * WhatsApp attribution bridge (BR-017, BRD §10.4).
 *
 * For local businesses the journey is: Reel → WhatsApp → manual booking → offline payment.
 * The click into WhatsApp is the last digital signal we get, so the attribution touch must
 * be durably persisted BEFORE the redirect is issued — never after, and never client-side.
 */
export interface WhatsappClickResult {
  visitorId: string;
  destination: string;
  trackingLinkId: string;
  contentItemId: string | null;
  /** Short code the salon can quote back when the booking is recorded manually. */
  reference: string;
}

export async function resolveWhatsappClick(
  code: string,
  meta: { visitorId?: string; ip?: string; userAgent?: string; referrer?: string },
): Promise<WhatsappClickResult | null> {
  const link = await prisma.trackingLink.findUnique({
    where: { code },
    include: { contentItem: { include: { brand: { include: { brain: true } } } } },
  });
  if (!link) return null;
  const visitorId = meta.visitorId ?? randomCode(16);
  // A short human-quotable reference so an offline booking can be tied back to this click.
  // It is persisted (not just shown) — staff search by it when recording a booking.
  const reference = generateBookingReference();

  // Persist the touch first: if the redirect fails the attribution is still recorded.
  await prisma.$transaction([
    prisma.clickEvent.create({
      data: {
        trackingLinkId: link.id,
        reference,
        visitorId,
        ipHash: meta.ip ? sha256(meta.ip).slice(0, 32) : null,
        userAgent: meta.userAgent?.slice(0, 300),
        referrer: meta.referrer?.slice(0, 500),
      },
    }),
    prisma.trackingLink.update({ where: { id: link.id }, data: { clicks: { increment: 1 } } }),
  ]);

  let destination = link.destinationUrl;
  if (link.kind === "WHATSAPP") {
    const profile = link.contentItem ? await getBusinessProfile(link.contentItem.brand.id) : null;
    const waDestination = profile?.destinations.find(
      (d) => d.kind === "WHATSAPP" || d.kind === "CALL",
    );
    const number = waDestination?.value || link.destinationUrl;
    // The prefilled message carries the reference so staff can quote it when recording the
    // conversion. The verb comes from the vertical, so a restaurant says "order", not "book".
    const verb = (profile?.vertical.conversionLabel.singular ?? "Booking").toLowerCase();
    const prefill = `Hi! I saw your Reel and want to ${verb === "booking" ? "book" : `place an ${verb}`}. Ref: ${reference}`;
    destination = waMeLink(number, prefill) ?? link.destinationUrl;
  }
  return {
    visitorId,
    destination,
    trackingLinkId: link.id,
    contentItemId: link.contentItemId,
    reference,
  };
}

/**
 * Looks up the click behind a reference a customer quoted (BRD §12).
 * Accepts "GOS-7K2M", "gos 7k2m" or "7K2M".
 */
export async function findClickByReference(brandId: string, rawReference: string) {
  const reference = normalizeBookingReference(rawReference);
  if (!reference) return null;
  const click = await prisma.clickEvent.findFirst({
    where: { reference, trackingLink: { brandId } },
    include: { trackingLink: { include: { contentItem: { select: { id: true, title: true } } } } },
    orderBy: { occurredAt: "desc" },
  });
  if (!click) return null;
  return {
    reference,
    visitorId: click.visitorId,
    occurredAt: click.occurredAt,
    trackingCode: click.trackingLink.code,
    contentItemId: click.trackingLink.contentItemId,
    contentTitle: click.trackingLink.contentItem?.title ?? null,
  };
}

/** Salon-facing input shape. Maps onto the generic conversion service (BRD §28). */
export interface BookingInput {
  customerName: string;
  phone?: string;
  /** Reference quoted by the customer, or the raw tracking code from the link. */
  trackingCode?: string;
  /** Human reference from the WhatsApp message, e.g. "GOS-7K4M". */
  bookingReference?: string;
  visitorId?: string;
  /** Salon vocabulary at the API edge; maps to the generic `offeringName`. */
  serviceName: string;
  /** Salon vocabulary; maps to the generic `scheduledFor`. */
  bookingDate?: Date;
  amount: number;
  occurredAt?: Date;
  note?: string;
  /** Set when the salon confirms the payment was actually collected. */
  paymentCollected: boolean;
  paymentMethod?: "UPI" | "CARD" | "CASH" | "RAZORPAY" | "OTHER";
  paymentReference?: string;
}

/**
 * Salon convenience wrapper (BRD §28): delegates to the generic conversion service.
 *
 * It exists because the salon pilot UI and its tests speak in bookings. It adds no logic —
 * every rule lives in `recordBrandConversion`, which every vertical shares.
 */
export async function recordSalonBooking(userId: string, brandId: string, input: BookingInput) {
  const result = await recordBrandConversion(userId, brandId, {
    customerName: input.customerName,
    phone: input.phone,
    reference: input.bookingReference,
    trackingCode: input.trackingCode,
    visitorId: input.visitorId,
    offeringName: input.serviceName,
    conversionType: "BOOKING",
    scheduledFor: input.bookingDate,
    amount: input.amount,
    occurredAt: input.occurredAt,
    note: input.note,
    paymentCollected: input.paymentCollected,
    paymentMethod: input.paymentMethod,
    paymentReference: input.paymentReference,
    source: "WHATSAPP",
  });
  return {
    lead: result.lead,
    conversion: result.conversion,
    revenue: result.revenue,
    attributedContentId: result.attributedContentId,
  };
}
