import { prisma } from "@growthos/db";
import { createLead, findLeadByContact, assertRealCustomerAllowed } from "@growthos/core";
import { verifyWebhookSignature } from "@growthos/integrations";
import { leadWebhookSchema, UnauthorizedError } from "@growthos/shared";
import { enqueueJob } from "@growthos/jobs";
import { clientIp, ok, rateLimit, withPublic } from "@/lib/api";

/** Lead form / CRM webhook. Signed with WEBHOOK_SHARED_SECRET (HMAC-SHA256 of raw body). */
export const POST = withPublic<{ brandId: string }>(async ({ req, params }) => {
  if (!(await rateLimit(`lead-webhook:${clientIp(req)}`, 120)))
    return Response.json(
      { ok: false, error: { code: "RATE_LIMITED", message: "Too many requests" } },
      { status: 429 },
    );
  const raw = await req.text();
  const secret = process.env.WEBHOOK_SHARED_SECRET;
  if (!secret || !verifyWebhookSignature(secret, raw, req.headers.get("x-webhook-signature")))
    throw new UnauthorizedError("Invalid webhook signature");
  const body = leadWebhookSchema.parse(JSON.parse(raw));
  const brand = await prisma.brand.findUnique({
    where: { id: params.brandId },
    select: { id: true, organizationId: true },
  });
  if (!brand)
    return Response.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Unknown brand" } },
      { status: 404 },
    );
  const existing = await findLeadByContact(brand.id, { email: body.email, phone: body.phone });
  if (existing) {
    await prisma.webhookEvent.create({
      data: {
        brandId: brand.id,
        source: "LEAD_WEBHOOK",
        payload: body,
        signatureValid: true,
        processedAt: new Date(),
      },
    });
    return ok({ leadId: existing.id, duplicate: true });
  }
  // A webhook is an unauthenticated public entry point for a real person's name and phone
  // number. The gate must hold here as firmly as it does in the product (BRD §15).
  await assertRealCustomerAllowed(brand.organizationId, "ingesting a lead from a webhook");

  const { lead } = await createLead(brand.id, {
    name: body.name,
    phone: body.phone,
    email: body.email,
    source: body.source,
    trackingCode: body.trackingCode,
    visitorId: body.visitorId,
    notes: body.message,
  });
  await prisma.webhookEvent.create({
    data: {
      brandId: brand.id,
      source: "LEAD_WEBHOOK",
      payload: body,
      signatureValid: true,
      processedAt: new Date(),
    },
  });
  await enqueueJob(
    "LEAD_ATTRIBUTION",
    { leadId: lead.id },
    { organizationId: brand.organizationId, brandId: brand.id },
  );
  return ok({ leadId: lead.id, duplicate: false }, { status: 201 });
});
