import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/session";
import { isDemoMode } from "@growthos/core";
import { SiteHeader, SiteFooter } from "@/components/site/chrome";
import { LoopVisual } from "@/components/site/loop-visual";
import {
  AudienceSplit,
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
                Taking our first salons now
              </div>

              <h1 className="mt-5 text-pretty text-[2.6rem] font-semibold leading-[1.05] tracking-tight sm:text-6xl">
                Know what to post.
                <br />
                See what it earned.
              </h1>

              <p className="text-muted-foreground mt-5 max-w-xl text-pretty text-lg leading-relaxed">
                GrowthOS tells your business what to post today, creates it from your own photos and
                services, and traces every enquiry, booking and rupee back to the post that brought
                it in.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild size="lg">
                  <Link href={signedIn ? "/app" : "/signup"}>
                    {signedIn ? "Open GrowthOS" : "Get started"} <ArrowRight />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/how-it-works">See how it works</Link>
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

        <AudienceSplit />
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
