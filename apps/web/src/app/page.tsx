import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/session";
import { isDemoMode } from "@growthos/core";
import { SiteHeader, SiteFooter } from "@/components/site/chrome";
import { LoopVisual } from "@/components/site/loop-visual";
import {
  ClosingCta,
  Differentiation,
  Faq,
  Outcomes,
  ProductLoop,
  SalonJourney,
  Section,
  Trust,
  UseCases,
} from "@/components/site/sections";

export default async function LandingPage() {
  const user = await getSessionUser();
  const signedIn = Boolean(user);
  const demo = isDemoMode();

  return (
    <div className="bg-background min-h-screen">
      <SiteHeader signedIn={signedIn} />
      <main>
        <Section className="!py-0">
          <div className="grid items-center gap-10 py-12 sm:py-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:py-16">
            <div>
              <div className="text-muted-foreground bg-card inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                New: remix trends into a full content calendar
              </div>

              <h1 className="mt-5 text-pretty text-[2.6rem] font-semibold leading-[1.05] tracking-tight sm:text-6xl">
                Turn trends into posts.
                <br />
                Schedule the whole week.
              </h1>

              <p className="text-muted-foreground mt-5 max-w-xl text-pretty text-lg leading-relaxed">
                GrowthOS learns your product, finds proven short-form formats, creates brand-safe
                reels and captions, fills your calendar, and traces enquiries, bookings and revenue
                back to the content that drove them.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild size="lg">
                  <Link href={signedIn ? "/app" : "/signup"}>
                    {signedIn ? "Open GrowthOS" : "Get content for free"} <ArrowRight />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/how-it-works">See the workflow</Link>
                </Button>
              </div>

              {demo && !signedIn ? (
                <p className="text-muted-foreground mt-4 text-sm">
                  Or{" "}
                  <Link href="/login?demo=1" className="text-foreground font-medium underline">
                    look around a demo salon
                  </Link>{" "}
                  first — no signup.
                </p>
              ) : null}
            </div>

            <LoopVisual />
          </div>
        </Section>

        <ProductLoop />
        <Differentiation />
        <Outcomes />
        <UseCases />
        <SalonJourney />
        <Trust />
        <Faq />
        <ClosingCta signedIn={signedIn} />
      </main>
      <SiteFooter />
    </div>
  );
}
