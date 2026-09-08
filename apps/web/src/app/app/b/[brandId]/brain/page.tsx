import { authorizeBrand, toInput } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { BrainEditor } from "./editor";
import { can } from "@growthos/shared";

export const metadata = { title: "Your business" };

export default async function BrainPage({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "brand:read");
  const brain = ctx.brand.brain ? toInput(ctx.brand.brain) : null;
  const sources =
    (ctx.brand.brain?.sources as
      { type: string; ref: string; extractedAt: string; provider?: string }[] | undefined) ?? [];
  return (
    <div>
      <PageHeader
        title="Your business"
        description="Shared context for every trend score, hook, script, caption and localization. Edit anything — your edits always win over extraction."
      />
      {brain ? (
        <BrainEditor
          brandId={brandId}
          initial={brain}
          completeness={ctx.brand.brain?.completeness ?? 0}
          sources={sources}
          aiSuggestedFields={ctx.brand.brain?.aiSuggestedFields ?? []}
          canEdit={can(ctx.role, "brand:update")}
          aiDisclosureEnabled={ctx.brand.brain?.aiDisclosureEnabled ?? true}
        />
      ) : (
        <p>Brain not initialised.</p>
      )}
    </div>
  );
}
