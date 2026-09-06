import { updateLeadStatus } from "@growthos/core";
import { leadStatusSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const PATCH = withAuth<{ brandId: string; leadId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(req, leadStatusSchema);
    return ok(await updateLeadStatus(user.id, params.brandId, params.leadId, body.status));
  },
);
