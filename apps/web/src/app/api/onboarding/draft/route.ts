import { z } from "zod";
import { getOrCreateDraft, saveDraft, ONBOARDING_STEPS } from "@growthos/core";
import { BUSINESS_VERTICALS, PRODUCT_MODES } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

/**
 * Onboarding draft (pilot UX §11).
 *
 * Server-side, not localStorage: onboarding must survive a refresh, a closed tab, a logout and a
 * return the next day. The draft belongs to the user because it exists before any organization or
 * brand does.
 */
export const GET = withAuth(async ({ req, user }) =>
  ok(
    await getOrCreateDraft(user.id, {
      // "Add a business" says so explicitly; first-time setup never does.
      startFresh: req.nextUrl.searchParams.get("fresh") === "1",
    }),
  ),
);

const patchSchema = z.object({
  mode: z.enum(PRODUCT_MODES).optional(),
  vertical: z.enum(BUSINESS_VERTICALS).optional(),
  currentStep: z.enum(ONBOARDING_STEPS).optional(),
  // Loose on purpose: which keys exist is the vertical registry's decision, not this route's.
  data: z.record(z.string(), z.string()).optional(),
  completeStep: z.enum(ONBOARDING_STEPS).optional(),
});

export const PATCH = withAuth(async ({ req, user }) => {
  const body = await parseBody(req, patchSchema);
  return ok(await saveDraft(user.id, body));
});
