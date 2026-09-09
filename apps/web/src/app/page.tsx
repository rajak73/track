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
  Faq,
  PricingTeaser,
  ProductDemo,
  Section,
  ThreeSteps,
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
                Create it in minutes.
              </h1>

              {/* One sentence. The old one had three clauses and tried to carry the whole
                  product; the proof of the third clause is the visual beside it (§10). */}
              <p className="text-muted-foreground mt-5 max-w-xl text-pretty text-lg leading-relaxed">
                GrowthOS decides what your business should post, makes it from your own photos, and
                shows you what it brought in.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild size="lg">
                  <Link href={signedIn ? "/app" : "/signup"}>
                    {signedIn ? "Open GrowthOS" : "Start free"} <ArrowRight />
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

        <ProductDemo />
        <ThreeSteps />
        <AudienceSplit />
        <PricingTeaser />
        <Faq />
        <ClosingCta signedIn={signedIn} />
      </main>
      <SiteFooter />
    </div>
  );
}
