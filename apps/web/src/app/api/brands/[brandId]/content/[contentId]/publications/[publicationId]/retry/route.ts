import { prisma } from "@growthos/db";
import { authorizeBrand } from "@growthos/core";
import { NotFoundError } from "@growthos/shared";
import { enqueueJob } from "@growthos/jobs";
import { ok, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string; publicationId: string }>(
  async ({ user, params }) => {
    const ctx = await authorizeBrand(user.id, params.brandId, "content:publish");
    const pub = await prisma.publication.findFirst({
      where: {
        id: params.publicationId,
        contentItemId: params.contentId,
        contentItem: { brandId: params.brandId },
      },
    });
    if (!pub) throw new NotFoundError("Publication not found");
    await prisma.publication.update({
      where: { id: pub.id },
      data: { status: "QUEUED", scheduledFor: new Date(), attempts: 0, lastError: null },
    });
    const job = await enqueueJob(
      "PUBLISHING",
      { publicationId: pub.id },
      { organizationId: ctx.organizationId, brandId: params.brandId },
    );
    return ok({ id: job.id }, { status: 202 });
  },
);
