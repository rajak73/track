import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { SiteLogo } from "@/components/site/chrome";

/**
 * Auth belongs to the same product as the marketing site (§30).
 *
 * This was a full-height solid purple slab with the engineering loop printed along the bottom —
 * a different visual language from every other page, and a promise ("Free plan includes 1 brand,
 * the trend feed and 30 credits") for a plan that does not exist. What a person needs here is the
 * form, and a reminder of what happens after they fill it in.
 */
const AFTER_SIGNUP = [
  "Tell us about your business — a few minutes, on your phone if that is easier",
  "We find what is worth posting for your trade, in your city",
  "You approve the ideas you like, and we make them",
  "Every tracked tap and booking traces back to the post that earned it",
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background min-h-screen">
      <div className="mx-auto grid min-h-screen max-w-6xl lg:grid-cols-[1fr_1fr]">
        <div className="flex flex-col justify-center px-5 py-10 sm:px-8 lg:px-10">
          <div className="mb-8">
            <SiteLogo />
          </div>
          <div className="w-full max-w-sm">{children}</div>
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground mt-8 inline-flex w-fit items-center gap-1.5 text-sm"
          >
            <ArrowLeft className="size-3.5" /> Back to GrowthOS
          </Link>
        </div>

        <div className="border-border/60 hidden flex-col justify-center border-l px-10 lg:flex">
          <h2 className="text-xl font-semibold tracking-tight">What happens next</h2>
          <ol className="mt-6 space-y-4">
            {AFTER_SIGNUP.map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="bg-primary/10 text-primary mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg text-[12px] font-semibold tabular-nums">
                  {i + 1}
                </span>
                <span className="text-muted-foreground text-sm leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
          <div className="bg-muted/50 mt-8 rounded-xl border p-4">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Check className="text-primary size-4" /> Nothing is posted without you
            </p>
            <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
              GrowthOS prepares the reel, the caption and the tracked link. You decide what goes
              out, and when.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
