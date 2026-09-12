import { BarChart3, CalendarDays, PlaySquare, Sparkles } from "lucide-react";
import { requireBrand, requireUser } from "@/lib/session";
import { FastlaneFeaturePage } from "../fastlane-feature";

export const metadata = { title: "Content" };

export default async function ContentPage({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);

  return (
    <FastlaneFeaturePage
      brandId={brandId}
      eyebrow="Content"
      title="Manage every draft, scheduled post, and published result."
      description="Move content from idea to preview, approval, schedule, publication, and performance review."
      primaryAction={{ label: "Open content", href: "studio", icon: PlaySquare }}
      secondaryAction={{ label: "Create new ideas", href: "opportunities" }}
      stats={[
        { label: "Pipeline", value: "5", detail: "Idea, preview, approval, schedule, results." },
        { label: "Tracked CTAs", value: "On", detail: "Every post can carry measurable links." },
        {
          label: "Edits",
          value: "Fast",
          detail: "Change scripts, captions, and schedules in place.",
        },
      ]}
      workflow={[
        {
          title: "Approve an idea",
          body: "Use Blitz to select a high-fit concept and generate a low-cost preview.",
        },
        {
          title: "Edit in Studio",
          body: "Adjust the script, creative direction, language, CTA, and tracked destination.",
        },
        {
          title: "Schedule or export",
          body: "Place content on the calendar or download it for manual posting.",
        },
        {
          title: "Read the result",
          body: "Track views, clicks, leads, bookings, and revenue back to the post.",
        },
      ]}
      panels={[
        {
          title: "Studio queue",
          body: "Find drafts, generated previews, and posts waiting for review.",
          href: "studio",
          cta: "Open queue",
          icon: PlaySquare,
        },
        {
          title: "Blitz approvals",
          body: "Swipe through current opportunities and approve the best ones.",
          href: "opportunities",
          cta: "Review ideas",
          icon: Sparkles,
        },
        {
          title: "Publishing calendar",
          body: "See when each approved piece is planned to go live.",
          href: "calendar",
          cta: "Open calendar",
          icon: CalendarDays,
        },
        {
          title: "Results view",
          body: "Use performance data to decide what to create again.",
          href: "analytics",
          cta: "Open analytics",
          icon: BarChart3,
        },
      ]}
    />
  );
}
