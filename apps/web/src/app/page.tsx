import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Languages,
  MessageCircle,
  Sparkles,
  TrendingUp,
  Wand2,
  IndianRupee,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/session";
import { isDemoMode } from "@growthos/core";

const LOOP = [
  "Discover",
  "Understand",
  "Recommend",
  "Approve",
  "Generate",
  "Localize",
  "Publish",
  "Track",
  "Attribute",
  "Learn",
];

const FEATURES = [
  {
    icon: TrendingUp,
    title: "India-first trend intelligence",
    body: "Transparent trend scores across velocity, freshness, niche fit, regional relevance, commercial intent and saturation — scored for your city, language and business type, not a generic global feed.",
  },
  {
    icon: Sparkles,
    title: "Swipe-to-approve content ideas",
    body: "Every morning the engine proposes ready-to-shoot opportunities with the hook, concept, format and CTA. Approve, reject with a reason, or edit — the recommender learns from every swipe.",
  },
  {
    icon: Wand2,
    title: "Cheapest creative that works",
    body: "A creative router prefers your assets, templates and deterministic rendering before any generative video. Cheap preview first, expensive render only after approval.",
  },
  {
    icon: Languages,
    title: "Localization, not translation",
    body: "English, Hindi and Hinglish in V1 with cultural adaptation, ₹ pricing, local CTAs and WhatsApp-first behaviour. Tamil, Telugu, Bengali, Marathi and more are a flag flip away.",
  },
  {
    icon: MessageCircle,
    title: "WhatsApp approvals",
    body: "“5 trends are rising for your business in Hyderabad today. I prepared 4 ideas.” Owners approve from WhatsApp without opening a dashboard.",
  },
  {
    icon: IndianRupee,
    title: "Revenue attribution",
    body: "Tracking links, WhatsApp click links, lead forms and webhooks connect every post to leads, conversions and rupees — first-touch and last-touch, multi-touch ready.",
  },
  {
    icon: BarChart3,
    title: "North-star analytics",
    body: "Approval rate, approved→published rate, leads per post, revenue per post and content ROI — not vanity AI generation counts.",
  },
  {
    icon: ShieldCheck,
    title: "Built for agencies",
    body: "Organizations → workspaces → brands → accounts with central permissions, credit ledger, cost observability and an admin panel.",
  },
];

export default async function LandingPage() {
  const user = await getSessionUser();
  const demo = isDemoMode();
  return (
    <main className="bg-background min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="bg-primary text-primary-foreground flex h-8 w-8 items-center justify-center rounded-lg">
            G
          </span>
          GrowthOS
        </Link>
        <nav className="flex items-center gap-2">
          {user ? (
            <Button asChild>
              <Link href="/app">
                Open app <ArrowRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost">
                <Link href="/login">Log in</Link>
              </Button>
              <Button asChild>
                <Link href="/signup">Start free</Link>
              </Button>
            </>
          )}
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-6 pb-16 pt-12 md:pt-20">
        <div className="max-w-3xl">
          <div className="bg-card text-muted-foreground mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> India Social Growth OS · V1
          </div>
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight md:text-6xl">
            Tell a business what to post today. Then prove it made money.
          </h1>
          <p className="text-muted-foreground mt-5 max-w-2xl text-lg">
            GrowthOS discovers Indian trends, recommends content for your brand, generates and
            localizes it, publishes it, and attributes every lead and rupee back to the post that
            earned it.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <Link href={user ? "/app" : "/signup"}>
                {user ? "Go to dashboard" : "Create your Brand Brain"} <ArrowRight />
              </Link>
            </Button>
            {demo && !user ? (
              <Button asChild size="lg" variant="outline">
                <Link href="/login?demo=1">Explore the demo agency</Link>
              </Button>
            ) : null}
          </div>
        </div>
        <div className="mt-14 overflow-x-auto">
          <ol className="flex min-w-max items-center gap-2 text-sm">
            {LOOP.map((step, i) => (
              <li key={step} className="flex items-center gap-2">
                <span className="bg-card rounded-lg border px-3 py-1.5 font-medium shadow-sm">
                  {step}
                </span>
                {i < LOOP.length - 1 ? (
                  <ArrowRight className="text-muted-foreground size-3.5" />
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-card/60 border-t">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 py-16 md:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="bg-card rounded-xl border p-5">
              <f.icon className="text-primary size-5" />
              <h3 className="mt-3 font-semibold">{f.title}</h3>
              <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-8 md:grid-cols-3">
          {[
            [
              "Content approval rate",
              "How many of the engine's ideas your team actually wants to make.",
            ],
            [
              "Leads per published post",
              "The number your business cares about — tracked through WhatsApp, your store or a lead form.",
            ],
            ["Content ROI", "Revenue attributed to content vs the credits spent generating it."],
          ].map(([t, d]) => (
            <div key={t}>
              <div className="text-primary text-xs font-semibold uppercase tracking-wider">
                North-star metric
              </div>
              <h3 className="mt-2 text-xl font-semibold">{t}</h3>
              <p className="text-muted-foreground mt-1 text-sm">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t">
        <div className="text-muted-foreground mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-8 text-xs sm:flex-row">
          <span>
            © {new Date().getFullYear()} GrowthOS. Built for Indian businesses — salons, restaurants
            and startups across India.
          </span>
          <span>
            AI-generated content is labelled. Face and voice cloning require recorded consent.
          </span>
        </div>
      </footer>
    </main>
  );
}
