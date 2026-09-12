"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  ChevronDown,
  Coins,
  Download,
  Film,
  FolderOpen,
  HelpCircle,
  Image as ImageIcon,
  ImagePlus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type StudioMode = "images" | "videos";
type VideoMode = "video" | "talking-head";

interface Generation {
  id: number;
  mode: StudioMode;
  model: string;
  prompt: string;
  aspect: string;
  createdAt: string;
}

const IMAGE_MODELS = ["Seedream 4.5", "Midjourney v6", "DALL-E 3", "Stable Diffusion XL"];
const VIDEO_MODELS = ["Kling 3.0 Standard", "Runway Gen-3 Alpha", "Luma Dream Machine", "Pika 1.0"];

const IMAGE_ASPECTS = ["9:16", "16:9", "1:1", "4:3", "3:4"];
const VIDEO_ASPECTS = ["16:9", "9:16", "1:1"];

export function AiStudioWorkspace() {
  const [mode, setMode] = useState<StudioMode>("images");
  const [videoMode, setVideoMode] = useState<VideoMode>("video");
  const [prompt, setPrompt] = useState("");
  const [imageModel, setImageModel] = useState(IMAGE_MODELS[0]!);
  const [videoModel, setVideoModel] = useState(VIDEO_MODELS[0]!);
  const [imageAspect, setImageAspect] = useState(IMAGE_ASPECTS[0]!);
  const [videoAspect, setVideoAspect] = useState(VIDEO_ASPECTS[0]!);
  const [generations, setGenerations] = useState<Generation[]>([]);
  const activeModel = mode === "images" ? imageModel : videoModel;
  const activeModelsList = mode === "images" ? IMAGE_MODELS : VIDEO_MODELS;
  const activeAspect = mode === "images" ? imageAspect : videoAspect;
  const activeAspectsList = mode === "images" ? IMAGE_ASPECTS : VIDEO_ASPECTS;

  function generate() {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) return;
    setGenerations((items) => [
      {
        id: Date.now(),
        mode,
        model: activeModel || "",
        prompt: cleanPrompt,
        aspect: activeAspect || "",
        createdAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
      ...items,
    ]);
    setPrompt("");
  }

  const visibleGenerations = useMemo(
    () => generations.filter((item) => item.mode === mode),
    [generations, mode],
  );

  return (
    <div className="-mx-4 -my-6 min-h-[calc(100vh-3.5rem)] bg-[#f5fafc] lg:-mx-8">
      <div className="border-b border-purple-200 bg-purple-50/80 px-5 py-3 text-sm font-medium text-purple-700 lg:px-8">
        <span className="inline-flex items-center gap-2">
          <span className="flex size-4 items-center justify-center rounded-full border border-purple-500 text-[10px]">
            !
          </span>
          Free trial - 6d 7h left
        </span>
      </div>

      <div className="mx-auto flex min-h-[calc(100vh-7rem)] w-full max-w-[1500px] flex-col px-4 py-6 sm:px-6 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center rounded-full bg-slate-100 p-1 shadow-sm">
              <ModeButton active={mode === "images"} onClick={() => setMode("images")}>
                Images
              </ModeButton>
              <ModeButton active={mode === "videos"} onClick={() => setMode("videos")}>
                <span className="relative inline-flex">
                  Videos
                  <span className="absolute -top-4 left-1/2 size-3 -translate-x-1/2 rounded-full bg-fuchsia-500" />
                  <span className="absolute -bottom-4 left-1/2 size-3 -translate-x-1/2 rounded-full bg-fuchsia-500" />
                </span>
              </ModeButton>
            </div>
            <Button variant="ghost" size="icon-sm" aria-label="AI Studio help">
              <HelpCircle className="text-muted-foreground" />
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-card flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold shadow-sm">
              <Coins className="size-4 text-purple-600" /> 8 credits
            </div>
            <Button className="border-0 bg-gradient-to-r from-purple-600 to-pink-500 text-white hover:opacity-90">
              Buy more
            </Button>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center py-10 sm:py-14">
          {visibleGenerations.length === 0 ? (
            <EmptyCanvas mode={mode} />
          ) : (
            <div className="grid w-full gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleGenerations.map((item) => (
                <GenerationCard
                  key={item.id}
                  item={item}
                  onDelete={() =>
                    setGenerations((items) => items.filter((candidate) => candidate.id !== item.id))
                  }
                />
              ))}
            </div>
          )}
        </main>

        <Composer
          mode={mode}
          videoMode={videoMode}
          setVideoMode={setVideoMode}
          prompt={prompt}
          setPrompt={setPrompt}
          onGenerate={generate}
          models={activeModelsList}
          activeModel={activeModel}
          onModelChange={(model) =>
            mode === "images" ? setImageModel(model) : setVideoModel(model)
          }
          aspects={activeAspectsList}
          activeAspect={activeAspect}
          onAspectChange={(aspect) =>
            mode === "images" ? setImageAspect(aspect) : setVideoAspect(aspect)
          }
        />
      </div>

      <Button
        size="icon"
        className="fixed bottom-24 right-6 size-14 rounded-full border-0 bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-xl hover:opacity-90"
        aria-label="Open assistant"
      >
        <Wand2 className="size-6" />
      </Button>
    </div>
  );
}

function EmptyCanvas({ mode }: { mode: StudioMode }) {
  return (
    <div className="text-center">
      {mode === "images" ? (
        <ImagePlus className="mx-auto size-12 text-purple-600" />
      ) : (
        <Film className="mx-auto size-12 text-purple-600" />
      )}
      <p className="text-muted-foreground mt-5 text-base">
        {mode === "images"
          ? "No generations yet - start generating with a prompt below."
          : "No videos yet - animate an image to create one."}
      </p>
    </div>
  );
}

function GenerationCard({ item, onDelete }: { item: Generation; onDelete: () => void }) {
  return (
    <article className="bg-card overflow-hidden rounded-xl border shadow-sm">
      <div
        className={cn(
          "flex items-center justify-center bg-gradient-to-br from-purple-100 via-pink-50 to-purple-100 p-5",
          item.mode === "images" ? "aspect-[9/12]" : "aspect-video",
        )}
      >
        <div className="max-w-xs text-center">
          {item.mode === "images" ? (
            <ImageIcon className="mx-auto size-10 text-purple-600" />
          ) : (
            <Film className="mx-auto size-10 text-purple-600" />
          )}
          <p className="mt-4 text-sm font-semibold leading-relaxed">"{item.prompt}"</p>
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{item.model}</div>
            <div className="text-muted-foreground text-xs">
              {item.aspect} - created {item.createdAt}
            </div>
          </div>
          <div className="flex shrink-0 gap-1">
            <Button variant="ghost" size="icon-sm" aria-label="Download generation">
              <Download />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onDelete}
              aria-label="Delete generation"
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function ModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "relative min-w-24 rounded-full px-5 py-2 text-base font-medium transition-all",
        active
          ? "bg-card text-foreground shadow-md"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Composer({
  mode,
  videoMode,
  setVideoMode,
  prompt,
  setPrompt,
  onGenerate,
  models,
  activeModel,
  onModelChange,
  aspects,
  activeAspect,
  onAspectChange,
}: {
  mode: StudioMode;
  videoMode: VideoMode;
  setVideoMode: (mode: VideoMode) => void;
  prompt: string;
  setPrompt: (prompt: string) => void;
  onGenerate: () => void;
  models: string[];
  activeModel: string;
  onModelChange: (model: string) => void;
  aspects: string[];
  activeAspect: string;
  onAspectChange: (aspect: string) => void;
}) {
  const isVideo = mode === "videos";
  const canGenerate = prompt.trim().length > 0;

  return (
    <section className="bg-card/95 sticky bottom-5 z-20 mx-auto w-full max-w-5xl rounded-2xl border p-4 shadow-2xl backdrop-blur sm:p-5">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="bg-card hover:bg-accent absolute -top-4 left-1/2 flex h-8 min-w-[8rem] max-w-full -translate-x-1/2 items-center justify-center gap-2 whitespace-nowrap rounded-full border px-4 shadow-sm transition-colors"
            aria-label="Select model"
          >
            <span className="text-muted-foreground truncate text-xs font-medium">
              {activeModel}
            </span>
            <ChevronDown className="text-muted-foreground size-3 shrink-0" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="w-56">
          <DropdownMenuLabel>Select Model</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {models.map((m) => (
            <DropdownMenuItem
              key={m}
              onClick={() => onModelChange(m)}
              className={activeModel === m ? "bg-purple-50 font-semibold text-purple-700" : ""}
            >
              {m}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {isVideo ? (
        <div className="bg-muted mb-4 inline-flex max-w-full overflow-x-auto rounded-full p-1">
          <SubModeButton active={videoMode === "video"} onClick={() => setVideoMode("video")}>
            Video
          </SubModeButton>
          <SubModeButton
            active={videoMode === "talking-head"}
            onClick={() => setVideoMode("talking-head")}
          >
            Talking Head UGC
          </SubModeButton>
        </div>
      ) : null}

      <div className="flex gap-4">
        <button
          type="button"
          className="bg-background text-muted-foreground hover:bg-accent flex size-20 shrink-0 flex-col items-center justify-center gap-2 rounded-lg border border-dashed"
          aria-label={isVideo ? "Upload image for video" : "Upload image reference"}
        >
          {isVideo ? <ImageIcon className="size-5" /> : <Upload className="size-4" />}
          {isVideo ? (
            <span className="text-[11px] font-semibold uppercase">Image</span>
          ) : (
            <FolderOpen className="size-4" />
          )}
        </button>

        <textarea
          rows={3}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === "Enter") onGenerate();
          }}
          className="placeholder:text-muted-foreground min-h-20 flex-1 resize-none border-0 bg-transparent pt-2 text-base outline-none sm:text-lg"
          placeholder={
            isVideo
              ? "describe the motion (optional, e.g. slow zoom on the face)"
              : "e.g. man selfie"
          }
        />
      </div>

      <div className="mt-4 border-t pt-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="bg-background hover:bg-accent inline-flex h-10 max-w-full items-center gap-2 rounded-lg border px-3 text-sm font-medium shadow-sm transition-colors sm:px-4"
              >
                <span className="truncate">{activeModel}</span>
                <ChevronDown className="text-muted-foreground size-4 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel>Select Model</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {models.map((m) => (
                <DropdownMenuItem
                  key={m}
                  onClick={() => onModelChange(m)}
                  className={activeModel === m ? "bg-purple-50 font-semibold text-purple-700" : ""}
                >
                  {m}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {/* This was a hardcoded pill reading "16:9" or "9:16" whichever the mode was, while
              the aspect state, the list and the change handler were all threaded down to here
              and never used. It showed a value it did not hold and could not be changed. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="bg-background hover:bg-accent inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium shadow-sm transition-colors"
                aria-label="Select aspect ratio"
              >
                <span>{activeAspect}</span>
                <ChevronDown className="text-muted-foreground size-4 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-40">
              <DropdownMenuLabel>Aspect ratio</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {aspects.map((a) => (
                <DropdownMenuItem
                  key={a}
                  onClick={() => onAspectChange(a)}
                  className={activeAspect === a ? "bg-purple-50 font-semibold text-purple-700" : ""}
                >
                  {a}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {!isVideo ? (
            <div className="bg-muted inline-flex rounded-lg p-1">
              <SegmentedOption inactive>720p 0.5x</SegmentedOption>
              <SegmentedOption>1080p</SegmentedOption>
              <SegmentedOption>1</SegmentedOption>
              <SegmentedOption inactive>4</SegmentedOption>
            </div>
          ) : (
            <Pill>5s</Pill>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2 sm:gap-3">
            {isVideo ? (
              <p className="mr-1 text-sm text-red-600">Need 32 more credits - you have 8.</p>
            ) : null}
            <Pill>
              <Sparkles className="size-4 text-pink-500" /> Template
            </Pill>
            <Button
              className="border-0 bg-gradient-to-r from-purple-600 to-pink-500 px-5 text-sm text-white hover:opacity-90 sm:text-base"
              disabled={!canGenerate}
              onClick={onGenerate}
            >
              <Send className="size-4" />
              {isVideo ? "Generate video" : "Generate (4 credits - ~30-60s)"}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function SubModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-all",
        active
          ? "bg-card text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <button
      type="button"
      className="bg-background inline-flex h-10 max-w-full items-center gap-2 rounded-lg border px-3 text-sm font-medium shadow-sm sm:px-4"
    >
      <span className="truncate">{children}</span>
      <ChevronDown className="text-muted-foreground size-4 shrink-0" />
    </button>
  );
}

function SegmentedOption({ children, inactive }: { children: ReactNode; inactive?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "h-8 rounded-md px-3 text-sm font-semibold sm:h-9 sm:px-4",
        inactive ? "text-muted-foreground" : "bg-background text-foreground shadow-sm",
      )}
    >
      {children}
    </button>
  );
}
