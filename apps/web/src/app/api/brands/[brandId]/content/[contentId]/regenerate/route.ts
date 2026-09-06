import { z } from "zod";
import { regeneratePart } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(
      req,
      z.object({ part: z.enum(["hook", "caption", "script", "all"]) }),
    );
    const v = await regeneratePart(user.id, params.brandId, params.contentId, body.part);
    return ok({ id: v.id, version: v.version });
  },
);
