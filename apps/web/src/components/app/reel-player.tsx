"use client";
import { useRef, useState } from "react";
import {
  AlertTriangle,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A vertical reel, shown as a vertical reel.
 *
 * What was here before was whatever `<video>` does by default inside a card — a wide black box on
 * desktop and a letterboxed one on mobile, with no poster, no state for "not made yet", and a
 * broken element when a signed URL had expired. This owns the 9:16 frame and every state the
 * pipeline can actually be in, so none of them look like a bug.
 */
export type ReelState = "NOT_GENERATED" | "PREVIEW" | "FINAL" | "RUNNING" | "FAILED" | "FALLBACK";

export function ReelPlayer({
  src,
  poster,
  state,
  durationSec,
  className,
  note,
}: {
  src?: string | null;
  poster?: string | null;
  state: ReelState;
  durationSec?: number | null;
  className?: string;
  note?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [loading, setLoading] = useState(false);
  const [broken, setBroken] = useState(false);

  const playable =
    Boolean(src) && !broken && (state === "PREVIEW" || state === "FINAL" || state === "FALLBACK");

  function toggle() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      setLoading(true);
      void v.play().then(
        () => setLoading(false),
        () => {
          setLoading(false);
          setBroken(true);
        },
      );
    } else v.pause();
  }

  return (
    <div className={cn("flex flex-col items-center", className)}>
      <div
        className="bg-muted relative w-full max-w-[260px] overflow-hidden rounded-2xl border shadow-sm"
        data-testid="reel-player"
        data-state={state}
      >
        {/* The 9:16 frame is held by padding, so the box is the right shape before anything loads. */}
        <div className="pb-[177.78%]" />

        {playable ? (
          <>
            <video
              ref={videoRef}
              src={src ?? undefined}
              poster={poster ?? undefined}
              playsInline
              muted={muted}
              preload="metadata"
              aria-label="Your reel"
              className="absolute inset-0 size-full object-cover"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              onError={() => setBroken(true)}
              onWaiting={() => setLoading(true)}
              onPlaying={() => setLoading(false)}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                setElapsed(v.currentTime);
                if (v.duration) setProgress((v.currentTime / v.duration) * 100);
              }}
            />
            {loading ? (
              <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                <Loader2 className="size-6 animate-spin text-white" />
              </span>
            ) : null}
            {!playing ? (
              <button
                onClick={toggle}
                aria-label="Play reel"
                className="absolute inset-0 flex items-center justify-center bg-black/15 transition-colors hover:bg-black/25"
              >
                <span className="flex size-14 items-center justify-center rounded-full bg-white/90 shadow-lg">
                  <Play className="ml-0.5 size-6 text-black" />
                </span>
              </button>
            ) : null}
          </>
        ) : (
          <Placeholder state={broken ? "FAILED" : state} />
        )}
      </div>

      {playable ? (
        <>
          <div className="mt-3 flex w-full max-w-[260px] items-center gap-2">
            <Button
              size="icon-sm"
              variant="outline"
              onClick={toggle}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause /> : <Play />}
            </Button>
            <div
              className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full"
              role="progressbar"
              aria-label="Playback position"
              aria-valuenow={Math.round(progress)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="bg-primary h-full transition-[width]"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
              {fmt(elapsed)} / {fmt(durationSec ?? videoRef.current?.duration ?? 0)}
            </span>
            <Button
              size="icon-sm"
              variant="outline"
              onClick={() => {
                setMuted((m) => !m);
                if (videoRef.current) videoRef.current.muted = !muted;
              }}
              aria-label={muted ? "Unmute" : "Mute"}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </Button>
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Play from the start"
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                v.currentTime = 0;
                void v.play();
              }}
            >
              <RotateCcw />
            </Button>
          </div>
          {note ? (
            <p className="text-muted-foreground mt-2 max-w-[260px] text-center text-xs">{note}</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function fmt(sec: number) {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Every non-playable state, drawn on purpose. A missing or expired media URL must read as a state
 * of the product, not as a browser error.
 */
function Placeholder({ state }: { state: ReelState }) {
  const map: Record<ReelState, { icon: React.ReactNode; title: string; body: string }> = {
    NOT_GENERATED: {
      icon: <Film className="size-6" />,
      title: "Not made yet",
      body: "Approve the plan and we will create it.",
    },
    RUNNING: {
      icon: <Loader2 className="size-6 animate-spin motion-reduce:animate-none" />,
      title: "Being made",
      body: "You can leave this page — your work is saved.",
    },
    FAILED: {
      icon: <AlertTriangle className="size-6" />,
      title: "Preview unavailable",
      body: "The file could not be loaded. Reload the page to try again.",
    },
    PREVIEW: { icon: null, title: "", body: "" },
    FINAL: { icon: null, title: "", body: "" },
    FALLBACK: { icon: null, title: "", body: "" },
  };
  const s = map[state];
  return (
    <div
      className="text-muted-foreground absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center"
      data-testid={`reel-placeholder-${state}`}
    >
      {s.icon}
      <p className="text-foreground text-sm font-medium">{s.title}</p>
      <p className="text-xs leading-relaxed">{s.body}</p>
    </div>
  );
}
