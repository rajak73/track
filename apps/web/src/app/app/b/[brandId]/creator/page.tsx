import { notFound } from "next/navigation";
import {
  authorizeBrand,
  getCreatorProfile,
  getCreatorReadiness,
  listContentPillars,
} from "@growthos/core";
import { can } from "@growthos/shared";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { CreatorProfileEditor } from "./editor";

export const metadata = { title: "Creator profile" };

export default async function CreatorProfilePage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "brand:read");
  // A business workspace has no creator profile; sending them here would show an editor for
  // fields their account does not have.
  if (ctx.brand.mode !== "CREATOR") notFound();

  const [profile, pillars, readiness] = await Promise.all([
    getCreatorProfile(brandId),
    listContentPillars(brandId),
    getCreatorReadiness(brandId),
  ]);
  if (!profile) notFound();

  return (
    <div>
      <PageHeader
        title="Creator profile"
        description="What GrowthOS knows about your channel. Every idea you get is built from this."
      />
      <CreatorProfileEditor
        brandId={brandId}
        profile={profile}
        pillars={pillars}
        readiness={readiness}
        canEditProfile={can(ctx.role, "brand:update")}
        canEditPillars={can(ctx.role, "pillar:manage")}
      />
    </div>
  );
}
