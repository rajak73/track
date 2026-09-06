import { z } from "zod";
import { curateTrend, getCurationQueue, verifyTrend } from "@growthos/core";
import { PLATFORMS } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth(async ({ user }) => ok(await getCurationQueue(user.id)));

export const POST = withAuth(async ({ req, user }) => {
  const body = await parseBody(
    req,
    z.object({
      title: z.string().min(3).max(200),
      sourceUrl: z.url(),
      sourcePlatform: z.enum(PLATFORMS).default("INSTAGRAM"),
      hook: z.string().max(400).optional(),
      description: z.string().max(2000).optional(),
      format: z.string().max(40).optional(),
      category: z.string().max(40).optional(),
      niche: z.string().max(40).optional(),
      language: z.string().min(2).max(12),
      region: z.string().min(2).max(40),
      city: z.string().max(60).optional(),
      hashtags: z.array(z.string().max(60)).max(20).optional(),
      publishedAt: z.iso.datetime(),
      curationReason: z.string().min(10).max(1000),
      sourceCreator: z.string().max(80).optional(),
      verified: z.boolean().optional(),
      metrics: z
        .object({
          views: z.number().int().min(0).optional(),
          likes: z.number().int().min(0).optional(),
          comments: z.number().int().min(0).optional(),
          shares: z.number().int().min(0).optional(),
          saves: z.number().int().min(0).optional(),
        })
        .optional(),
    }),
  );
  return ok(await curateTrend(user.id, { ...body, publishedAt: new Date(body.publishedAt) }), {
    status: 201,
  });
});

export const PATCH = withAuth(async ({ req, user }) => {
  const body = await parseBody(req, z.object({ trendId: z.string().min(1) }));
  return ok(await verifyTrend(user.id, body.trendId));
});
