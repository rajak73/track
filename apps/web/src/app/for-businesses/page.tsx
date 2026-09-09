import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, IndianRupee, MessageCircle, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/session";
import { SiteHeader, SiteFooter } from "@/components/site/chrome";
import { ClosingCta, Outcomes, SalonJourney, Section, UseCases } from "@/components/site/sections";

export const metadata: Metadata = {
  title: "For businesses",
  description:
    "GrowthOS tells your business what to post, builds it from your own photos and services, and traces every enquiry, booking and rupee back to the post that brought it in.",
};

/**
 * The business case (§35).
 *
 * Deliberately still about customers, bookings and rupees. Creator Mode arriving does not make
 * this page more general — a salon owner does not care about reach, she cares whether the chair
 * was filled, and diluting this into "grow your presence" would lose the only promise that
 * distinguishes GrowthOS from every scheduling tool.
 */
const PROMISES = [
  {
    icon: MessageCircle,
    title: "Every enquiry has a source",
    body: "Tracked WhatsApp links carry a short reference the customer can quote at the counter, so a booking can be tied to a post without asking anyone to remember anything.",
  },
  {
    icon: IndianRupee,
    title: "Revenue, attributed",
    body: "Last-touch by default, first-touch shown alongside, and every figure labelled with where it came from. Attributed is never presented as caused.",
  },
  {
    icon: Repeat,
    title: "It learns from your results",
    body: "Which format, which hook, which time of day actually produced bookings for your business — not for businesses in general.",
  },
];

export default async function ForBusinessesPage() {
  const signedIn = Boolean(await getSessionUser());
  return (
    <div className="bg-background min-h-screen">
      <SiteHeader signedIn={signedIn} />
      <main>
        <Section>
          <div className="mx-auto max-w-3xl text-center">
            <div className="text-primary text-xs font-semibold uppercase tracking-wider">
              For businesses
            </div>
            <h1 className="mt-4 text-pretty text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
              Turn content into customers and revenue
            </h1>
            <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-pretty text-lg leading-relaxed">
              For salons, cafés, studios and small brands. GrowthOS decides what is worth posting
              this week, builds it from your own photos and your real service list, and follows what
              happened all the way to the money.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg">
                <Link href="/signup">
                  Start with your business <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/how-it-works">How it works</Link>
              </Button>
            </div>
          </div>

          <div className="mx-auto mt-14 grid max-w-4xl gap-4 sm:grid-cols-3">
            {PROMISES.map((p) => (
              <div key={p.title} className="bg-card rounded-2xl border p-6">
                <p.icon className="text-primary size-5" />
                <h3 className="mt-3 font-semibold tracking-tight">{p.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{p.body}</p>
              </div>
            ))}
          </div>
        </Section>

        <Outcomes />
        <UseCases />
        <SalonJourney />
        <ClosingCta signedIn={signedIn} />
      </main>
      <SiteFooter />
    </div>
  );
}
