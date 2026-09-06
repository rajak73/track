import { approveContent } from "@growthos/core";
import { ok, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string }>(async ({ user, params }) =>
  ok(await approveContent(user.id, params.brandId, params.contentId)),
);
