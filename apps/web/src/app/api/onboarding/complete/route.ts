import { z } from "zod";
import { completeOnboarding } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

/**
 * Turns a finished draft into a real organization, brand and profile.
 *
 * Idempotent by draft: the previous flow created the brand and then extracted the brain in two
 * unguarded steps, so a failure between them left an orphan brand and the retry button quietly
 * made a second one.
 */
const schema = z.object({
  offerings: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        category: z.string().max(60).optional(),
        priceMin: z.number().min(0).max(10_000_000).nullable().optional(),
        priceMax: z.number().min(0).max(10_000_000).nullable().optional(),
      }),
    )
    .max(100)
    .optional(),
});

export const POST = withAuth(async ({ req, user }) => {
  const body = await parseBody(req, schema);
  return ok(await completeOnboarding(user.id, body.offerings ?? []));
});
