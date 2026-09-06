import { getOnboardingChecklist, authorizeBrand } from "@growthos/core";
import { ok, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ user, params }) => {
  await authorizeBrand(user.id, params.brandId, "brand:read");
  return ok(await getOnboardingChecklist(params.brandId));
});
