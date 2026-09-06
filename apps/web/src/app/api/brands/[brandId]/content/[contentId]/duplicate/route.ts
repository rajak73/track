import { duplicateContent } from "@growthos/core";
import { ok, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string }>(async ({ user, params }) => {
  const copy = await duplicateContent(user.id, params.brandId, params.contentId);
  return ok({ id: copy.id }, { status: 201 });
});
