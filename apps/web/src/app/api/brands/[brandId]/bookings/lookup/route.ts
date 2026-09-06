import { z } from "zod";
import { authorizeBrand, findClickByReference } from "@growthos/core";
import { ok, parseQuery, withAuth } from "@/lib/api";

/** Staff look up the reference a customer quoted over WhatsApp (BRD §12). */
export const GET = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  await authorizeBrand(user.id, params.brandId, "lead:read");
  const q = parseQuery(req, z.object({ reference: z.string().min(1).max(32) }));
  const click = await findClickByReference(params.brandId, q.reference);
  return ok({ found: Boolean(click), click });
});
