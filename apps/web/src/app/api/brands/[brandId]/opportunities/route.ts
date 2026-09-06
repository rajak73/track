import { z } from "zod";
import { createManualOpportunity, listOpportunities } from "@growthos/core";
import { CONTENT_FORMATS, OPPORTUNITY_STATUSES } from "@growthos/shared";
import { ok, parseBody, parseQuery, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const q = parseQuery(req, z.object({ status: z.enum(OPPORTUNITY_STATUSES).optional() }));
  return ok(await listOpportunities(user.id, params.brandId, q.status));
});

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(
    req,
    z.object({
      title: z.string().min(2).max(160),
      hook: z.string().min(2).max(400),
      concept: z.string().min(2).max(2000),
      format: z.enum(CONTENT_FORMATS),
      language: z.string().default("en"),
      cta: z.string().max(200).default(""),
      objective: z.string().optional(),
      targetAudience: z.string().optional(),
    }),
  );
  return ok(await createManualOpportunity(user.id, params.brandId, body), { status: 201 });
});
