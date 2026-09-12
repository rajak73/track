import { Clapperboard, FileText, Image, LayoutTemplate } from "lucide-react";
import { requireBrand, requireUser } from "@/lib/session";
import { FastlaneFeaturePage } from "../fastlane-feature";

export const metadata = { title: "Library" };

export default async function LibraryPage({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);

  return (
    <FastlaneFeaturePage
      brandId={brandId}
      eyebrow="Library"
      title="Keep brand assets, offers, services, and reusable templates together."
      description="The library gives the creation engine the raw material it needs to make content that looks and sounds like the business."
      primaryAction={{ label: "Open setup", href: "setup", icon: Clapperboard }}
      secondaryAction={{ label: "Teach brand brain", href: "brain" }}
      stats={[
        { label: "Assets", value: "Ready", detail: "Product images, demos, and service proof." },
        {
          label: "Templates",
          value: "Reusable",
          detail: "Repeat winning structures with new hooks.",
        },
        { label: "Offers", value: "Live", detail: "Keep services, prices, and CTAs in sync." },
      ]}
      workflow={[
        {
          title: "Add product proof",
          body: "Upload the photos, videos, before-and-afters, or demos that make posts credible.",
        },
        {
          title: "Define offers",
          body: "Keep services, packages, prices, and destinations current for accurate CTAs.",
        },
        {
          title: "Reuse winners",
          body: "Save formats that worked so new posts start from proven structures.",
        },
        {
          title: "Feed the studio",
          body: "Studio can pull assets and offers directly from the library during generation.",
        },
      ]}
      panels={[
        {
          title: "Business setup",
          body: "Manage the services, packages, and customer-facing details used in content.",
          href: "setup",
          cta: "Open setup",
          icon: FileText,
        },
        {
          title: "Brand brain",
          body: "Store positioning, audience, voice, proof, and safety rules.",
          href: "brain",
          cta: "Edit context",
          icon: LayoutTemplate,
        },
        {
          title: "Studio assets",
          body: "Use saved materials when building scripts, slideshows, and demos.",
          href: "studio",
          cta: "Create with assets",
          icon: Image,
        },
        {
          title: "Trend library",
          body: "Find structures worth saving as reusable inspiration.",
          href: "trends",
          cta: "Browse trends",
          icon: Clapperboard,
        },
      ]}
    />
  );
}
