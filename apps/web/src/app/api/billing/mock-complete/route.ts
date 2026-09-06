import { z } from "zod";
import { completeMockCheckout } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth(async ({ req, user }) => {
  const body = await parseBody(req, z.object({ orderId: z.string().min(1) }));
  return ok(await completeMockCheckout(user.id, body.orderId));
});
