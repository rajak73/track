import { z } from "zod";
import { prisma } from "@growthos/db";
import { ok, parseBody, withAuth } from "@/lib/api";
import { getWorkspaceContext } from "@/lib/session";

export const GET = withAuth(async ({ user }) =>
  ok({ user, ...(await getWorkspaceContext(user.id)) }),
);

export const PATCH = withAuth(async ({ req, user }) => {
  const body = await parseBody(req, z.object({ name: z.string().min(1).max(80) }));
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { name: body.name },
    select: { id: true, name: true, email: true },
  });
  return ok(updated);
});
