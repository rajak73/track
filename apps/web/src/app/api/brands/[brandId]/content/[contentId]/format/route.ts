import { z } from "zod";
import { changeFormat } from "@growthos/core";
import { CONTENT_FORMATS } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(req, z.object({ format: z.enum(CONTENT_FORMATS) }));
    const v = await changeFormat(user.id, params.brandId, params.contentId, body.format);
    return ok({ versionId: v.id });
  },
);
