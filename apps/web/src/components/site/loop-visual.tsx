import { ArrowDown, Check, IndianRupee, MessageCircle, TrendingUp } from "lucide-react";

/**
 * The hero's product visual (§12).
 *
 * Deliberately not generic AI artwork, and not a screenshot of a dashboard: it is the argument
 * itself, drawn. A trend becomes an idea, the idea becomes a reel built from her own photos, the
 * reel earns an enquiry, and the enquiry becomes rupees traced back to the post.
 *
 * Every number here is invented and the panel says so, because the one thing this composition must
 * never do is look like a customer's real result.
 */
export function LoopVisual() {
  return (
    <div
      className="relative"
      aria-hidden="false"
      role="img"
      aria-label="How GrowthOS works: a rising trend becomes a recommended reel, which earns a WhatsApp enquiry, which becomes attributed revenue. Illustrative example."
    >
      <div className="bg-card ring-border/70 space-y-3 rounded-2xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.12)] ring-1">
        {/* 1. the signal */}
        <div className="border-border/70 rounded-xl border p-3.5">
          <div className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
            <TrendingUp className="size-3.5" /> Rising in your city
          </div>
          <p className="mt-1.5 text-sm font-medium">Before / after transformation reels</p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            Hyderabad · beauty · strong commercial intent
          </p>
        </div>

        <Connector />

        {/* 2. the recommendation */}
        <div className="border-primary/25 bg-primary/[0.04] rounded-xl border p-3.5">
          <div className="text-primary text-[11px] font-semibold uppercase tracking-wider">
            GrowthOS recommends
          </div>
          <p className="mt-1.5 text-sm font-medium leading-snug">
            &ldquo;Keratin before &amp; after — ₹3,500, booked on WhatsApp&rdquo;
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {["Your own photos", "Hinglish", "3s premium AI"].map((t) => (
              <span
                key={t}
                className="bg-background text-muted-foreground rounded-md border px-1.5 py-0.5 text-[11px] font-medium"
              >
                {t}
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="bg-primary text-primary-foreground inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold">
              <Check className="size-3.5" /> Approved
            </span>
            <span className="text-muted-foreground text-xs">by you, before anything is made</span>
          </div>
        </div>

        <Connector />

        {/* 3. the outcome */}
        <div className="grid grid-cols-2 gap-3">
          <div className="border-border/70 rounded-xl border p-3.5">
            <div className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
              <MessageCircle className="size-3.5" /> Enquiry
            </div>
            <p className="mt-1.5 text-lg font-semibold tabular-nums">7</p>
            <p className="text-muted-foreground text-xs">WhatsApp taps, tracked to this reel</p>
          </div>
          <div className="rounded-xl border border-emerald-600/25 bg-emerald-500/[0.06] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <IndianRupee className="size-3.5" /> Earned
            </div>
            <p className="mt-1.5 text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              ₹10,500
            </p>
            <p className="text-muted-foreground text-xs">3 bookings, traced to this post</p>
          </div>
        </div>
      </div>

      <p className="text-muted-foreground mt-3 text-center text-xs">
        Illustrative example. Not a customer result.
      </p>
    </div>
  );
}

function Connector() {
  return (
    <div className="flex justify-center py-0.5">
      <ArrowDown className="text-muted-foreground/50 size-4" />
    </div>
  );
}
