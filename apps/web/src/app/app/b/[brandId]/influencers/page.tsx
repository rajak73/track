import { BadgeCheck, Brain, Camera, UsersRound } from "lucide-react";
import { requireBrand, requireUser } from "@/lib/session";
import { FastlaneFeaturePage } from "../fastlane-feature";

export const metadata = { title: "Influencers" };

export default async function InfluencersPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);

  return (
    <FastlaneFeaturePage
      brandId={brandId}
      eyebrow="Influencers"
      title="Design consistent creators for UGC-style short-form posts."
      description="Define the face, voice, niche, and creative boundaries for repeatable creator-led content."
      primaryAction={{ label: "Open brand profile", href: "brain", icon: UsersRound }}
      secondaryAction={{ label: "Create in Studio", href: "studio" }}
      stats={[
        {
          label: "Creator slots",
          value: "3",
          detail: "Use different personas for different angles.",
        },
        { label: "Brand safety", value: "On", detail: "Creator rules come from your profile." },
        { label: "Reusable tone", value: "Saved", detail: "Keep the same style across posts." },
      ]}
      workflow={[
        {
          title: "Define the persona",
          body: "Choose the customer archetype, creator style, language, and type of delivery.",
        },
        {
          title: "Set the guardrails",
          body: "Add what the creator can claim, avoid, and how direct the pitch should be.",
        },
        {
          title: "Pair with a format",
          body: "Use the persona in hook-and-demo, wall-of-text, or UGC-style storytelling.",
        },
        {
          title: "Measure fit",
          body: "Compare creator-led posts against slideshows and demos inside analytics.",
        },
      ]}
      panels={[
        {
          title: "Brand brain",
          body: "Store the tone, offers, claims, and boundaries that guide generated creators.",
          href: "brain",
          cta: "Edit profile",
          icon: Brain,
        },
        {
          title: "Creator media",
          body: "Use your own clips or product media to anchor avatar-led content.",
          href: "library",
          cta: "Open library",
          icon: Camera,
        },
        {
          title: "Studio scripts",
          body: "Create scripts that use a creator intro and product demo sequence.",
          href: "studio",
          cta: "Create script",
          icon: UsersRound,
        },
        {
          title: "Claim safety",
          body: "Review proof and wording before any creator post is exported.",
          href: "brain",
          cta: "Review rules",
          icon: BadgeCheck,
        },
      ]}
    />
  );
}
