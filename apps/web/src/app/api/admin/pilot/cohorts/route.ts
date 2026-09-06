import { z } from "zod";
import { createPilotCohort, listPilotCohorts } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth(async ({ user }) => ok(await listPilotCohorts(user.id)));

export const POST = withAuth(async ({ req, user }) => {
  const body = await parseBody(
    req,
    z.object({
      name: z.string().min(2).max(80),
      city: z.string().max(60).optional(),
      startDate: z.iso.datetime(),
      endDate: z.iso.datetime().optional(),
      targetBusinessCount: z.number().int().min(1).max(200).optional(),
      foundingPriceInr: z.number().int().min(0).max(100000).optional(),
      notes: z.string().max(1000).optional(),
    }),
  );
  return ok(
    await createPilotCohort(user.id, {
      ...body,
      startDate: new Date(body.startDate),
      endDate: body.endDate ? new Date(body.endDate) : undefined,
    }),
    { status: 201 },
  );
});
