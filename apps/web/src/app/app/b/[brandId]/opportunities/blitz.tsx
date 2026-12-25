"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Clock, Info, Pencil, RefreshCw, Sparkles, X } from "lucide-react";
import {
  REJECTION_REASONS,
  REJECTION_REASON_LABELS,
  CONTENT_FORMATS,
  type RejectionReason,
} from "@growthos/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CONTENT_DESTINATION_COPY, type ContentDestination } from "@growthos/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/app/status-badge";
import { EmptyState } from "@/components/app/empty-state";
import { api, waitForJob } from "@/lib/fetcher";
import { labelize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ReelPlanBreakdown } from "@/components/app/reel-plan";

export interface Opp {
  id: string;
  title: string;
  reason: string;
  hook: string;
  concept: string;
  format: string;
  targetAudience: string;
  language: string;
  cta: string;
  objective: string;
  /** Creator Mode: which recurring theme this idea belongs to, and where it is meant to go. */
  contentPillarName?: string | null;
  destination?: string | null;
  confidence: number;
  commercialRelevance: number;
  estimatedCredits: number;
  explanation: string;
  status: string;
  rejectionReason: string | null;
  decisionNote: string | null;
  source: string;
  scoreBreakdown: Record<string, unknown> & {
    reelPlan?: {
      premiumSeconds: number;
      totalDurationSec: number;
      segments: {
        role: string;
        source: string;
        durationSec: number;
        premiumSeconds: number;
        reason: string;
      }[];
    } | null;
    premiumSeconds?: number;
  };
  trend: {
    id: string;
    title: string;
    trendStatus: string;
    overallTrendScore: number;
    sourcePlatform: string;
    region: string;
    category: string;
    sourceCreator: string | null;
    hook: string;
  } | null;
  contentItems: { id: string; status: string }[];
}

export function Blitz({
  brandId,
  initial,
  canDecide,
}: {
  brandId: string;
  initial: Opp[];
  canDecide: boolean;
}) {
  const router = useRouter();
  const [opps, setOpps] = useState(initial);
  const [generating, setGenerating] = useState(false);
  const [rejecting, setRejecting] = useState<Opp | null>(null);
  const [editing, setEditing] = useState<Opp | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);

  const proposed = useMemo(() => opps.filter((o) => o.status === "PROPOSED"), [opps]);
  const saved = opps.filter((o) => o.status === "SAVED");
  const approved = opps.filter((o) =>
    ["APPROVED", "GENERATING", "GENERATED", "SCHEDULED", "PUBLISHED", "EDIT_REQUESTED"].includes(
      o.status,
    ),
  );
  const rejected = opps.filter((o) => o.status === "REJECTED");
  const current = proposed[0];

  async function decide(
    opp: Opp,
    decision: "APPROVE" | "REJECT" | "SAVE" | "EDIT",
    extra: Record<string, unknown> = {},
  ) {
    setBusy(true);
    try {
      const res = await api<{ opportunity: Opp; jobId?: string }>(
        `/api/brands/${brandId}/opportunities/${opp.id}/decide`,
        { method: "POST", json: { decision, ...extra } },
      );
      setOpps((prev) =>
        prev.map((o) => (o.id === opp.id ? { ...o, ...res.opportunity, trend: o.trend } : o)),
      );
      if (decision === "APPROVE" || decision === "EDIT") {
        toast.success("Approved — generating a cheap preview", {
          description:
            "Script, caption and storyboard frames. Final render happens after you approve the preview.",
        });
        if (res.jobId) {
          void waitForJob(res.jobId).then((job) => {
            if (job.status === "SUCCESS") {
              const r = job.result as { contentItemId?: string };
              setOpps((prev) =>
                prev.map((o) =>
                  o.id === opp.id
                    ? {
                        ...o,
                        status: "GENERATED",
                        contentItems: r.contentItemId
                          ? [{ id: r.contentItemId, status: "NEEDS_APPROVAL" }]
                          : o.contentItems,
                      }
                    : o,
                ),
              );
              toast.success("Preview ready", {
                action: r.contentItemId
                  ? {
                      label: "Open in Studio",
                      onClick: () => router.push(`/app/b/${brandId}/studio/${r.contentItemId}`),
                    }
                  : undefined,
              });
            } else toast.error(job.error ?? "Preview generation failed");
          });
        }
      } else if (decision === "REJECT")
        toast("Rejected", { description: "Reason stored to improve future recommendations." });
      else toast("Saved for later");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
      setDrag(null);
    }
  }

  async function generateMore() {
    setGenerating(true);
    try {
      const job = await api<{ id: string }>(`/api/brands/${brandId}/opportunities/generate`, {
        method: "POST",
        json: { limit: 6 },
      });
      const done = await waitForJob(job.id);
      if (done.status !== "SUCCESS") throw new Error(done.error ?? "Failed");
      const fresh = await api<Opp[]>(`/api/brands/${brandId}/opportunities`);
      setOpps(fresh);
      const n = (done.result as { created?: number })?.created ?? 0;
      toast.success(
        n
          ? `${n} new opportunities ready`
          : "No new opportunities right now — trends already used or scored below threshold",
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setGenerating(false);
    }
  }

  function onPointerDown(e: React.PointerEvent) {
    if (!canDecide || busy) return;
    startRef.current = { x: e.clientX, y: e.clientY };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!startRef.current) return;
    setDrag({ dx: e.clientX - startRef.current.x, dy: e.clientY - startRef.current.y });
  }
  function onPointerUp() {
    if (!startRef.current || !current) return;
    const dx = drag?.dx ?? 0;
    startRef.current = null;
    if (dx > 120) void decide(current, "APPROVE");
    else if (dx < -120) setRejecting(current);
    else setDrag(null);
  }

  const rotate = drag ? drag.dx / 18 : 0;
  const approveOpacity = drag ? Math.min(1, Math.max(0, drag.dx / 120)) : 0;
  const rejectOpacity = drag ? Math.min(1, Math.max(0, -drag.dx / 120)) : 0;

  return (
    <Tabs defaultValue="swipe">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="swipe">To review ({proposed.length})</TabsTrigger>
          <TabsTrigger value="saved">Saved ({saved.length})</TabsTrigger>
          <TabsTrigger value="approved">Approved ({approved.length})</TabsTrigger>
          <TabsTrigger value="rejected">Rejected ({rejected.length})</TabsTrigger>
        </TabsList>
        <Button
          variant="outline"
          onClick={generateMore}
          loading={generating}
          data-testid="generate-opportunities"
        >
          <RefreshCw /> Generate today's ideas
        </Button>
      </div>

      <TabsContent value="swipe">
        {!current ? (
          <EmptyState
            icon={<Sparkles />}
            title="You're all caught up"
            description="Generate new ideas from today's trends, or check saved ideas."
            action={
              <Button onClick={generateMore} loading={generating}>
                <Sparkles /> Generate ideas
              </Button>
            }
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,560px)_1fr]">
            <div className="relative mx-auto w-full max-w-[560px]">
              {proposed[1] ? (
                <Card
                  className="absolute inset-0 translate-y-3 scale-[0.97] opacity-60"
                  aria-hidden
                />
              ) : null}
              <Card
                className="swipe-card relative cursor-grab select-none p-5 shadow-lg transition-transform active:cursor-grabbing"
                style={{
                  transform: drag
                    ? `translate(${drag.dx}px, ${drag.dy * 0.2}px) rotate(${rotate}deg)`
                    : undefined,
                  transition: drag ? "none" : "transform 200ms",
                }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                data-testid="blitz-card"
              >
                <div
                  className="pointer-events-none absolute left-4 top-4 rounded-md border-2 border-emerald-500 px-2 py-0.5 text-sm font-bold uppercase text-emerald-600"
                  style={{ opacity: approveOpacity }}
                >
                  Approve
                </div>
                <div
                  className="pointer-events-none absolute right-4 top-4 rounded-md border-2 border-red-500 px-2 py-0.5 text-sm font-bold uppercase text-red-600"
                  style={{ opacity: rejectOpacity }}
                >
                  Reject
                </div>
                {/* Format, theme, language. The objective enum, the trend status and the credit
                    estimate were all here; none of them changes what a person decides, and a
                    number labelled "credits" on a card asking for a yes invites the wrong
                    question entirely (§4). */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge>{labelize(current.format)}</Badge>
                  {current.contentPillarName ? (
                    <Badge variant="outline" data-testid="idea-pillar">
                      {current.contentPillarName}
                    </Badge>
                  ) : null}
                  {current.destination ? (
                    <Badge variant="outline" data-testid="idea-destination">
                      {CONTENT_DESTINATION_COPY[current.destination as ContentDestination]?.label ??
                        labelize(current.destination)}
                    </Badge>
                  ) : null}
                  <Badge variant="outline">{labelize(current.language)}</Badge>
                </div>
                <h2 className="mt-4 text-2xl font-semibold leading-tight">“{current.hook}”</h2>
                <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
                  {current.concept}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="bg-muted rounded-lg p-2.5">
                    <div className="text-muted-foreground">Audience</div>
                    <div className="mt-0.5 font-medium">{current.targetAudience}</div>
                  </div>
                  <div className="bg-muted rounded-lg p-2.5">
                    <div className="text-muted-foreground">CTA</div>
                    <div className="mt-0.5 font-medium">{current.cta}</div>
                  </div>
                </div>
                {current.trend ? (
                  <Link
                    href={`/app/b/${brandId}/trends/${current.trend.id}`}
                    className="hover:bg-accent mt-3 block rounded-lg border p-2.5 text-xs"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <div className="text-muted-foreground">Because this is rising</div>
                    <div className="mt-0.5 font-medium">{current.trend.title}</div>
                  </Link>
                ) : null}
                {/* One primary action, named for what it does. Four unlabelled circles asked the
                    owner to learn an icon language before she could say yes (§1, §4). */}
                <div
                  className="mt-5 flex flex-col gap-2 sm:flex-row"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <Button
                    size="lg"
                    className="sm:flex-1"
                    onClick={() => decide(current, "APPROVE")}
                    disabled={busy || !canDecide}
                    data-testid="blitz-approve"
                  >
                    <Check /> Create this
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => setEditing(current)}
                    disabled={busy || !canDecide}
                    data-testid="blitz-edit"
                  >
                    <Pencil /> Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="lg"
                    onClick={() => setRejecting(current)}
                    disabled={busy || !canDecide}
                    data-testid="blitz-reject"
                  >
                    Skip
                  </Button>
                </div>
                <button
                  type="button"
                  className="text-muted-foreground mt-3 w-full text-center text-[11px] hover:underline disabled:opacity-50"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => decide(current, "SAVE")}
                  disabled={busy || !canDecide}
                >
                  Save for later · {proposed.length - 1} more after this
                </button>
              </Card>
            </div>
            <div className="space-y-4">
              <Card className="p-4">
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <Info className="text-primary size-4" /> Why this recommendation
                </div>
                <p className="text-muted-foreground mt-2 text-sm">{current.reason}</p>
                <p className="mt-2 text-sm">{current.explanation}</p>
                {/*
                  §40. This used to read "40% confidence · 45 commercial · 59 rec. score". Those
                  are our numbers for our benefit; a salon owner deciding whether to make a reel
                  cannot act on any of them. The judgement comes first in words, and the numbers
                  stay available underneath for anyone who wants them.
                */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <SignalChip {...fitSignal(current.confidence)} />
                  <SignalChip {...commercialSignal(current.commercialRelevance)} />
                </div>
                <details className="group mt-2.5">
                  <summary className="text-muted-foreground cursor-pointer list-none text-xs hover:underline">
                    See the numbers behind this
                  </summary>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-muted rounded-md p-2">
                      <div className="font-semibold">{Math.round(current.confidence * 100)}%</div>
                      <div className="text-muted-foreground">evidence</div>
                    </div>
                    <div className="bg-muted rounded-md p-2">
                      <div className="font-semibold">
                        {Math.round(current.commercialRelevance * 100)}
                      </div>
                      <div className="text-muted-foreground">commercial</div>
                    </div>
                    <div className="bg-muted rounded-md p-2">
                      <div className="font-semibold">
                        {Math.round(
                          Number((current.scoreBreakdown.recommendationScore as number) ?? 0),
                        )}
                      </div>
                      <div className="text-muted-foreground">overall</div>
                    </div>
                  </div>
                  {Array.isArray(current.scoreBreakdown.routing) ? (
                    <div className="text-muted-foreground mt-2 rounded-md border border-dashed p-2 text-xs">
                      <b className="text-foreground">How it will be made:</b>{" "}
                      {(current.scoreBreakdown.routing as string[]).join(" · ")}
                    </div>
                  ) : null}
                </details>
                {/* The routing decisions and the cohort caveat are the engine explaining itself.
                    They belong with the numbers, behind the same disclosure, not above the fold
                    on a card that is asking for a yes (§4). */}
                {current.scoreBreakdown.usesBrandHistory === false ? (
                  <p className="text-muted-foreground mt-2 text-[11px]">
                    Based on what works for similar businesses — we do not have enough of your own
                    results yet.
                  </p>
                ) : null}
              </Card>
              {/* The segment-by-segment build and the two-stage credit explanation are real and
                  still here, one click away. They were on screen by default, which meant the
                  first thing a salon owner read about her own idea was video-production
                  vocabulary and a credit ledger (§4, §6). What she needs by default is the
                  promise underneath both: nothing expensive happens without her. */}
              <Card className="p-4">
                <p className="text-sm">
                  <span className="font-medium">Nothing is made until you say so.</span>{" "}
                  <span className="text-muted-foreground">
                    Approving writes a script and a preview. You see it before anything is rendered.
                  </span>
                </p>
                {current.scoreBreakdown.reelPlan ? (
                  <details className="group mt-3">
                    <summary className="text-muted-foreground cursor-pointer list-none text-xs hover:underline">
                      How this reel would be built
                    </summary>
                    <div className="mt-3">
                      <ReelPlanBreakdown plan={current.scoreBreakdown.reelPlan} />
                    </div>
                  </details>
                ) : null}
              </Card>
            </div>
          </div>
        )}
      </TabsContent>

      {(["saved", "approved", "rejected"] as const).map((tab) => {
        const list = tab === "saved" ? saved : tab === "approved" ? approved : rejected;
        return (
          <TabsContent key={tab} value={tab}>
            {list.length === 0 ? (
              <EmptyState title={`No ${tab} ideas`} />
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {list.map((o) => (
                  <Card key={o.id} className="p-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={o.status} />
                      <Badge variant="outline">{labelize(o.format)}</Badge>
                      <Badge variant="outline">{labelize(o.language)}</Badge>
                      {o.source === "WHATSAPP" ? (
                        <Badge variant="success">via WhatsApp</Badge>
                      ) : null}
                    </div>
                    <div className="mt-2 font-medium leading-snug">“{o.hook}”</div>
                    <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">{o.concept}</p>
                    {o.rejectionReason ? (
                      <p className="mt-2 text-xs text-red-600">
                        Reason:{" "}
                        {REJECTION_REASON_LABELS[o.rejectionReason as RejectionReason] ??
                          o.rejectionReason}
                        {o.decisionNote ? ` — ${o.decisionNote}` : ""}
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {o.contentItems[0] ? (
                        <Button asChild size="sm">
                          <Link href={`/app/b/${brandId}/studio/${o.contentItems[0].id}`}>
                            Open in Studio
                          </Link>
                        </Button>
                      ) : null}
                      {tab === "saved" && canDecide ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => decide(o, "APPROVE")}
                          disabled={busy}
                        >
                          <Check /> Approve
                        </Button>
                      ) : null}
                      {tab === "saved" && canDecide ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setRejecting(o)}
                          disabled={busy}
                        >
                          <X /> Reject
                        </Button>
                      ) : null}
                      {o.status === "APPROVED" && !o.contentItems[0] && canDecide ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => decide(o, "APPROVE")}
                          disabled={busy}
                        >
                          <Sparkles /> Generate preview
                        </Button>
                      ) : null}
                      {o.status === "GENERATING" ? (
                        <span className="text-muted-foreground flex items-center gap-1 text-xs">
                          <Clock className="size-3.5 animate-pulse" /> Generating…
                        </span>
                      ) : null}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        );
      })}

      <Dialog open={Boolean(rejecting)} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Why reject this idea?</DialogTitle>
            <DialogDescription>
              Optional, but it directly improves what you see tomorrow.
            </DialogDescription>
          </DialogHeader>
          <RejectForm
            onSubmit={(reason, note) => {
              if (rejecting) void decide(rejecting, "REJECT", { rejectionReason: reason, note });
              setRejecting(null);
            }}
            onSkip={() => {
              if (rejecting) void decide(rejecting, "REJECT");
              setRejecting(null);
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit & approve</DialogTitle>
            <DialogDescription>
              Adjust the hook, concept, format, language or CTA before generation.
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <EditForm
              opp={editing}
              onSubmit={(edits) => {
                void decide(editing, "EDIT", { edits });
                setEditing(null);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </Tabs>
  );
}

function RejectForm({
  onSubmit,
  onSkip,
}: {
  onSubmit: (reason: RejectionReason, note?: string) => void;
  onSkip: () => void;
}) {
  const [reason, setReason] = useState<RejectionReason>("TOO_GENERIC");
  const [note, setNote] = useState("");
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {REJECTION_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setReason(r)}
            className={cn(
              "rounded-lg border px-3 py-2 text-left text-sm",
              reason === r ? "border-primary bg-primary/5" : "hover:bg-accent",
            )}
            data-testid={`reason-${r}`}
          >
            {REJECTION_REASON_LABELS[r]}
          </button>
        ))}
      </div>
      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Anything else? (optional)"
        rows={2}
      />
      <div className="flex justify-between">
        <Button variant="ghost" onClick={onSkip}>
          Skip reason
        </Button>
        <Button
          variant="destructive"
          onClick={() => onSubmit(reason, note || undefined)}
          data-testid="confirm-reject"
        >
          Reject
        </Button>
      </div>
    </div>
  );
}

function EditForm({
  opp,
  onSubmit,
}: {
  opp: Opp;
  onSubmit: (edits: Record<string, string>) => void;
}) {
  const [f, setF] = useState({
    hook: opp.hook,
    concept: opp.concept,
    format: opp.format,
    language: opp.language,
    cta: opp.cta,
  });
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label>Hook</Label>
        <Input value={f.hook} onChange={(e) => setF({ ...f, hook: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label>Concept</Label>
        <Textarea
          rows={4}
          value={f.concept}
          onChange={(e) => setF({ ...f, concept: e.target.value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Format</Label>
          <Select value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}>
            {CONTENT_FORMATS.map((c) => (
              <option key={c} value={c}>
                {labelize(c)}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Language</Label>
          <Select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}>
            <option value="en">English</option>
            <option value="hinglish">Hinglish</option>
            <option value="hi">Hindi</option>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>CTA</Label>
        <Input value={f.cta} onChange={(e) => setF({ ...f, cta: e.target.value })} />
      </div>
      <Button className="w-full" onClick={() => onSubmit(f)}>
        <Check /> Save & approve
      </Button>
    </div>
  );
}

/**
 * A number turned into a judgement (§40).
 *
 * The thresholds are deliberately coarse. Precision here would be false — the underlying score is
 * a blend of signals with its own error bars — and "Strong fit" is what the owner is actually
 * being told.
 */
function fitSignal(confidence: number): { label: string; tone: "strong" | "fair" | "weak" } {
  if (confidence >= 0.6) return { label: "Strong fit for you", tone: "strong" };
  if (confidence >= 0.35) return { label: "Reasonable fit", tone: "fair" };
  return { label: "Worth a try", tone: "weak" };
}

function commercialSignal(relevance: number): { label: string; tone: "strong" | "fair" | "weak" } {
  if (relevance >= 0.55) return { label: "People buy from this", tone: "strong" };
  if (relevance >= 0.3) return { label: "Builds interest", tone: "fair" };
  return { label: "Mostly reach", tone: "weak" };
}

function SignalChip({ label, tone }: { label: string; tone: "strong" | "fair" | "weak" }) {
  const cls =
    tone === "strong"
      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      : tone === "fair"
        ? "bg-primary/10 text-primary"
        : "bg-muted text-muted-foreground";
  return <span className={`rounded-md px-2 py-1 text-xs font-medium ${cls}`}>{label}</span>;
}
