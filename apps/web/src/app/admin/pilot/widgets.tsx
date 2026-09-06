import type { KpiResult } from "@growthos/shared";
import { Hint } from "@/components/ui/tooltip";
import { formatInr, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

function renderValue(k: KpiResult): string {
  if (k.value === null) return "—";
  switch (k.unit) {
    case "ratio":
      return `${Math.round(k.value * 100)}%`;
    case "inr":
      return formatInr(k.value, { compact: k.value >= 100000 });
    case "seconds":
      return `${k.value}s`;
    case "days":
      return `${k.value}d`;
    default:
      return formatNumber(k.value);
  }
}

/** Renders KPIs with an explicit blank when a metric is not measurable yet (BRD §14). */
export function KpiGrid({ items, compact }: { items: KpiResult[]; compact?: boolean }) {
  return (
    <div className={cn("grid gap-3", compact ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-4")}>
      {items.map((k) => (
        <Hint key={k.key} label={k.note || k.label}>
          <div
            className={cn(
              "rounded-lg border p-3",
              k.meetsTarget === true &&
                "border-emerald-300/70 bg-emerald-50/40 dark:bg-emerald-900/10",
              k.meetsTarget === false && "border-amber-300/70 bg-amber-50/40 dark:bg-amber-900/10",
            )}
          >
            <div className="text-muted-foreground text-xs font-medium">{k.label}</div>
            <div
              className={cn(
                "mt-1 text-xl font-semibold tabular-nums",
                k.value === null && "text-muted-foreground",
              )}
            >
              {renderValue(k)}
            </div>
            <div className="text-muted-foreground mt-0.5 text-[11px]">
              {k.value === null
                ? "Not measurable yet"
                : k.target !== undefined
                  ? `Target ${Math.round(k.target * 100)}% · n=${k.sampleSize}`
                  : `n=${k.sampleSize}`}
            </div>
          </div>
        </Hint>
      ))}
    </div>
  );
}

const HEALTH_TONE: Record<string, string> = {
  HEALTHY: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  WATCH: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100",
  AT_RISK: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
  NOT_STARTED: "bg-muted text-muted-foreground",
};

export function HealthBadge({ health, reason }: { health: string; reason: string }) {
  return (
    <Hint label={reason}>
      <span
        className={cn(
          "inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
          HEALTH_TONE[health],
        )}
      >
        {health.replace("_", " ")}
      </span>
    </Hint>
  );
}
