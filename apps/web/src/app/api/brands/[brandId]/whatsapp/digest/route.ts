import { z } from "zod";
import { authorizeBrand, sendOpportunityDigest } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  await authorizeBrand(user.id, params.brandId, "integration:manage");
  const body = await parseBody(req, z.object({ toNumber: z.string().max(20).optional() }));
  const m = await sendOpportunityDigest(params.brandId, body.toNumber);
  return ok({ sent: Boolean(m), messageId: m?.id ?? null });
});
