import { authorizeOrg, getPremiumBudget } from "@growthos/core";
import { ok, withAuth } from "@/lib/api";

export const GET = withAuth<{ orgId: string }>(async ({ user, params }) => {
  await authorizeOrg(user.id, params.orgId, "org:read");
  return ok(await getPremiumBudget(params.orgId));
});
