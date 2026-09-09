import type { Metadata } from "next";
import Link from "next/link";
import { Check, Film, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/session";
import { SiteHeader, SiteFooter } from "@/components/site/chrome";
import { ClosingCta, Section, SectionHeading } from "@/components/site/sections";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "GrowthOS is taking its first salons as a founding pilot. Finished content and premium AI video are counted separately, so you always know what a reel will use.",
};

/**
 * Pricing, before the plans exist (§20).
 *
 * The plan shape is a founder decision that has not been made — and inventing numbers here would
 * commit the product to allowances the cost model says are not sustainable. So this page sells the
 * founding pilot and explains the two things a plan will meter, which is true today and will still
 * be true when the numbers are set.
 */
export default async function PricingPage() {
  const signedIn = Boolean(await getSessionUser());
  return (
    <div className="bg-background min-h-screen">
      <SiteHeader signedIn={signedIn} />
      <main>
        <Section>
          <SectionHeading
            eyebrow="Pricing"
            title="Founding pilot"
            body="GrowthOS is working with its first salons directly. Pricing is agreed with each of them while we learn what the product is genuinely worth — so there is no plan table here yet, because we would rather have none than a made-up one."
            center
          />

          <div className="mx-auto mt-10 max-w-2xl">
            <div className="bg-card ring-primary/20 rounded-2xl border p-8 ring-1">
              <div className="text-primary text-xs font-semibold uppercase tracking-wider">
                Founding pilot · limited
              </div>
              <h3 className="mt-2 text-2xl font-semibold tracking-tight">
                Work with us on the first version
              </h3>
              <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
                You get the whole product and direct support while it is being shaped around real
                salons. We get to watch what actually happens — which is worth more to us right now
                than a subscription.
              </p>
              <ul className="mt-6 space-y-2.5 text-sm">
                {[
                  "Content ideas for your business, every week",
                  "Reels built from your own photos and services",
                  "English, Hindi and Hinglish",
                  "Tracked WhatsApp links and booking references",
                  "Attributed revenue, per post",
                  "Setup and support directly from us",
                ].map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <Check className="text-primary mt-0.5 size-4 shrink-0" />
                    {t}
                  </li>
                ))}
              </ul>
              <Button asChild size="lg" className="mt-7 w-full sm:w-auto">
                <Link href={signedIn ? "/app" : "/signup"}>
                  {signedIn ? "Open GrowthOS" : "Join the pilot"}
                </Link>
              </Button>
            </div>
          </div>
        </Section>

        <Section className="border-border/60 bg-muted/40 border-t">
          <SectionHeading
            eyebrow="How it will be counted"
            title="Two things, counted separately"
            body="When plans do arrive, they will meter these two independently — because they cost very different amounts to produce, and bundling them into one number is how a plan ends up promising more than it can deliver."
          />
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            <div className="bg-background rounded-2xl border p-6">
              <Film className="text-primary size-5" />
              <h3 className="mt-3.5 font-semibold">Finished content</h3>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                Reels, carousels and posts made from your own photos and videos, with your services
                and prices. This is most of what you post, and it is the inexpensive part.
              </p>
            </div>
            <div className="bg-background rounded-2xl border p-6">
              <Sparkles className="text-primary size-5" />
              <h3 className="mt-3.5 font-semibold">Premium AI video</h3>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                A few seconds of generated footage, used where it genuinely helps — usually the
                opening hook. It is counted in seconds because it is the expensive part, and you are
                shown how many a reel will use before it is made.
              </p>
            </div>
          </div>
          <p className="text-muted-foreground mt-6 max-w-3xl text-sm leading-relaxed">
            Most GrowthOS reels use your real business photos and videos. Premium AI video is used
            only where it adds something. That is why you will never see &ldquo;unlimited AI
            video&rdquo; here — it is not a promise anyone can keep honestly.
          </p>
        </Section>

        <Section className="border-t">
          <div className="mx-auto max-w-2xl text-center">
            <div className="flex items-center justify-center gap-2">
              <span className="text-primary text-xs font-semibold uppercase tracking-wider">
                For creators
              </span>
              <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                Beta
              </span>
            </div>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">
              Creator plans are being shaped the same way
            </h2>
            {/* The entitlements exist in the product; the rupee figures are a working hypothesis
                awaiting a founder decision. Publishing a number we might halve next month would
                be the one thing on this page a visitor could hold against us. */}
            <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
              A free tier to try it with your own footage, and paid tiers that raise how much
              finished content and how many premium AI seconds you get each month — metered
              separately, for the same reason as above. The allowances are built; the prices are not
              settled, so they are not on this page yet.
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link href="/for-creators">See what Creator Mode does</Link>
            </Button>
          </div>
        </Section>

        <ClosingCta signedIn={signedIn} />
      </main>
      <SiteFooter />
    </div>
  );
}
