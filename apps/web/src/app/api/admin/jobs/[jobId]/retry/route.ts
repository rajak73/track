import { requireSuperAdmin } from "@growthos/core";
import { retryJob } from "@growthos/jobs";
import { ok, withAuth } from "@/lib/api";

export const POST = withAuth<{ jobId: string }>(async ({ user, params }) => {
  await requireSuperAdmin(user.id);
  return ok(await retryJob(params.jobId));
});
