import { AlertTriangle, BadgeCheck, FlaskConical, PencilLine, Wifi } from "lucide-react";
import {
  PROVENANCE,
  confidenceBand,
  type DataSourceClass,
  type VerificationStatus,
} from "@growthos/shared";
import { Hint } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const TONE: Record<DataSourceClass, string> = {
  REAL: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  CURATED: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
  USER_SUPPLIED: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  SYNTHETIC: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100",
  MOCK: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100",
};

const ICON: Record<DataSourceClass, typeof Wifi> = {
  REAL: Wifi,
  CURATED: BadgeCheck,
  USER_SUPPLIED: PencilLine,
  SYNTHETIC: FlaskConical,
  MOCK: FlaskConical,
};

/**
 * Provenance badge (BR-004, BR-028, RULE-05).
 * Every externally-sourced metric shown to a customer carries one of these so simulated
 * and demo data can never be mistaken for observed platform data.
 */
export function ProvenanceBadge({
  sourceClass,
  verification,
  fetchedAt,
  className,
  compact,
}: {
  sourceClass: DataSourceClass;
  verification?: VerificationStatus;
  fetchedAt?: Date | string | null;
  className?: string;
  compact?: boolean;
}) {
  const p = PROVENANCE[sourceClass];
  const Icon = ICON[sourceClass];
  const when = fetchedAt
    ? new Date(fetchedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : null;
  const detail = [
    p.description,
    when ? `Last fetched ${when}.` : null,
    verification && verification !== "UNVERIFIED"
      ? `Verification: ${verification.toLowerCase()}.`
      : null,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <Hint label={detail}>
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
          TONE[sourceClass],
          className,
        )}
        data-testid={`provenance-${sourceClass}`}
      >
        <Icon className="size-3" />
        {compact ? null : p.label}
      </span>
    </Hint>
  );
}

/** Confidence chip shown alongside trend scores (BR-006). */
export function ConfidenceBadge({
  confidence,
  className,
}: {
  confidence: number;
  className?: string;
}) {
  const band = confidenceBand(confidence);
  const tone =
    band.label === "High confidence"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
      : band.label === "Moderate confidence"
        ? "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200"
        : "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100";
  return (
    <Hint label={`${band.description} Evidence confidence ${Math.round(confidence * 100)}%.`}>
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
          tone,
          className,
        )}
      >
        {band.label.replace(" confidence", "")} · {Math.round(confidence * 100)}%
      </span>
    </Hint>
  );
}

/** Banner shown when a whole surface is populated with non-observed data. */
export function SimulatedDataNotice({
  children,
  className,
  "data-testid": testId,
}: {
  children?: React.ReactNode;
  className?: string;
  "data-testid"?: string;
}) {
  return (
    <div
      data-testid={testId}
      className={cn(
        "flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50/70 p-3 text-xs text-amber-900 dark:bg-amber-900/10 dark:text-amber-100",
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div>
        {children ??
          "This view contains simulated data for demonstration. It is not observed platform data and must not be treated as a real metric."}
      </div>
    </div>
  );
}
