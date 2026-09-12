import { BarChart3, Plug, Rocket, ShieldCheck } from "lucide-react";
import { requireBrand, requireUser } from "@/lib/session";
import { FastlaneFeaturePage } from "../fastlane-feature";

export const metadata = { title: "Warmed Accounts" };

export default async function WarmedAccountsPage({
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
      eyebrow="Warmed Accounts"
      title="Prepare social accounts before scaling content volume."
      description="Track readiness, connect channels, and avoid sending a new account straight into a high-volume posting routine."
      primaryAction={{ label: "Open connections", href: "integrations", icon: Plug }}
      secondaryAction={{ label: "Review analytics", href: "analytics" }}
      stats={[
        { label: "Warmup window", value: "3-5d", detail: "Build normal usage signals first." },
        {
          label: "Posting ramp",
          value: "1-3x",
          detail: "Increase slowly once distribution appears.",
        },
        { label: "Readiness", value: "Tracked", detail: "Use data before scaling the calendar." },
      ]}
      workflow={[
        {
          title: "Complete the profile",
          body: "Add the right bio, photo, links, and niche signals before posting.",
        },
        {
          title: "Engage like a real user",
          body: "Watch, like, comment, and follow content in the target niche for several days.",
        },
        {
          title: "Start posting slowly",
          body: "Begin with one post daily, then ramp only after early posts receive normal reach.",
        },
        {
          title: "Scale with data",
          body: "Use analytics to identify when the account can support a fuller content calendar.",
        },
      ]}
      panels={[
        {
          title: "Social connections",
          body: "Connect and review platform accounts before scheduling posts.",
          href: "integrations",
          cta: "Open connections",
          icon: Plug,
        },
        {
          title: "Warmup checklist",
          body: "Use the readiness guidance before sending daily content.",
          href: "warmed-accounts",
          cta: "Review checklist",
          icon: ShieldCheck,
        },
        {
          title: "Calendar ramp",
          body: "Schedule gradually, then increase volume when distribution is healthy.",
          href: "calendar",
          cta: "Open calendar",
          icon: Rocket,
        },
        {
          title: "Account performance",
          body: "Watch early views, engagement, clicks, and leads by platform.",
          href: "analytics",
          cta: "Open analytics",
          icon: BarChart3,
        },
      ]}
    />
  );
}
