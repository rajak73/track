import { prisma } from "@growthos/db";
import { authorizeBrand, assertCredits } from "@growthos/core";
import { CONTENT_FORMAT_META, NotFoundError } from "@growthos/shared";
import { enqueueJob } from "@growthos/jobs";
import { ok, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string }>(async ({ user, params }) => {
  const ctx = await authorizeBrand(user.id, params.brandId, "content:approve");
  const item = await prisma.contentItem.findFirst({
    where: { id: params.contentId, brandId: params.brandId },
  });
  if (!item) throw new NotFoundError("Content not found");
  await assertCredits(ctx.organizationId, CONTENT_FORMAT_META[item.format]?.baseCredits ?? 4);
  const job = await enqueueJob(
    "VIDEO_RENDER",
    { contentItemId: params.contentId, userId: user.id },
    { organizationId: ctx.organizationId, brandId: params.brandId },
  );
  return ok({ id: job.id }, { status: 202 });
});
