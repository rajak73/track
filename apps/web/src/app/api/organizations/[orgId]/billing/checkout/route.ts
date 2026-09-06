import { z } from "zod";
import { createCheckout } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ orgId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(
    req,
    z.object({ kind: z.enum(["PLAN", "CREDIT_PACK"]), itemKey: z.string().min(1).max(40) }),
  );
  return ok(await createCheckout(user.id, params.orgId, body), { status: 201 });
});
