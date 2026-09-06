import { listOfferings, setOfferings, authorizeBrand } from "@growthos/core";
import { offeringsSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

/** Generic offering catalogue: services, menu items, products or plans, by vertical. */
export const GET = withAuth<{ brandId: string }>(async ({ user, params }) => {
  await authorizeBrand(user.id, params.brandId, "brand:read");
  return ok({ offerings: await listOfferings(params.brandId) });
});

export const PUT = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, offeringsSchema);
  const offerings = await setOfferings(user.id, params.brandId, body.offerings);
  return ok({ offerings });
});
