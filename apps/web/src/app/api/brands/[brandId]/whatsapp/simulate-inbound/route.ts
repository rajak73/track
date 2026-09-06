import { z } from "zod";
import { prisma } from "@growthos/db";
import { authorizeBrand, handleInboundWhatsApp, isDemoMode } from "@growthos/core";
import { ForbiddenError, randomCode } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

/** Demo helper: simulates an owner's WhatsApp reply hitting the inbound webhook. */
export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const ctx = await authorizeBrand(user.id, params.brandId, "integration:manage");
  if (!isDemoMode()) throw new ForbiddenError("Only available in demo mode");
  const body = await parseBody(req, z.object({ text: z.string().min(1).max(200) }));
  const from = ctx.brand.brain?.whatsappLink?.replace(/\D/g, "") || "919999999999";
  await prisma.whatsAppMessage.findFirst({ where: { brandId: params.brandId } });
  const results = await handleInboundWhatsApp({
    from,
    to: "mock-business",
    text: body.text,
    id: `wamid.sim.${randomCode(8)}`,
  });
  return ok(results);
});
