import { disconnectSocialAccount } from "@growthos/core";
import { ok, withAuth } from "@/lib/api";

export const DELETE = withAuth<{ brandId: string; accountId: string }>(async ({ user, params }) => {
  await disconnectSocialAccount(user.id, params.brandId, params.accountId);
  return ok({ disconnected: true });
});
