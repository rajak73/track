import { authorizeBrand } from "@growthos/core";
import { enqueueJob } from "@growthos/jobs";
import { ok, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string }>(async ({ user, params }) => {
  const ctx = await authorizeBrand(user.id, params.brandId, "competitor:manage");
  const job = await enqueueJob(
    "COMPETITOR_ANALYSIS",
    { brandId: params.brandId },
    { organizationId: ctx.organizationId, brandId: params.brandId },
  );
  return ok({ id: job.id }, { status: 202 });
});
