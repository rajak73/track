import { z } from "zod";
import { issueResetLinkForOperator, appUrl } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

/**
 * Operator-issued password reset (§35).
 *
 * Super-admin only — `issueResetLinkForOperator` enforces that itself rather than trusting this
 * route to have checked. The link is returned to the operator to hand over on a trusted channel;
 * it is never emailed from here, because the whole reason this exists is that email cannot deliver.
 */
export const POST = withAuth(async ({ req, user }) => {
  const { email } = await parseBody(req, z.object({ email: z.string().min(3) }));
  const result = await issueResetLinkForOperator(user.id, email, { appUrl: appUrl() });
  return ok(result);
});
