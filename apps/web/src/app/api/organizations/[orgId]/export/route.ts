import { exportOrganizationData } from "@growthos/core";
import { withAuth } from "@/lib/api";

/**
 * Full business-data export for an organization admin (production activation §47).
 *
 * Downloads as a file rather than rendering inline, and carries no other tenant's data and no
 * provider credentials — the payload lists what was withheld and why.
 */
export const GET = withAuth<{ orgId: string }>(async ({ user, params }) => {
  const dump = await exportOrganizationData(user.id, params.orgId);
  const filename = `growthos-export-${params.orgId}-${new Date().toISOString().slice(0, 10)}.json`;
  return new Response(JSON.stringify(dump, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
});
