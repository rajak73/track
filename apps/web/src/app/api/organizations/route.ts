import { createOrganization, listUserOrganizations } from "@growthos/core";
import { createOrganizationSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth(async ({ user }) => ok(await listUserOrganizations(user.id)));

export const POST = withAuth(async ({ req, user }) => {
  const body = await parseBody(req, createOrganizationSchema);
  const { org } = await createOrganization({
    userId: user.id,
    name: body.name,
    type: body.type,
    timezone: body.timezone,
  });
  return ok({ id: org.id, name: org.name, type: org.type }, { status: 201 });
});
