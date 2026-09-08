import { Film } from "lucide-react";
import { Card } from "@/components/ui/card";
import { labelize } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface ReelPlanView {
  premiumSeconds: number;
  totalDurationSec: number;
  segments: {
    role: string;
    source: string;
    durationSec: number;
    premiumSeconds: number;
    reason: string;
  }[];
}

/**
 * How a reel is put together, segment by segment (RULE-01, §25).
 *
 * This used to live only on the ideas screen: she was shown exactly which seconds were her own
 * photos and which were generated, approved on that basis, and then opened an editor that said
 * nothing about it. The same explanation now follows the reel into Studio, because it is the
 * answer to "what am I actually paying for" and that question does not stop being asked.
 */
export function ReelPlanBreakdown({ plan, className }: { plan: ReelPlanView; className?: string }) {
  if (!plan.segments?.length) return null;
  return (
    <Card className={cn("p-4", className)} data-testid="reel-plan">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Film className="text-primary size-4" /> How this {plan.totalDurationSec}s reel is built
        </div>
        <span className="text-muted-foreground shrink-0 text-xs font-medium">
          {plan.premiumSeconds}s premium footage
        </span>
      </div>
      <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full">
        {plan.segments.map((seg, i) => (
          <div
            key={i}
            className={cn(
              "h-full",
              seg.premiumSeconds > 0
                ? "bg-primary"
                : seg.source.startsWith("BRAND")
                  ? "bg-emerald-500"
                  : seg.source === "AI_IMAGE"
                    ? "bg-sky-400"
                    : "bg-muted-foreground/40",
            )}
            style={{ width: `${(seg.durationSec / Math.max(1, plan.totalDurationSec)) * 100}%` }}
            title={`${seg.role}: ${seg.reason}`}
          />
        ))}
      </div>
      <ul className="text-muted-foreground mt-3 space-y-1 text-xs">
        {plan.segments.map((seg, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span>
              <b className="text-foreground">{labelize(seg.role)}</b> · {seg.durationSec}s ·{" "}
              {labelize(seg.source)}
            </span>
            {seg.premiumSeconds > 0 ? (
              <span className="text-primary shrink-0">{seg.premiumSeconds}s premium</span>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground mt-2 text-[11px]">
        A 30-second reel is not 30 seconds of AI video. Premium footage is metered against your
        monthly allowance.
      </p>
    </Card>
  );
}
