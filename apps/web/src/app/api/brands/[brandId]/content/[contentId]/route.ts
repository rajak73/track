import { deleteContent, getContentItem } from "@growthos/core";
import { ok, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string; contentId: string }>(async ({ user, params }) =>
  ok(await getContentItem(user.id, params.brandId, params.contentId)),
);

export const DELETE = withAuth<{ brandId: string; contentId: string }>(async ({ user, params }) => {
  await deleteContent(user.id, params.brandId, params.contentId);
  return ok({ deleted: true });
});
