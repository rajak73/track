import { z } from "zod";
import { buildExportPackage, markExported, markManuallyPublished } from "@growthos/core";
import { PLATFORMS } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

/** Export package for the manual-upload pilot path (BRD §9). */
export const GET = withAuth<{ brandId: string; contentId: string }>(async ({ user, params }) =>
  ok(await buildExportPackage(user.id, params.brandId, params.contentId)),
);

const schema = z.object({
  action: z.enum(["EXPORTED", "MARK_PUBLISHED"]),
  platform: z.enum(PLATFORMS).default("INSTAGRAM"),
  postUrl: z.string().max(500).optional(),
  publishedAt: z.iso.datetime().optional(),
  externalId: z.string().max(120).optional(),
});

export const POST = withAuth<{ brandId: string; contentId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(req, schema);
    if (body.action === "EXPORTED") {
      const p = await markExported(user.id, params.brandId, params.contentId, body.platform);
      return ok({ publicationId: p.id, status: p.status });
    }
    const p = await markManuallyPublished(user.id, params.brandId, params.contentId, {
      platform: body.platform,
      postUrl: body.postUrl,
      publishedAt: body.publishedAt ? new Date(body.publishedAt) : undefined,
      externalId: body.externalId,
    });
    return ok({ publicationId: p.id, status: p.status, publishedAt: p.publishedAt });
  },
);
