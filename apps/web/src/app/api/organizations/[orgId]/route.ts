import { z } from "zod";
import { prisma } from "@growthos/db";
import { authorizeOrg } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

export const PATCH = withAuth<{ orgId: string }>(async ({ req, user, params }) => {
  await authorizeOrg(user.id, params.orgId, "org:update");
  const body = await parseBody(
    req,
    z.object({
      name: z.string().min(2).max(80).optional(),
      timezone: z.string().max(60).optional(),
    }),
  );
  const org = await prisma.organization.update({
    where: { id: params.orgId },
    data: body,
    select: { id: true, name: true, timezone: true },
  });
  return ok(org);
});
