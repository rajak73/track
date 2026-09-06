import { recordConversionForUser } from "@growthos/core";
import { createConversionSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, createConversionSchema);
  const c = await recordConversionForUser(user.id, params.brandId, {
    leadId: body.leadId,
    type: body.type,
    value: body.value,
    occurredAt: body.occurredAt ? new Date(body.occurredAt) : undefined,
  });
  return ok({ id: c.id, contentItemId: c.contentItemId }, { status: 201 });
});
