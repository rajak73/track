import { redirect } from "next/navigation";
import { getBusinessProfile, profileReadiness } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { verticalLabels } from "@/lib/vertical";
import { OfferingsEditor } from "./offerings-editor";
import { can } from "@growthos/shared";

export const metadata = { title: "Business setup" };

/**
 * Vertical-aware setup.
 *
 * A vertical pack may ship its own richer editor; the salon pilot has one and keeps it.
 * Every other vertical gets the generic offerings editor, which is the only thing core
 * actually needs: what you sell, for how much, and where customers land.
 */
export default async function SetupPage({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  const ctx = await requireBrand(user.id, brandId);
  const profile = await getBusinessProfile(brandId);
  if (profile.vertical.key === "SALON") redirect(`/app/b/${brandId}/salon`);
  const labels = verticalLabels(profile.vertical.key);
  const readiness = profileReadiness(profile);
  return (
    <div>
      <PageHeader
        eyebrow={profile.vertical.label}
        title={labels.setupLabel}
        description={`Your ${labels.offerings.toLowerCase()}, prices and tracked destination drive every recommendation, CTA and rupee we attribute back to a post.`}
      />
      <OfferingsEditor
        brandId={brandId}
        labels={labels}
        initial={profile.offerings.map((o) => ({
          name: o.name,
          description: o.description,
          category: o.category,
          priceMin: o.priceMin,
          priceMax: o.priceMax,
          durationMin: o.durationMin,
          popular: o.popular,
        }))}
        categories={profile.vertical.offeringCategories}
        examples={profile.vertical.exampleOfferings}
        readiness={readiness}
        canEdit={can(ctx.role, "offering:manage")}
      />
    </div>
  );
}
