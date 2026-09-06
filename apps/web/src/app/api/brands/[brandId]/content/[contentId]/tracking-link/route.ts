import { createTrackingLink, trackingUrl } from "@growthos/core";
import { createTrackingLinkSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(req, createTrackingLinkSchema);
    const link = await createTrackingLink(user.id, params.brandId, {
      kind: body.kind,
      destinationUrl: body.destinationUrl,
      contentItemId: params.contentId,
      label: body.label,
    });
    return ok({ ...link, url: trackingUrl(link.code) }, { status: 201 });
  },
);
