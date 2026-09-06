import { z } from "zod";
import { prisma } from "@growthos/db";
import { authorizeBrand } from "@growthos/core";
import {
  CREATIVE_VERDICTS,
  NotFoundError,
  SUPPORT_INTENSITIES,
  VERDICT_REASONS,
} from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

/** Creative quality feedback and operator-effort tracking (BRD §24, §25). */
export const POST = withAuth<{ brandId: string; contentId: string }>(
  async ({ req, user, params }) => {
    await authorizeBrand(user.id, params.brandId, "content:update");
    const body = await parseBody(
      req,
      z.object({
        verdict: z.enum(CREATIVE_VERDICTS).optional(),
        reasons: z.array(z.enum(VERDICT_REASONS)).max(8).optional(),
        note: z.string().max(500).optional(),
        supportIntensity: z.enum(SUPPORT_INTENSITIES).optional(),
        supportNote: z.string().max(500).optional(),
      }),
    );
    const item = await prisma.contentItem.findFirst({
      where: { id: params.contentId, brandId: params.brandId },
    });
    if (!item) throw new NotFoundError("Content not found");
    const updated = await prisma.contentItem.update({
      where: { id: params.contentId },
      data: {
        ...(body.verdict
          ? { verdict: body.verdict, verdictAt: new Date(), verdictById: user.id }
          : {}),
        ...(body.reasons ? { verdictReasons: body.reasons } : {}),
        ...(body.note !== undefined ? { verdictNote: body.note } : {}),
        ...(body.supportIntensity ? { supportIntensity: body.supportIntensity } : {}),
        ...(body.supportNote !== undefined ? { supportNote: body.supportNote } : {}),
      },
    });
    return ok({ verdict: updated.verdict, supportIntensity: updated.supportIntensity });
  },
);
