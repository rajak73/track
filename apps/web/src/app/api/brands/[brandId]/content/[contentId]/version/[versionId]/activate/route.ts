import { setCurrentVersion } from "@growthos/core";
import { ok, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string; versionId: string }>(
  async ({ user, params }) => {
    const item = await setCurrentVersion(
      user.id,
      params.brandId,
      params.contentId,
      params.versionId,
    );
    return ok({ id: item.id, currentVersionId: item.currentVersionId, status: item.status });
  },
);
