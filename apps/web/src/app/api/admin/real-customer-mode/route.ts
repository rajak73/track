import { z } from "zod";
import {
  acknowledgeRealCustomerItem,
  getRealCustomerModeStatus,
  setRealCustomerMode,
  REAL_CUSTOMER_ACK_ITEMS,
} from "@growthos/core";
import { requireSuperAdmin } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth(async ({ user }) => {
  await requireSuperAdmin(user.id);
  return ok(await getRealCustomerModeStatus());
});

export const POST = withAuth(async ({ req, user }) => {
  const keys = REAL_CUSTOMER_ACK_ITEMS.map((i) => i.key) as [string, ...string[]];
  const body = await parseBody(
    req,
    z.object({ acknowledge: z.enum(keys).optional(), enabled: z.boolean().optional() }),
  );
  if (body.acknowledge) await acknowledgeRealCustomerItem(user.id, body.acknowledge as never);
  if (body.enabled !== undefined) await setRealCustomerMode(user.id, body.enabled);
  return ok(await getRealCustomerModeStatus());
});
