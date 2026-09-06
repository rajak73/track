import { z } from "zod";
import { setFeatureFlag } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth(async ({ req, user }) => {
  const body = await parseBody(
    req,
    z.object({ key: z.string().min(1).max(60), enabled: z.boolean() }),
  );
  return ok(await setFeatureFlag(user.id, body.key, body.enabled));
});
