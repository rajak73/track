import { scheduleContent } from "@growthos/core";
import { scheduleSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(req, scheduleSchema);
    const r = await scheduleContent(user.id, params.brandId, params.contentId, {
      scheduledAt: new Date(body.scheduledAt),
      timezone: body.timezone,
      socialAccountIds: body.socialAccountIds,
    });
    return ok({
      status: r.item.status,
      scheduledAt: r.item.scheduledAt,
      publications: r.publications.map((p) => ({
        id: p.id,
        platform: p.platform,
        status: p.status,
      })),
    });
  },
);
