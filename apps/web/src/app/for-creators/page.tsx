import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Clapperboard,
  Download,
  Flame,
  Layers,
  LineChart,
  PenLine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/session";
import { SiteHeader, SiteFooter } from "@/components/site/chrome";
import { ClosingCta, Section, SectionHeading } from "@/components/site/sections";

export const metadata: Metadata = {
  title: "For creators",
  description:
    "GrowthOS finds what is rising in your niche, turns it into ideas that fit your pillars, builds Reels from your own footage, and learns from what your audience actually watched.",
};

/**
 * The creator case (§33, §34).
 *
 * Every claim on this page is one the product can currently keep. Notably absent: automatic
 * publishing to Instagram, which is not built and is not claimed; brand deals, which are not a
 * product; and any promise about income, which GrowthOS has no way to deliver and no business
 * implying.
 *
 * The Beta chip is not decoration. Creator Mode works end to end and has not been through a real
 * pilot, and someone deciding whether to trust it with their channel is entitled to know that
 * before they sign up rather than after.
 */

const STEPS = [
  {
    icon: Flame,
    title: "Find what is rising in your niche",
    body: "Trends are scored against your niche, your pillars and your language — not a global list of whatever is loud today.",
  },
  {
    icon: PenLine,
    title: "Get ideas that sound like you",
    body: "Each idea comes with a hook, a format, the pillar it belongs to and one plain sentence about why it is being suggested. Approve, edit or reject; rejecting teaches us as much as approving.",
  },
  {
    icon: Layers,
    title: "See the whole Reel before it is made",
    body: "Six segments, each one showing whether it comes from your footage, a template or generated video — and exactly how many premium AI seconds it will use.",
  },
  {
    icon: Clapperboard,
    title: "Build it from what you already have",
    body: "Your own footage first, templates second, generated video only where it earns its place. That order is the difference between a Reel that costs a few rupees and one that costs a hundred.",
  },
  {
    icon: Download,
    title: "Export and post it yourself",
    body: "Download the Reel, copy the caption and the title, post it from your own account, and mark it published here. No account connection required.",
  },
  {
    icon: LineChart,
    title: "Record what happened, and learn from it",
    body: "Add the views, likes and followers from your app. They are stored as your numbers, never dressed up as platform-reported ones — and once there are enough, recommendations start following your results instead of your niche's averages.",
  },
];

const HONEST = [
  {
    q: "Does it post to Instagram for me?",
    a: "No. GrowthOS is export-first: you download the Reel and post it yourself. Automatic publishing needs Meta's review, which we have not been through, and we would rather say so than imply otherwise.",
  },
  {
    q: "Where do the numbers come from?",
    a: "From you, for now. You read them off your own app and enter them, and every figure is labelled as entered by you. Nothing in GrowthOS will ever show a number you typed as though Instagram or YouTube reported it.",
  },
  {
    q: "Does it copy other creators?",
    a: "No. It learns the pattern — the format, the hook type, the pacing — and writes an original execution for your niche. It will not reproduce someone else's video, script, voice or captions.",
  },
  {
    q: "Will it get me brand deals?",
    a: "No, and nothing here is built for that. GrowthOS helps you decide what to post and see what it did for your audience. Anyone promising sponsorships from a content tool is selling you something else.",
  },
];

export default async function ForCreatorsPage() {
  const signedIn = Boolean(await getSessionUser());
  return (
    <div className="bg-background min-h-screen">
      <SiteHeader signedIn={signedIn} />
      <main>
        <Section>
          <div className="mx-auto max-w-3xl text-center">
            <div className="flex items-center justify-center gap-2">
              <span className="text-primary text-xs font-semibold uppercase tracking-wider">
                For creators
              </span>
              <span
                className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                data-testid="creator-beta-badge"
              >
                Beta
              </span>
            </div>
            <h1 className="mt-4 text-pretty text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
              Know what to post.
              <br />
              Grow your audience.
            </h1>
            <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-pretty text-lg leading-relaxed">
              GrowthOS works out what is worth making this week for your niche, builds it from
              footage you already have, and keeps a record of what your audience actually responded
              to — so the next idea is better than the last.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg">
                <Link href="/signup">
                  Start as a creator <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/how-it-works">How it works</Link>
              </Button>
            </div>
            <p className="text-muted-foreground mt-4 text-xs">
              Creator Mode is in beta: it works end to end, and it has not yet been through a real
              creator pilot.
            </p>
          </div>
        </Section>

        <Section className="border-t">
          <SectionHeading
            eyebrow="The loop"
            title="What actually happens"
            body="Six steps, and you stay in control of every one of them."
            center
          />
          <div className="mx-auto mt-10 grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={s.title} className="bg-card rounded-2xl border p-6">
                <div className="flex items-center gap-2">
                  <s.icon className="text-primary size-5" />
                  {/* The numbering is real: these happen in this order, and step six feeds
                      step one. It is not decoration. */}
                  <span className="text-muted-foreground text-xs font-semibold tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="mt-3 font-semibold tracking-tight">{s.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{s.body}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section className="border-t">
          <SectionHeading
            eyebrow="Two meters, not one"
            title="A finished Reel and an AI second are not the same thing"
            body="A Reel cut from your own footage costs a few rupees. One second of generated video costs roughly eleven times that. GrowthOS counts them separately, shows you the count before you render, and never offers unlimited generated video — because nobody can."
            center
          />
        </Section>

        <Section className="border-t">
          <SectionHeading eyebrow="Straight answers" title="What it does not do" center />
          <div className="mx-auto mt-10 grid max-w-3xl gap-4">
            {HONEST.map((h) => (
              <div key={h.q} className="bg-card rounded-2xl border p-6">
                <h3 className="font-semibold tracking-tight">{h.q}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{h.a}</p>
              </div>
            ))}
          </div>
        </Section>

        <ClosingCta signedIn={signedIn} />
      </main>
      <SiteFooter />
    </div>
  );
}
