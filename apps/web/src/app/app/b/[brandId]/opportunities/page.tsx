import { listOpportunities, authorizeBrand } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Blitz } from "./blitz";
import { can } from "@growthos/shared";

export const metadata = { title: "Blitz" };

export default async function OpportunitiesPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "opportunity:read");
  const all = await listOpportunities(user.id, brandId);
  const serial = all.map((o) => ({
    ...o,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    decidedAt: o.decidedAt?.toISOString() ?? null,
    scoreBreakdown: o.scoreBreakdown as Record<string, unknown>,
  }));
  return (
    <div>
      <PageHeader
        title="Blitz"
        description="Swipe through content opportunities created from your brand profile and the current inspiration library. Approve to generate a preview; reject with a reason so tomorrow gets sharper."
      />
      <Blitz brandId={brandId} initial={serial} canDecide={can(ctx.role, "opportunity:decide")} />
    </div>
  );
}
