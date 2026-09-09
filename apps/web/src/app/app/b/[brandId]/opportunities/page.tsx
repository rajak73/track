import { listOpportunities, authorizeBrand } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Blitz } from "./blitz";
import { can } from "@growthos/shared";

export const metadata = { title: "Ideas" };

export default async function OpportunitiesPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "opportunity:read");
  const isCreator = ctx.brand.mode === "CREATOR";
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
        title="Ideas for you"
        description={
          isCreator
            ? "Ideas built from what is rising in your niche and the pillars you post under. Approve the ones that sound like you; rejecting teaches us just as much."
            : "Swipe through today's content opportunities. Approve to generate a cheap preview; reject with a reason so the recommender learns."
        }
      />
      <Blitz brandId={brandId} initial={serial} canDecide={can(ctx.role, "opportunity:decide")} />
    </div>
  );
}
