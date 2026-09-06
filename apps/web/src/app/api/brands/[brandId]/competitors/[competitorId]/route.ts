import { removeCompetitor } from "@growthos/core";
import { ok, withAuth } from "@/lib/api";

export const DELETE = withAuth<{ brandId: string; competitorId: string }>(
  async ({ user, params }) => {
    await removeCompetitor(user.id, params.brandId, params.competitorId);
    return ok({ removed: true });
  },
);
