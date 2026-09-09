import { Image as ImageIcon, Mic, Sparkles, Type as TypeIcon, Video } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * The planned reel, before it is made.
 *
 * The owner is being asked to spend a metered resource on something that does not exist yet, and
 * until now she saw a bar chart and a list of role names. A storyboard answers the question she
 * actually has — what will be on the screen, in what order, and which parts are mine — in the ten
 * seconds she is willing to give it.
 *
 * Deliberately not a timeline editor. There is no scrubbing, no drag, no track. It is six cards
 * she can read top to bottom on a phone.
 */

export interface StoryboardSegment {
  role: string;
  source: string;
  durationSec: number;
  premiumSeconds: number;
  reason: string;
}

export interface StoryboardScene {
  durationSec: number;
  onScreenText: string;
  voiceover: string;
}

export interface StoryboardAsset {
  id: string;
  kind: string;
  url: string;
  label: string | null;
}

/** What the owner is told a segment will be made from. Never the enum. */
const SOURCE_LABEL: Record<string, { label: string; kind: "yours" | "ai" | "made" }> = {
  BRAND_VIDEO: { label: "Your video", kind: "yours" },
  BRAND_IMAGE: { label: "Your photo", kind: "yours" },
  PREMIUM_AI_VIDEO: { label: "AI video", kind: "ai" },
  AI_IMAGE: { label: "AI image", kind: "ai" },
  TEMPLATE: { label: "Template", kind: "made" },
  TEXT_CARD: { label: "Text", kind: "made" },
  BROLL: { label: "Stock footage", kind: "made" },
};

/**
 * What each part of a reel is for, in the viewer's words rather than ours.
 *
 * One storyboard engine, two vocabularies. A creator has nothing to book and no service to
 * demonstrate, so "Ask them to book" would be business language leaking onto a creator screen —
 * the exact thing §47 exists to prevent.
 */
const ROLE_LABEL: Record<string, string> = {
  HOOK: "Hook",
  PROBLEM: "Set-up",
  DEMO: "The service",
  PROOF: "Proof",
  BENEFITS: "Why it matters",
  CTA: "Ask them to book",
};

const CREATOR_ROLE_LABEL: Record<string, string> = {
  HOOK: "Hook",
  PROBLEM: "Set-up",
  DEMO: "Main value",
  PROOF: "Proof / demo",
  BENEFITS: "Payoff",
  CTA: "Ask them to follow",
};

function sourceOf(source: string) {
  return SOURCE_LABEL[source] ?? { label: "Template", kind: "made" as const };
}

function SourceIcon({ source }: { source: string }) {
  const kind = sourceOf(source).kind;
  if (kind === "ai") return <Sparkles className="size-3.5" />;
  if (kind === "yours")
    return source === "BRAND_VIDEO" ? (
      <Video className="size-3.5" />
    ) : (
      <ImageIcon className="size-3.5" />
    );
  return <TypeIcon className="size-3.5" />;
}

function fmtTime(sec: number) {
  return `${Math.round(sec)}s`;
}

/**
 * Pairs each planned segment with whatever the script says at that moment.
 *
 * The two arrays are produced separately — the plan by the creative router, the scenes by the
 * model — and there is no authored link between them, so this is an overlap in time and nothing
 * stronger. It is only ever used to show text that will be on screen around then; nothing depends
 * on it being exact.
 */
function sceneForSegment(
  scenes: StoryboardScene[],
  startSec: number,
  endSec: number,
): StoryboardScene | undefined {
  let cursor = 0;
  let best: { scene: StoryboardScene; overlap: number } | undefined;
  for (const scene of scenes) {
    const s = cursor;
    const e = cursor + (scene.durationSec || 0);
    cursor = e;
    const overlap = Math.min(endSec, e) - Math.max(startSec, s);
    if (overlap > 0 && (!best || overlap > best.overlap)) best = { scene, overlap };
  }
  return best?.scene;
}

export function Storyboard({
  segments,
  totalDurationSec,
  premiumSeconds,
  scenes = [],
  assets = [],
  demo,
  mode,
  className,
}: {
  segments: StoryboardSegment[];
  totalDurationSec: number;
  premiumSeconds: number;
  scenes?: StoryboardScene[];
  assets?: StoryboardAsset[];
  /** Generated media in this workspace is simulated; say so rather than implying a real render. */
  demo?: boolean;
  /** BUSINESS or CREATOR. Only the segment names differ; the plan itself is identical. */
  mode?: string;
  className?: string;
}) {
  if (!segments.length) return null;
  const roleLabel = mode === "CREATOR" ? CREATOR_ROLE_LABEL : ROLE_LABEL;

  const ownFootage = segments
    .filter((s) => sourceOf(s.source).kind === "yours")
    .reduce((a, s) => a + s.durationSec, 0);
  const madeForYou = Math.max(0, totalDurationSec - ownFootage - premiumSeconds);
  const brandImages = assets.filter((a) => a.kind === "IMAGE" || a.kind === "LOGO");

  let cursor = 0;
  const rows = segments.map((seg) => {
    const start = cursor;
    cursor += seg.durationSec;
    return { seg, start, end: cursor, scene: sceneForSegment(scenes, start, cursor) };
  });

  return (
    <Card className={cn("p-4", className)} data-testid="storyboard">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">What your reel will look like</h3>
        <span className="text-muted-foreground text-xs">{fmtTime(totalDurationSec)} in total</span>
      </div>

      {/* The summary the brief asks for: what is yours, what is generated, what we assemble. */}
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Tally label="Your footage" value={fmtTime(ownFootage)} tone="yours" />
        <Tally label="AI video" value={fmtTime(premiumSeconds)} tone="ai" />
        <Tally label="Text & template" value={fmtTime(madeForYou)} tone="made" />
      </dl>

      {demo ? (
        <p className="mt-3 rounded-lg border border-amber-300/60 bg-amber-50/70 p-2 text-xs text-amber-900 dark:bg-amber-900/10 dark:text-amber-100">
          This is a demo workspace, so any generated footage is simulated rather than produced by a
          video model.
        </p>
      ) : null}

      <ol className="mt-4 space-y-2.5" data-testid="storyboard-segments">
        {rows.map(({ seg, start, end, scene }, i) => {
          const src = sourceOf(seg.source);
          const thumb =
            src.kind === "yours" ? brandImages[i % Math.max(1, brandImages.length)] : undefined;
          return (
            <li
              key={`${seg.role}-${start}`}
              className="flex gap-3 rounded-xl border p-3"
              data-testid={`storyboard-${seg.role}`}
            >
              {/* A 9:16 sliver, so the shape of the thing being planned is visible at a glance. */}
              <div className="bg-muted relative w-[46px] shrink-0 overflow-hidden rounded-md">
                <div className="pb-[178%]" />
                {thumb ? (
                  <img
                    src={thumb.url}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 size-full object-cover"
                  />
                ) : (
                  <span className="text-muted-foreground absolute inset-0 flex items-center justify-center">
                    <SourceIcon source={seg.source} />
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-muted-foreground text-xs font-medium tabular-nums">
                    {Math.round(start)}–{Math.round(end)}s
                  </span>
                  <span className="text-sm font-semibold">{roleLabel[seg.role] ?? seg.role}</span>
                  <SourceBadge source={seg.source} />
                  {seg.premiumSeconds > 0 ? (
                    <span className="text-primary bg-primary/10 rounded px-1.5 py-0.5 text-[11px] font-semibold">
                      {fmtTime(seg.premiumSeconds)} AI
                    </span>
                  ) : null}
                </div>

                {scene?.onScreenText ? (
                  <p className="mt-1.5 text-sm leading-snug">&ldquo;{scene.onScreenText}&rdquo;</p>
                ) : (
                  <p className="text-muted-foreground mt-1.5 text-sm leading-snug">{seg.reason}</p>
                )}

                {scene?.voiceover ? (
                  <p className="text-muted-foreground mt-1 flex items-start gap-1.5 text-xs">
                    <Mic className="mt-0.5 size-3 shrink-0" />
                    <span className="line-clamp-2">{scene.voiceover}</span>
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <p className="text-muted-foreground mt-3 text-xs">
        A 30-second reel is not 30 seconds of AI video. Most of it is your own work.
      </p>
    </Card>
  );
}

function Tally({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "yours" | "ai" | "made";
}) {
  const cls =
    tone === "ai"
      ? "text-primary"
      : tone === "yours"
        ? "text-emerald-700 dark:text-emerald-400"
        : "text-foreground";
  return (
    <div className="bg-muted/60 rounded-lg p-2">
      <dd className={cn("text-base font-semibold tabular-nums", cls)}>{value}</dd>
      <dt className="text-muted-foreground text-[11px]">{label}</dt>
    </div>
  );
}

function SourceBadge({ source }: { source: string }) {
  const { label, kind } = sourceOf(source);
  const cls =
    kind === "ai"
      ? "bg-primary/10 text-primary"
      : kind === "yours"
        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
        : "bg-muted text-muted-foreground";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium",
        cls,
      )}
    >
      <SourceIcon source={source} /> {label}
    </span>
  );
}
