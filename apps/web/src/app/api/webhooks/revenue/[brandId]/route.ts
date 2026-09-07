import { prisma } from "@growthos/db";
import {
  createLead,
  findLeadByContact,
  recordConversion,
  recordRevenue,
  assertRealCustomerAllowed,
} from "@growthos/core";
import { verifyWebhookSignature } from "@growthos/integrations";
import { revenueWebhookSchema, UnauthorizedError } from "@growthos/shared";
import { enqueueJob } from "@growthos/jobs";
import { clientIp, ok, rateLimit, withPublic } from "@/lib/api";

/** Generic commerce webhook (Shopify/WooCommerce/custom map onto this shape). Idempotent on externalId. */
export const POST = withPublic<{ brandId: string }>(async ({ req, params }) => {
  if (!(await rateLimit(`rev-webhook:${clientIp(req)}`, 120)))
    return Response.json(
      { ok: false, error: { code: "RATE_LIMITED", message: "Too many requests" } },
      { status: 429 },
    );
  const raw = await req.text();
  const secret = process.env.WEBHOOK_SHARED_SECRET;
  if (!secret || !verifyWebhookSignature(secret, raw, req.headers.get("x-webhook-signature")))
    throw new UnauthorizedError("Invalid webhook signature");
  const body = revenueWebhookSchema.parse(JSON.parse(raw));
  const brand = await prisma.brand.findUnique({
    where: { id: params.brandId },
    select: { id: true, organizationId: true },
  });
  if (!brand)
    return Response.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Unknown brand" } },
      { status: 404 },
    );
  const dup = await prisma.webhookEvent.findUnique({
    where: { source_externalId: { source: "REVENUE_WEBHOOK", externalId: body.externalId } },
  });
  if (dup) return ok({ duplicate: true });
  // A webhook is an unauthenticated public entry point carrying a real person's contact details
  // and a real payment. The gate must hold here as firmly as it does inside the product (§15).
  await assertRealCustomerAllowed(brand.organizationId, "ingesting revenue from a webhook");
  let lead = await findLeadByContact(brand.id, { email: body.leadEmail, phone: body.leadPhone });
  if (!lead && (body.leadEmail || body.leadPhone || body.trackingCode))
    lead = (
      await createLead(brand.id, {
        name: body.leadEmail ?? body.leadPhone ?? "Webhook customer",
        email: body.leadEmail,
        phone: body.leadPhone,
        source: "WEBHOOK",
        trackingCode: body.trackingCode,
      })
    ).lead;
  let conversionId: string | undefined;
  if (lead)
    conversionId = (
      await recordConversion(brand.id, {
        leadId: lead.id,
        type: "PURCHASE",
        value: body.amount,
        occurredAt: body.occurredAt ? new Date(body.occurredAt) : undefined,
      })
    ).id;
  const r = await recordRevenue(brand.id, {
    amount: body.amount,
    currency: body.currency,
    leadId: lead?.id,
    conversionId,
    source: "WEBHOOK",
    externalId: body.externalId,
    description: body.event,
    occurredAt: body.occurredAt ? new Date(body.occurredAt) : undefined,
  });
  await prisma.webhookEvent.create({
    data: {
      brandId: brand.id,
      source: "REVENUE_WEBHOOK",
      externalId: body.externalId,
      payload: body,
      signatureValid: true,
      processedAt: new Date(),
    },
  });
  if (r.event.contentItemId)
    await enqueueJob(
      "PERFORMANCE_DATASET_SYNC",
      { brandId: brand.id },
      { organizationId: brand.organizationId, brandId: brand.id },
    );
  return ok(
    {
      revenueEventId: r.event.id,
      attributedContentId: r.event.contentItemId,
      leadId: lead?.id ?? null,
    },
    { status: 201 },
  );
});
