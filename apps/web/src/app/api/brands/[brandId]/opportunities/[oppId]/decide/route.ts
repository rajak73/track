import { authorizeBrand, decideOpportunity } from "@growthos/core";
import { decideOpportunitySchema } from "@growthos/shared";
import { enqueueJob } from "@growthos/jobs";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; oppId: string }>(async ({ req, user, params }) => {
  const ctx = await authorizeBrand(user.id, params.brandId, "opportunity:decide");
  const body = await parseBody(req, decideOpportunitySchema);
  const opportunity = await decideOpportunity(user.id, params.brandId, params.oppId, body);
  let jobId: string | undefined;
  if (opportunity.status === "APPROVED") {
    const job = await enqueueJob(
      "SCRIPT_GENERATION",
      { opportunityId: opportunity.id, userId: user.id },
      { organizationId: ctx.organizationId, brandId: params.brandId },
    );
    jobId = job.id;
  }
  return ok({ opportunity, jobId });
});
