import { z } from "zod";
import {
  enrollBrandInPilot,
  markManualOnboardingStep,
  updatePilotMembership,
} from "@growthos/core";
import { SUPPORT_INTENSITIES, ONBOARDING_STATES } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth(async ({ req, user }) => {
  const body = await parseBody(
    req,
    z.object({
      cohortId: z.string().min(1),
      brandId: z.string().min(1),
      priceInr: z.number().int().min(0).max(100000).optional(),
      manualSupportLevel: z.enum(SUPPORT_INTENSITIES).optional(),
      notes: z.string().max(1000).optional(),
    }),
  );
  return ok(await enrollBrandInPilot(user.id, body), { status: 201 });
});

export const PATCH = withAuth(async ({ req, user }) => {
  const body = await parseBody(
    req,
    z.object({
      brandId: z.string().min(1),
      onboardingState: z.enum(ONBOARDING_STATES).optional(),
      nextFollowUpAt: z.iso.datetime().nullable().optional(),
      notes: z.string().max(1000).optional(),
      markManualStep: z.string().max(40).optional(),
    }),
  );
  if (body.markManualStep)
    return ok(await markManualOnboardingStep(user.id, body.brandId, body.markManualStep));
  return ok(
    await updatePilotMembership(user.id, body.brandId, {
      onboardingState: body.onboardingState,
      nextFollowUpAt:
        body.nextFollowUpAt === undefined
          ? undefined
          : body.nextFollowUpAt
            ? new Date(body.nextFollowUpAt)
            : null,
      notes: body.notes,
    }),
  );
});
