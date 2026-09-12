import { CalendarDays, Clock, Film, Image, Repeat, Sparkles } from "lucide-react";
import { requireBrand, requireUser } from "@/lib/session";
import { FastlaneFeaturePage } from "../fastlane-feature";

export const metadata = { title: "Automations" };

export default async function AutomationsPage({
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
      eyebrow="Automations"
      title="Fill the content calendar from one brief."
      description="Create repeatable weekly posting plans from trending formats, brand context, and the formats that are already working."
      primaryAction={{ label: "Open calendar", href: "calendar", icon: CalendarDays }}
      secondaryAction={{ label: "Generate ideas", href: "opportunities" }}
      stats={[
        { label: "Weekly cadence", value: "7d", detail: "Plan a full week of posts at once." },
        { label: "Content modes", value: "4", detail: "Slides, text, demo, and remix formats." },
        { label: "Approval gate", value: "100%", detail: "Nothing publishes before review." },
      ]}
      modelStack={{
        title: "Automation generation stack",
        description:
          "Default creative models used when an automation creates image concepts or video drafts.",
        items: [
          {
            label: "Images",
            model: "Seedream 4.5",
            detail:
              "Used for generated image concepts, product visuals, slideshow frames, and image-first automation drafts.",
            icon: Image,
          },
          {
            label: "Videos",
            model: "Kling 3.0 Standard",
            detail:
              "Used for automated video drafts, image animation, product motion, and short-form creative variants.",
            icon: Film,
          },
        ],
      }}
      workflow={[
        {
          title: "Choose a campaign goal",
          body: "Pick reach, bookings, product demo, or offer push so the engine knows what to optimize.",
        },
        {
          title: "Select format mix",
          body: "Blend trending structures with brand-safe evergreen posts for the week.",
        },
        {
          title: "Generate the queue",
          body: "Turn the plan into draft content items with hooks, captions, and tracked CTAs.",
        },
        {
          title: "Approve and schedule",
          body: "Review each post in Studio, then place it on the calendar for the right platform.",
        },
      ]}
      panels={[
        {
          title: "Calendar planner",
          body: "See the week, scheduled posts, and gaps you still need to fill.",
          href: "calendar",
          cta: "Open planner",
          icon: CalendarDays,
        },
        {
          title: "Generate today's queue",
          body: "Pull the newest high-fit trends into Blitz before building the calendar.",
          href: "opportunities",
          cta: "Start Blitz",
          icon: Sparkles,
        },
        {
          title: "Repeat winners",
          body: "Use analytics to create similar posts from formats that already drove leads.",
          href: "analytics",
          cta: "Review winners",
          icon: Repeat,
        },
        {
          title: "Publishing window",
          body: "Review scheduled times and platform readiness before posting.",
          href: "integrations",
          cta: "Check connections",
          icon: Clock,
        },
      ]}
    />
  );
}
