import type { Metadata } from "next";
import { getSessionUser } from "@/lib/session";
import { SiteHeader, SiteFooter } from "@/components/site/chrome";
import { LoopVisual } from "@/components/site/loop-visual";
import {
  ClosingCta,
  Differentiation,
  Faq,
  ProductLoop,
  SalonJourney,
  Section,
  SectionHeading,
} from "@/components/site/sections";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "How GrowthOS turns a rising format into a reel built from your own photos, and traces the enquiry, booking and rupees back to the post that earned them.",
};

export default async function HowItWorksPage() {
  const signedIn = Boolean(await getSessionUser());
  return (
    <div className="bg-background min-h-screen">
      <SiteHeader signedIn={signedIn} />
      <main>
        <Section className="!pb-0">
          <div className="grid items-start gap-12 lg:grid-cols-[1fr_0.85fr] lg:gap-16">
            <div>
              <SectionHeading
                eyebrow="How it works"
                title="One loop, and you hold the two levers that matter"
                body="GrowthOS decides what is worth posting and does the making. You decide what gets made, and what goes out."
              />
            </div>
            <LoopVisual />
          </div>
        </Section>
        <ProductLoop />
        <SalonJourney />
        <Differentiation />
        <Faq />
        <ClosingCta signedIn={signedIn} />
      </main>
      <SiteFooter />
    </div>
  );
}
