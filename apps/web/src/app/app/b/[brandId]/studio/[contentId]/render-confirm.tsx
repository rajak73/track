"use client";
import { useState } from "react";
import { Clapperboard, Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { api } from "@/lib/fetcher";

/** Mirrors PremiumRenderEstimate; only the fields the owner needs to decide. */
interface Estimate {
  premiumSeconds: number;
  totalCredits: number;
  baseCredits: number;
  premiumCredits: number;
  creditBalance: number;
  premiumSecondsRemaining: number;
  live: boolean;
  allowed: boolean;
  blockers: string[];
  notes: string[];
}

/**
 * Asks the server what this render will actually cost, and shows it before spending anything
 * (§18/§19).
 *
 * The button used to quote the format's base credits, which ignores premium footage entirely and
 * could understate the real charge several times over. The estimate endpoint that computes the
 * true figure — and every reason a render might be refused — already existed and had no caller,
 * so the owner discovered both the price and the refusal only after waiting through a spinner.
 */
export function RenderConfirm({
  brandId,
  contentId,
  baseCredits,
  disabled,
  onRender,
  busy,
}: {
  brandId: string;
  contentId: string;
  baseCredits: number;
  disabled?: boolean;
  onRender: () => Promise<void> | void;
  busy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openWithEstimate() {
    setOpen(true);
    setLoading(true);
    setError(null);
    setEstimate(null);
    try {
      setEstimate(await api<Estimate>(`/api/brands/${brandId}/content/${contentId}/estimate`));
    } catch {
      // A failed estimate must not block the render — it means we cannot promise a number,
      // not that the render is impossible.
      setError("We couldn't work out the cost just now. You can still create the reel.");
    } finally {
      setLoading(false);
    }
  }

  const premium = estimate?.premiumSeconds ?? 0;

  return (
    <>
      <Button
        className="w-full"
        onClick={openWithEstimate}
        disabled={disabled}
        loading={busy}
        data-testid="render-final"
      >
        <Clapperboard /> Create the final reel
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create the final reel</DialogTitle>
            <DialogDescription>
              This is what it will use. Nothing is charged until you confirm.
            </DialogDescription>
          </DialogHeader>

          {loading ? (
            <div className="text-muted-foreground flex items-center gap-2 py-6 text-sm">
              <Loader2 className="size-4 animate-spin" /> Working out what this will cost…
            </div>
          ) : (
            <div className="space-y-3 text-sm" data-testid="render-estimate">
              {estimate ? (
                <>
                  <Row
                    label="Credits"
                    value={`${estimate.totalCredits}`}
                    hint={
                      estimate.premiumCredits > 0
                        ? `${estimate.baseCredits} to make the reel + ${estimate.premiumCredits} for premium footage`
                        : "to make the reel"
                    }
                    testid="estimate-credits"
                  />
                  <Row
                    label="Your balance after this"
                    value={`${Math.max(0, estimate.creditBalance - estimate.totalCredits)} credits`}
                    hint={`${estimate.creditBalance} today`}
                  />
                  {premium > 0 ? (
                    <Row
                      label="Premium video"
                      value={`${premium}s`}
                      hint={
                        estimate.live
                          ? `${estimate.premiumSecondsRemaining}s left in your plan this month`
                          : "Premium video isn't switched on, so this will be made from your own photos and templates instead — and you won't be charged for premium seconds."
                      }
                      testid="estimate-premium-seconds"
                    />
                  ) : (
                    <Row
                      label="Premium video"
                      value="None"
                      hint="This reel is built from your own photos and templates."
                      testid="estimate-premium-seconds"
                    />
                  )}
                  {estimate.blockers.length ? (
                    <div className="border-destructive/40 bg-destructive/10 flex gap-2 rounded-lg border p-3">
                      <TriangleAlert className="text-destructive mt-0.5 size-4 shrink-0" />
                      <div>
                        <p className="font-medium">This can&apos;t run yet</p>
                        <ul className="text-muted-foreground mt-1 list-disc pl-4">
                          {estimate.blockers.map((b) => (
                            <li key={b}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <Row label="Credits" value={`about ${baseCredits}`} hint={error ?? undefined} />
              )}
            </div>
          )}

          <div className="mt-2 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                setOpen(false);
                await onRender();
              }}
              disabled={Boolean(estimate && !estimate.allowed)}
              data-testid="confirm-render"
            >
              Create reel
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Row({
  label,
  value,
  hint,
  testid,
}: {
  label: string;
  value: string;
  hint?: string;
  testid?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3" data-testid={testid}>
      <div className="min-w-0">
        <div className="font-medium">{label}</div>
        {hint ? <div className="text-muted-foreground text-xs">{hint}</div> : null}
      </div>
      <div className="shrink-0 font-semibold tabular-nums">{value}</div>
    </div>
  );
}
