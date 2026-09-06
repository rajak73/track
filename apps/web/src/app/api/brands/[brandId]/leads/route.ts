import { z } from "zod";
import { createLeadForUser, listLeads } from "@growthos/core";
import { createLeadSchema, LEAD_STATUSES } from "@growthos/shared";
import { ok, parseBody, parseQuery, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const q = parseQuery(req, z.object({ status: z.enum(LEAD_STATUSES).optional() }));
  return ok(await listLeads(user.id, params.brandId, { status: q.status }));
});

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, createLeadSchema);
  const r = await createLeadForUser(user.id, params.brandId, body);
  return ok(
    { id: r.lead.id, attributedContentId: r.attributedContentId, touches: r.lead.touches.length },
    { status: 201 },
  );
});
