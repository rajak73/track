import { prisma } from "@growthos/db";
import { authorizeBrand } from "@growthos/core";
import { ValidationError } from "@growthos/shared";
import { enqueueJob } from "@growthos/jobs";
import { ok, withAuth } from "@/lib/api";

/** Moves all pending publications of the item to "now" and enqueues a publishing job per publication. */
export const POST = withAuth<{ brandId: string; contentId: string }>(async ({ user, params }) => {
  const ctx = await authorizeBrand(user.id, params.brandId, "content:publish");
  const pubs = await prisma.publication.findMany({
    where: {
      contentItemId: params.contentId,
      contentItem: { brandId: params.brandId },
      status: { in: ["QUEUED", "RETRYING", "FAILED"] },
    },
  });
  if (!pubs.length) throw new ValidationError("Nothing to publish — schedule the content first");
  await prisma.publication.updateMany({
    where: { id: { in: pubs.map((p) => p.id) } },
    data: { scheduledFor: new Date(), status: "QUEUED", attempts: 0, lastError: null },
  });
  const jobs = [];
  for (const p of pubs)
    jobs.push(
      await enqueueJob(
        "PUBLISHING",
        { publicationId: p.id },
        { organizationId: ctx.organizationId, brandId: params.brandId, wait: pubs.length > 1 },
      ),
    );
  return ok({ id: jobs[jobs.length - 1]!.id, jobIds: jobs.map((j) => j.id) }, { status: 202 });
});
