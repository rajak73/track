"use client";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * What is happening to her reel, in her words.
 *
 * The backend knows coarse job states — QUEUED, PROCESSING, SUCCESS, FAILED — and nothing finer.
 * So this is a stepper, not a percentage: inventing "73%" from a state machine that cannot measure
 * it is a lie that happens to be shaped like reassurance. Steps before the active one are done,
 * the active one spins, the rest are waiting, and none of them claim a time.
 */
export type GenerationPhase = "IDLE" | "QUEUED" | "RUNNING" | "STILL_RUNNING" | "DONE" | "FAILED";

const STEPS = [
  { key: "script", label: "Writing the script" },
  { key: "media", label: "Using your photos and videos" },
  { key: "voice", label: "Adding captions and voice" },
  { key: "render", label: "Putting the reel together" },
] as const;

export function GenerationProgress({
  phase,
  /** How far the pipeline is known to have got. Omitted while only "it is running" is known. */
  activeStep = 0,
  error,
  fellBackToTemplate,
  onRetry,
  onUseTemplate,
  onReview,
  className,
}: {
  phase: GenerationPhase;
  activeStep?: number;
  error?: string | null;
  fellBackToTemplate?: boolean;
  onRetry?: () => void;
  onUseTemplate?: () => void;
  onReview?: () => void;
  className?: string;
}) {
  if (phase === "IDLE") return null;

  if (phase === "FAILED") {
    return (
      <Card className={cn("border-destructive/30 p-4", className)} data-testid="generation-failed">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="text-destructive mt-0.5 size-4 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">We couldn&apos;t finish your reel</p>
            {/*
              Three things she needs, in this order: her work is safe, she was not charged for
              what did not happen, and what to do now. The provider's own error text is for the
              operator's Jobs list, never for her.
            */}
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              Your script and edits are saved, and no premium seconds were charged for work that did
              not happen.
            </p>
            {error ? <p className="text-muted-foreground mt-1 text-xs">{error}</p> : null}
            <div className="mt-3 flex flex-wrap gap-2">
              {onRetry ? (
                <Button size="sm" onClick={onRetry} data-testid="generation-retry">
                  Try again
                </Button>
              ) : null}
              {onUseTemplate ? (
                <Button size="sm" variant="outline" onClick={onUseTemplate}>
                  Use the template version
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </Card>
    );
  }

  if (phase === "DONE") {
    return (
      <Card className={cn("p-4", className)} data-testid="generation-done">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-full bg-emerald-500/15">
              <Check className="size-4 text-emerald-600 dark:text-emerald-400" />
            </span>
            <div>
              <p className="text-sm font-semibold">Your reel is ready</p>
              {fellBackToTemplate ? (
                <p className="text-muted-foreground text-xs">
                  Made from your own photos and templates — no premium seconds were used.
                </p>
              ) : null}
            </div>
          </div>
          {onReview ? (
            <Button size="sm" onClick={onReview} data-testid="generation-review">
              Review it
            </Button>
          ) : null}
        </div>
      </Card>
    );
  }

  const still = phase === "STILL_RUNNING";
  return (
    <Card className={cn("p-4", className)} data-testid="generation-running">
      <p className="text-sm font-semibold">
        {still ? "Still making your reel" : "Making your reel"}
      </p>
      <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
        {still
          ? "This one is taking longer than usual. You can leave this page — your work is saved, and it will be here when it is done. Please don't start it again; you would be charged twice."
          : "You can leave this page — your work is saved."}
      </p>
      <ol className="mt-3 space-y-2" data-testid="generation-steps">
        {STEPS.map((s, i) => {
          const done = i < activeStep;
          const active = i === activeStep;
          return (
            <li key={s.key} className="flex items-center gap-2.5 text-sm">
              <span
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full border",
                  done && "border-emerald-500/40 bg-emerald-500/15",
                  active && "border-primary/40 bg-primary/10",
                )}
                aria-hidden
              >
                {done ? (
                  <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                ) : active ? (
                  <Loader2 className="text-primary size-3 animate-spin motion-reduce:animate-none" />
                ) : null}
              </span>
              <span className={cn(done || active ? "text-foreground" : "text-muted-foreground")}>
                {s.label}
              </span>
              {/* A screen reader should not have to infer state from a spinner. */}
              <span className="sr-only">{done ? "done" : active ? "in progress" : "waiting"}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
