import { prisma } from "@growthos/db";
import { NotFoundError } from "@growthos/shared";
import { getOrgContext } from "@growthos/core";
import { ok, withAuth } from "@/lib/api";

export const GET = withAuth<{ jobId: string }>(async ({ user, params }) => {
  const job = await prisma.job.findUnique({ where: { id: params.jobId } });
  if (!job) throw new NotFoundError("Job not found");
  if (job.organizationId && !(await getOrgContext(user.id, job.organizationId)))
    throw new NotFoundError("Job not found");
  if (!job.organizationId && !user.isSuperAdmin) {
    // brand-scoped jobs without org: check via brand
    if (job.brandId) {
      const b = await prisma.brand.findUnique({
        where: { id: job.brandId },
        select: { organizationId: true },
      });
      if (!b || !(await getOrgContext(user.id, b.organizationId)))
        throw new NotFoundError("Job not found");
    }
  }
  return ok({
    id: job.id,
    type: job.type,
    status: job.status,
    attempts: job.attempts,
    error: job.error,
    result: job.result,
    createdAt: job.createdAt,
    finishedAt: job.finishedAt,
  });
});
