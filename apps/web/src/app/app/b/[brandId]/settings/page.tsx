import Link from "next/link";
import {
  Brain,
  Building2,
  CalendarDays,
  CreditCard,
  Flame,
  IndianRupee,
  Plug,
  Scissors,
  Clapperboard,
  PlaySquare,
  Repeat,
  Rocket,
  Settings as SettingsIcon,
  Swords,
  Users,
  UsersRound,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import { authorizeBrand } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { verticalLabels } from "@/lib/vertical";

export const metadata = { title: "Settings" };

/**
 * Everything that is real, occasionally needed, and not daily work (simplicity pass §2).
 *
 * The sidebar used to carry sixteen destinations. Eleven of them were things an owner touches
 * during setup or once a month — the trend feed, competitor watch, the schedule, connections,
 * billing — and putting them beside "Ideas" implied they were all equally part of her day. None
 * is deleted; they all live here, one click from anywhere, grouped by when someone actually
 * needs them.
 */
interface Entry {
  href: string;
  label: string;
  detail: string;
  icon: LucideIcon;
}

export default async function BrandSettingsPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "brand:read");
  const base = `/app/b/${brandId}`;
  const creator = ctx.brand.mode === "CREATOR";

  const yours: Entry[] = creator
    ? [
        {
          href: `${base}/creator`,
          label: "Creator profile",
          detail: "Your niche, platforms, goals and content pillars.",
          icon: Brain,
        },
      ]
    : [
        {
          href: `${base}/brain`,
          label: "Business profile",
          detail: "What your content knows about your business.",
          icon: Brain,
        },
        {
          href: `${base}/setup`,
          label: verticalLabels(ctx.brand.vertical).setupLabel,
          detail: "Your price list and how customers reach you.",
          icon: Scissors,
        },
      ];

  const running: Entry[] = [
    {
      href: `${base}/calendar`,
      label: "Schedule",
      detail: "What is going out, and when.",
      icon: CalendarDays,
    },
    {
      href: `${base}/integrations`,
      label: "Connections",
      detail: "Which accounts and services are connected.",
      icon: Plug,
    },
    ...(creator
      ? []
      : [
          {
            href: `${base}/revenue`,
            label: "Revenue detail",
            detail: "Every rupee, where it came from and how it was attributed.",
            icon: IndianRupee,
          },
        ]),
  ];

  const explore: Entry[] = [
    {
      href: `${base}/trends`,
      label: "What's worth posting",
      detail: "The trends behind today's ideas.",
      icon: Flame,
    },
    ...(creator
      ? []
      : [
          {
            href: `${base}/competitors`,
            label: "Others in your trade",
            detail: "What similar businesses are posting.",
            icon: Swords,
          },
        ]),
  ];

  /**
   * Brought in with the chatbot work and kept reachable here rather than in the daily list.
   * Each is a real screen; none of them is something an owner needs between clients, and putting
   * six more entries in the sidebar is precisely what the simplicity pass removed. They are
   * grouped honestly as previews, because that is what they currently are.
   */
  const previews: Entry[] = [
    {
      href: `${base}/ai-studio`,
      label: "AI Studio",
      detail: "Generate images and video from a prompt.",
      icon: Wand2,
    },
    {
      href: `${base}/automations`,
      label: "Automations",
      detail: "Fill the content calendar from one brief.",
      icon: Repeat,
    },
    {
      href: `${base}/content`,
      label: "All content",
      detail: "Every draft, scheduled post and published result in one list.",
      icon: PlaySquare,
    },
    {
      href: `${base}/library`,
      label: "Library",
      detail: "Brand assets, offers and reusable templates.",
      icon: Clapperboard,
    },
    ...(creator
      ? []
      : [
          {
            href: `${base}/influencers`,
            label: "UGC creators",
            detail: "Design consistent creators for UGC-style posts.",
            icon: UsersRound,
          },
        ]),
    {
      href: `${base}/warmed-accounts`,
      label: "Warmed accounts",
      detail: "Prepare social accounts before scaling volume.",
      icon: Rocket,
    },
  ];

  const account: Entry[] = [
    {
      href: "/app/brands",
      label: creator ? "Your profiles" : "Your businesses",
      detail: "Switch between them, or add another.",
      icon: Building2,
    },
    { href: "/app/team", label: "Team", detail: "Who else can use this.", icon: Users },
    {
      href: "/app/billing",
      label: "Plan and usage",
      detail: "What your plan includes and what is left this month.",
      icon: CreditCard,
    },
    {
      href: "/app/settings",
      label: "Account",
      detail: "Your name, timezone and data.",
      icon: SettingsIcon,
    },
  ];

  const groups: { title: string; entries: Entry[] }[] = [
    { title: creator ? "Your channel" : "Your business", entries: yours },
    { title: "Running it", entries: running },
    { title: "Explore", entries: explore },
    { title: "Previews", entries: previews },
    { title: "Account", entries: account },
  ];

  return (
    <div>
      <PageHeader title="Settings" description="Everything you do not need every day." />
      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g.title}>
            <h2 className="text-muted-foreground mb-3 text-[11px] font-semibold uppercase tracking-wider">
              {g.title}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {g.entries.map((e) => (
                <Link key={e.href} href={e.href} data-testid={`settings-${e.label}`}>
                  <Card className="hover:border-primary/40 h-full transition-colors">
                    <CardContent className="flex items-start gap-3 p-4">
                      <e.icon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium">{e.label}</p>
                        <p className="text-muted-foreground mt-0.5 text-sm">{e.detail}</p>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
