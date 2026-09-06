import { z } from "zod";
import { rescheduleContent } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(
      req,
      z.object({ scheduledAt: z.iso.datetime(), timezone: z.string().optional() }),
    );
    const item = await rescheduleContent(
      user.id,
      params.brandId,
      params.contentId,
      new Date(body.scheduledAt),
      body.timezone,
    );
    return ok({ status: item.status, scheduledAt: item.scheduledAt });
  },
);
