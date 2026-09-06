import { prisma } from "@growthos/db";
import { authorizeOrg, inviteMember } from "@growthos/core";
import { inviteMemberSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth<{ orgId: string }>(async ({ user, params }) => {
  await authorizeOrg(user.id, params.orgId, "members:read");
  return ok(
    await prisma.organizationMember.findMany({
      where: { organizationId: params.orgId },
      include: { user: { select: { id: true, name: true, email: true, image: true } } },
    }),
  );
});

export const POST = withAuth<{ orgId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, inviteMemberSchema);
  const r = await inviteMember({
    actorId: user.id,
    organizationId: params.orgId,
    email: body.email,
    role: body.role,
  });
  return ok({ joined: r.joined, invitationId: r.invitation?.id ?? null }, { status: 201 });
});
