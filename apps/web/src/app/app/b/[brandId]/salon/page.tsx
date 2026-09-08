import { redirect } from "next/navigation";
import { getSalonProfile, getSalonReadiness } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { SalonSetup } from "./setup";
import { can } from "@growthos/shared";

export const metadata = { title: "Salon setup" };

/**
 * The salon vertical pack's own setup editor. Non-salon brands are sent to the generic
 * offerings editor at /setup; this route stays so the pilot's links keep working.
 */
export default async function SalonPage({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  const ctx = await requireBrand(user.id, brandId);
  if (ctx.brand.vertical !== "SALON") redirect(`/app/b/${brandId}/setup`);
  const [profile, readiness] = await Promise.all([
    getSalonProfile(user.id, brandId),
    getSalonReadiness(user.id, brandId),
  ]);
  return (
    <div>
      <PageHeader
        eyebrow="Pilot setup"
        title="Salon setup"
        description="Your service menu, prices and booking number drive every recommendation, CTA and rupee we attribute back to a Reel."
      />
      <SalonSetup
        brandId={brandId}
        initial={profile}
        readiness={readiness}
        canEdit={can(ctx.role, "offering:manage")}
        canEditDestination={can(ctx.role, "brand:update")}
      />
    </div>
  );
}
