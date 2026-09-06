import { estimatePremiumRender } from "@growthos/core";
import { ok, withAuth } from "@/lib/api";

/** Pre-flight premium cost estimate shown before any spend (BRD §4). */
export const GET = withAuth<{ brandId: string; contentId: string }>(async ({ user, params }) =>
  ok(await estimatePremiumRender(user.id, params.brandId, params.contentId)),
);
