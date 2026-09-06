import { updateVersion } from "@growthos/core";
import { updateVersionSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const PATCH = withAuth<{ brandId: string; contentId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(req, updateVersionSchema);
    const v = await updateVersion(user.id, params.brandId, params.contentId, body);
    return ok({ id: v.id, version: v.version });
  },
);
