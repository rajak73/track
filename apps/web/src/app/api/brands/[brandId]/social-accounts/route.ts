import { z } from "zod";
import { connectSocialAccount, listSocialAccounts } from "@growthos/core";
import { PLATFORMS } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ user, params }) =>
  ok(await listSocialAccounts(user.id, params.brandId)),
);

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(
    req,
    z.object({ platform: z.enum(PLATFORMS), handle: z.string().min(1).max(60) }),
  );
  const a = await connectSocialAccount(user.id, params.brandId, body);
  return ok(
    { id: a.id, platform: a.platform, handle: a.handle, providerKind: a.providerKind },
    { status: 201 },
  );
});
