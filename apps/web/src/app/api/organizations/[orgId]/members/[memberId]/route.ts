import { z } from "zod";
import { removeMember, updateMemberRole } from "@growthos/core";
import { ORG_ROLES } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const PATCH = withAuth<{ orgId: string; memberId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(req, z.object({ role: z.enum(ORG_ROLES) }));
    return ok(
      await updateMemberRole({
        actorId: user.id,
        organizationId: params.orgId,
        memberId: params.memberId,
        role: body.role,
      }),
    );
  },
);

export const DELETE = withAuth<{ orgId: string; memberId: string }>(async ({ user, params }) => {
  await removeMember({ actorId: user.id, organizationId: params.orgId, memberId: params.memberId });
  return ok({ removed: true });
});
