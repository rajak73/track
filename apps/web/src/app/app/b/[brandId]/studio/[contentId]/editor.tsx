"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  History,
  IndianRupee,
  Languages,
  Link2,
  Play,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  CONTENT_FORMAT_META,
  CONTENT_FORMATS,
  LANGUAGES,
  can,
  isClaimSafe,
  type DataSourceClass,
  type OrgRole,
} from "@growthos/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/app/status-badge";
import { ProvenanceBadge, SimulatedDataNotice } from "@/components/app/provenance-badge";
import { type ReelPlanView } from "@/components/app/reel-plan";
import { Storyboard } from "@/components/app/storyboard";
import { ReelPlayer, type ReelState } from "@/components/app/reel-player";
import { GenerationProgress, type GenerationPhase } from "@/components/app/generation-progress";
import { PageHeader } from "@/components/app/page-header";
import { ExportPanel } from "./export-panel";
import { api, waitForJob } from "@/lib/fetcher";
import { formatDateTime, labelize, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RenderConfirm } from "./render-confirm";

interface Scene {
  index: number;
  durationSec: number;
  onScreenText: string;
  voiceover: string;
  visual: string;
}
interface Version {
  id: string;
  version: number;
  language: string;
  region: string | null;
  hook: string;
  caption: string;
  script: Scene[];
  cta: string;
  hashtags: string[];
  templateKey: string | null;
  stage: string;
  previewAssetIds: string[];
  finalAssetIds: string[];
  culturalNotes: string[];
  note: string | null;
  createdAt: string;
  localizedFromId: string | null;
  /** How the reel is composed, carried over from the idea she approved (§25). */
  reelPlan?: ReelPlanView | null;
}
interface Asset {
  id: string;
  kind: string;
  url: string;
  label: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  metadata: Record<string, unknown>;
}
interface Publication {
  id: string;
  platform: string;
  status: string;
  externalUrl: string | null;
  scheduledFor: string;
  publishedAt: string | null;
  attempts: number;
  lastError: string | null;
  /** Who actually published it: MOCK means nothing left GrowthOS (§18). */
  providerKind: string;
  publishMode: string;
  socialAccount: { platform: string; handle: string };
  metrics: MetricSnapshot[];
}
interface MetricSnapshot {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  linkClicks: number;
  whatsappClicks: number;
  /** REAL means a platform reported it; anything else means nobody measured it. */
  sourceClass: DataSourceClass;
}
export interface ContentView {
  id: string;
  title: string;
  format: string;
  language: string;
  status: string;
  scheduledAt: string | null;
  timezone: string;
  publishedAt: string | null;
  attributionCode: string;
  aiGenerated: boolean;
  generationCredits: number;
  generationCostUsd: number;
  /** What actually produced the final render — see generation.ts. */
  provenance?: {
    renderer?: string;
    premiumFallback?: boolean;
    premiumSecondsPlanned?: number;
  } | null;
  currentVersionId: string | null;
  currentVersion: Version | null;
  versions: Version[];
  assets: Asset[];
  publications: Publication[];
  trackingLinks: {
    id: string;
    code: string;
    kind: string;
    destinationUrl: string;
    clicks: number;
    label: string | null;
  }[];
  opportunity: {
    hook: string;
    concept: string;
    reason: string;
    trend: { id: string; title: string; trendStatus: string } | null;
  } | null;
  templates: { key: string; name: string; description: string; credits: number }[];
}

/** The editable fields of a version, in the shape the form holds them. */
function formFrom(v: ContentView["currentVersion"]) {
  return {
    hook: v?.hook ?? "",
    caption: v?.caption ?? "",
    cta: v?.cta ?? "",
    hashtags: (v?.hashtags ?? []).join(" "),
    script: (v?.script ?? []) as Scene[],
    templateKey: v?.templateKey ?? "",
  };
}

export function ContentEditor({
  brandId,
  item,
  accounts,
  role,
  timezone,
  trackingBase,
  languages,
  demoMode,
  mode,
}: {
  brandId: string;
  item: ContentView;
  accounts: { id: string; platform: string; handle: string }[];
  role: string;
  timezone: string;
  trackingBase: string;
  languages: string[];
  /** Generated media in a demo workspace is simulated; the storyboard says so. */
  demoMode?: boolean;
  /** BUSINESS or CREATOR — decides the storyboard's vocabulary, nothing else. */
  mode?: string;
}) {
  const router = useRouter();
  const v = item.currentVersion;
  const [form, setForm] = useState(() => formFrom(v));

  /**
   * Re-sync the editor when the server produces a new version.
   *
   * `useState` snapshots the version once. Regenerate and Localize create a NEW version on the
   * server and `router.refresh()` re-renders with it — but the form kept the old text, so the
   * owner pressed the AI button, saw a success toast, and watched nothing change. Worse, `dirty`
   * then compared her stale text against the new version, so the next Save wrote the old hook
   * straight over the AI's. This is React's documented "adjust state when a prop changes"
   * pattern: it re-renders immediately, before anything is painted.
   */
  const [syncedVersionId, setSyncedVersionId] = useState(v?.id ?? null);
  if (v && v.id !== syncedVersionId) {
    setSyncedVersionId(v.id);
    setForm(formFrom(v));
  }
  const [busy, setBusy] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [localizeOpen, setLocalizeOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  // Read from the same matrix the server enforces (§32). A hand-written role list here meant a
  // form that looked editable to an EDITOR and rejected every save it made.
  const canEdit = can(role as OrgRole, "content:update");
  const canApprove = can(role as OrgRole, "content:approve");
  const dirty = v
    ? form.hook !== v.hook ||
      form.caption !== v.caption ||
      form.cta !== v.cta ||
      form.hashtags !== v.hashtags.join(" ") ||
      JSON.stringify(form.script) !== JSON.stringify(v.script) ||
      (form.templateKey || null) !== v.templateKey
    : false;
  const assetsOf = (ids: string[]) =>
    ids.map((id) => item.assets.find((a) => a.id === id)).filter((a): a is Asset => Boolean(a));
  const previews = v ? assetsOf(v.previewAssetIds) : [];
  const finals = v ? assetsOf(v.finalAssetIds) : [];
  /**
   * Which of the player's states this content is actually in, from what the record already says.
   * FALLBACK is a finished reel that no premium provider contributed to — a real outcome with its
   * own explanation, not a failure.
   */
  const reelState: ReelState = finals.length
    ? item.provenance?.premiumFallback
      ? "FALLBACK"
      : "FINAL"
    : busy === "render"
      ? "RUNNING"
      : previews.length
        ? "PREVIEW"
        : "NOT_GENERATED";
  const generationPhase: GenerationPhase = busy === "render" ? "RUNNING" : "IDLE";
  const video = finals.find((a) => a.kind === "VIDEO");
  const finalImages = finals.filter((a) => a.kind === "IMAGE" && a.metadata?.role !== "cover");
  const isVideo = CONTENT_FORMAT_META[item.format]?.isVideo;
  const locked = item.status === "PUBLISHED" || item.status === "PUBLISHING";

  /**
   * Runs an AI action that will replace the creative with a new version.
   *
   * Regenerating builds from what is SAVED, so unsaved edits would simply vanish. Rather than
   * discard them silently — or block the owner behind a dialog she has to interpret — anything
   * she has typed is committed as a version first, so nothing is ever lost.
   */
  async function runReplacing(key: string, fn: () => Promise<void>, success?: string) {
    const hadUnsaved = dirty;
    await run(
      key,
      async () => {
        if (hadUnsaved) await saveVersion();
        await fn();
      },
      hadUnsaved && success ? `${success} — your unsaved edits were saved first` : success,
    );
  }

  /** Commits the form as a new version. Shared by the Save button and by runReplacing. */
  async function saveVersion() {
    await api(`/api/brands/${brandId}/content/${item.id}/version`, {
      method: "PATCH",
      json: {
        hook: form.hook,
        caption: form.caption,
        cta: form.cta,
        hashtags: form.hashtags.split(/\s+/).filter(Boolean),
        script: form.script,
        templateKey: form.templateKey || undefined,
      },
    });
  }

  async function run(key: string, fn: () => Promise<void>, success?: string) {
    setBusy(key);
    try {
      await fn();
      if (success) toast.success(success);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }
  const post = (path: string, json?: unknown) =>
    api(`/api/brands/${brandId}/content/${item.id}${path}`, { method: "POST", json });
  const runJob = async (path: string, json?: unknown) => {
    const job = await api<{ id: string }>(`/api/brands/${brandId}/content/${item.id}${path}`, {
      method: "POST",
      json,
    });
    const done = await waitForJob(job.id);
    if (done.status !== "SUCCESS") throw new Error(done.error ?? "Job failed");
    return done.result;
  };

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href={`/app/b/${brandId}/studio`} className="hover:underline">
            ← Your content
          </Link>
        }
        title={item.title}
        description={
          <span className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={item.status} />
            <Badge variant="outline">{labelize(item.format)}</Badge>
            <Badge variant="outline">{labelize(v?.language ?? item.language)}</Badge>
            {v ? (
              <Badge variant="muted">
                v{v.version} · {v.stage}
              </Badge>
            ) : null}
            {/* Whether the owner's typing is safe is not something she should have to infer. */}
            {dirty ? (
              <Badge variant="warning" data-testid="unsaved-changes">
                Unsaved changes
              </Badge>
            ) : v ? (
              <Badge variant="success" data-testid="all-saved">
                Saved
              </Badge>
            ) : null}
            <span className="text-xs">{item.generationCredits} credits used</span>
          </span>
        }
        actions={
          <>
            {/* §23. Once it is out, the question stops being "what does it say" and becomes
                "what did it earn". */}
            {item.publishedAt ? (
              <Button variant="outline" size="sm" asChild>
                <Link
                  href={`/app/b/${brandId}/studio/${item.id}/results`}
                  data-testid="see-results"
                >
                  <IndianRupee /> What this earned
                </Link>
              </Button>
            ) : null}
            {canEdit && !locked ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  run(
                    "dup",
                    async () => {
                      const c = (await post("/duplicate")) as { id: string };
                      router.push(`/app/b/${brandId}/studio/${c.id}`);
                    },
                    "Duplicated",
                  )
                }
                loading={busy === "dup"}
              >
                <Copy /> Duplicate
              </Button>
            ) : null}
            {canEdit && locked ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  run(
                    "dup",
                    async () => {
                      const c = (await post("/duplicate")) as { id: string };
                      router.push(`/app/b/${brandId}/studio/${c.id}`);
                    },
                    "Duplicated",
                  )
                }
                loading={busy === "dup"}
              >
                <Copy /> Duplicate
              </Button>
            ) : null}
            {canEdit && item.status !== "PUBLISHED" ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => {
                  if (confirm("Delete this content and all versions?"))
                    void run(
                      "del",
                      async () => {
                        await api(`/api/brands/${brandId}/content/${item.id}`, {
                          method: "DELETE",
                        });
                        router.push(`/app/b/${brandId}/studio`);
                      },
                      "Deleted",
                    );
                }}
                loading={busy === "del"}
              >
                <Trash2 />
              </Button>
            ) : null}
          </>
        }
      />

      {/*
        `*:min-w-0` is load-bearing. A grid child defaults to min-width:auto, so the tab strip —
        which sizes to its four triggers — pushed the whole column wider than the phone rather
        than scrolling inside itself, and TabsList's own max-w-full had nothing to resolve
        against. Found by sweeping breakpoints, not by reading this line.
      */}
      <div className="grid gap-6 *:min-w-0 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Tabs defaultValue="edit">
            <TabsList>
              <TabsTrigger value="edit">Edit</TabsTrigger>
              <TabsTrigger value="script">Script & storyboard</TabsTrigger>
              <TabsTrigger value="versions">Versions ({item.versions.length})</TabsTrigger>
              <TabsTrigger value="publishing">Publishing</TabsTrigger>
            </TabsList>

            <TabsContent value="edit">
              <Card>
                <CardContent className="space-y-4 pt-5">
                  <div className="space-y-1.5">
                    <Label>Hook</Label>
                    <div className="flex gap-2">
                      <Input
                        value={form.hook}
                        onChange={(e) => setForm({ ...form, hook: e.target.value })}
                        disabled={!canEdit || locked}
                        data-testid="hook-input"
                      />
                      {canEdit && !locked ? (
                        <Button
                          variant="outline"
                          size="icon"
                          title="Regenerate hook"
                          aria-label="Regenerate hook"
                          data-testid="regenerate-hook"
                          onClick={() =>
                            runReplacing(
                              "hook",
                              async () => {
                                await post("/regenerate", { part: "hook" });
                              },
                              "New hook generated",
                            )
                          }
                          loading={busy === "hook"}
                        >
                          <RefreshCw />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Caption</Label>
                    <div className="flex gap-2">
                      <Textarea
                        rows={6}
                        value={form.caption}
                        onChange={(e) => setForm({ ...form, caption: e.target.value })}
                        disabled={!canEdit || locked}
                      />
                      {canEdit && !locked ? (
                        <Button
                          variant="outline"
                          size="icon"
                          title="Regenerate caption"
                          aria-label="Regenerate caption"
                          data-testid="regenerate-caption"
                          onClick={() =>
                            runReplacing(
                              "caption",
                              async () => {
                                await post("/regenerate", { part: "caption" });
                              },
                              "Caption rewritten",
                            )
                          }
                          loading={busy === "caption"}
                        >
                          <RefreshCw />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>CTA</Label>
                      <Input
                        value={form.cta}
                        onChange={(e) => setForm({ ...form, cta: e.target.value })}
                        disabled={!canEdit || locked}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Hashtags</Label>
                      <Input
                        value={form.hashtags}
                        onChange={(e) => setForm({ ...form, hashtags: e.target.value })}
                        disabled={!canEdit || locked}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Template</Label>
                      <Select
                        value={form.templateKey}
                        onChange={(e) => setForm({ ...form, templateKey: e.target.value })}
                        disabled={!canEdit || locked}
                      >
                        {item.templates.map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.name} — {t.description} ({t.credits} cr)
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Format</Label>
                      <Select
                        value={item.format}
                        disabled={!canEdit || locked}
                        onChange={(e) =>
                          run(
                            "format",
                            async () => {
                              await post("/format", { format: e.target.value });
                            },
                            "Format changed — new version created",
                          )
                        }
                      >
                        {CONTENT_FORMATS.map((f) => (
                          <option key={f} value={f}>
                            {labelize(f)} · {CONTENT_FORMAT_META[f]?.baseCredits} cr
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  {canEdit && !locked ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        onClick={() => run("save", saveVersion, "Saved as a new version")}
                        disabled={!dirty}
                        loading={busy === "save"}
                        data-testid="save-version"
                      >
                        <Save /> Save as new version
                      </Button>
                      <Button variant="outline" onClick={() => setLocalizeOpen(true)}>
                        <Languages /> Localize
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() =>
                          runReplacing(
                            "all",
                            async () => {
                              await post("/regenerate", { part: "all" });
                            },
                            "Regenerated entire creative",
                          )
                        }
                        loading={busy === "all"}
                      >
                        <Sparkles /> Regenerate all
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="script">
              <Card>
                <CardHeader>
                  <CardTitle>Storyboard</CardTitle>
                  <CardDescription>
                    Scene-by-scene on-screen text, voiceover and visual direction. Preview frames
                    are low-res; final render uses 1080×1920.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {form.script.map((s, i) => (
                    <div
                      key={i}
                      className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[96px_1fr]"
                    >
                      <div className="bg-muted overflow-hidden rounded-md">
                        {previews[i] ? (
                          <img src={previews[i]!.url} alt="" className="w-full" />
                        ) : (
                          <div className="text-muted-foreground flex h-full min-h-[120px] items-center justify-center text-xs">
                            Scene {i + 1}
                          </div>
                        )}
                      </div>
                      <div className="grid gap-2">
                        <div className="text-muted-foreground flex items-center gap-2 text-xs">
                          <span className="text-foreground font-semibold">Scene {i + 1}</span>
                          <Input
                            type="number"
                            step="0.5"
                            min={0.5}
                            max={60}
                            className="h-7 w-20"
                            value={s.durationSec}
                            disabled={!canEdit || locked}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                script: form.script.map((x, j) =>
                                  j === i ? { ...x, durationSec: Number(e.target.value) } : x,
                                ),
                              })
                            }
                          />{" "}
                          sec
                        </div>
                        <Input
                          value={s.onScreenText}
                          placeholder="On-screen text"
                          disabled={!canEdit || locked}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              script: form.script.map((x, j) =>
                                j === i ? { ...x, onScreenText: e.target.value } : x,
                              ),
                            })
                          }
                        />
                        <Input
                          value={s.voiceover}
                          placeholder="Voiceover"
                          disabled={!canEdit || locked}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              script: form.script.map((x, j) =>
                                j === i ? { ...x, voiceover: e.target.value } : x,
                              ),
                            })
                          }
                        />
                        <Input
                          value={s.visual}
                          placeholder="Visual direction"
                          disabled={!canEdit || locked}
                          className="text-muted-foreground"
                          onChange={(e) =>
                            setForm({
                              ...form,
                              script: form.script.map((x, j) =>
                                j === i ? { ...x, visual: e.target.value } : x,
                              ),
                            })
                          }
                        />
                      </div>
                    </div>
                  ))}
                  {canEdit && !locked ? (
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setForm({
                            ...form,
                            script: [
                              ...form.script,
                              {
                                index: form.script.length,
                                durationSec: 3,
                                onScreenText: "",
                                voiceover: "",
                                visual: "",
                              },
                            ],
                          })
                        }
                      >
                        Add scene
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          runReplacing(
                            "script",
                            async () => {
                              await post("/regenerate", { part: "script" });
                            },
                            "Script regenerated",
                          )
                        }
                        loading={busy === "script"}
                      >
                        <RefreshCw /> Regenerate script
                      </Button>
                      {dirty ? (
                        <Button
                          size="sm"
                          onClick={() =>
                            run(
                              "save",
                              async () => {
                                await api(`/api/brands/${brandId}/content/${item.id}/version`, {
                                  method: "PATCH",
                                  json: { script: form.script, note: "Storyboard edit" },
                                });
                              },
                              "Saved",
                            )
                          }
                          loading={busy === "save"}
                        >
                          <Save /> Save
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                  {v?.culturalNotes.length ? (
                    <div className="bg-accent/60 rounded-lg p-3 text-xs">
                      <div className="mb-1 font-semibold">Localization notes</div>
                      <ul className="list-disc pl-4">
                        {v.culturalNotes.map((n) => (
                          <li key={n}>{n}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="versions">
              <Card>
                <CardContent className="divide-y pt-2">
                  {item.versions.map((ver) => (
                    <div
                      key={ver.id}
                      className={cn(
                        "flex items-center justify-between gap-3 py-3",
                        ver.id === item.currentVersionId && "bg-primary/5 -mx-5 px-5",
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm">
                          <History className="text-muted-foreground size-3.5" />
                          <b>v{ver.version}</b>
                          <Badge variant={ver.stage === "FINAL" ? "success" : "muted"}>
                            {ver.stage}
                          </Badge>
                          <Badge variant="outline">{labelize(ver.language)}</Badge>
                          {ver.id === item.currentVersionId ? <Badge>current</Badge> : null}
                        </div>
                        <div className="text-muted-foreground mt-0.5 truncate text-xs">
                          {ver.note ?? "—"} · {timeAgo(ver.createdAt)} · “{ver.hook}”
                        </div>
                      </div>
                      {ver.id !== item.currentVersionId && canEdit && !locked ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            run(
                              `act-${ver.id}`,
                              async () => {
                                await post(`/version/${ver.id}/activate`);
                              },
                              `Version ${ver.version} is now current`,
                            )
                          }
                          loading={busy === `act-${ver.id}`}
                        >
                          Use this
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="publishing">
              <Card>
                <CardHeader>
                  <CardTitle>Publications</CardTitle>
                  <CardDescription>
                    Each account gets its own idempotent publication with retries and metrics.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {item.publications.length === 0 ? (
                    <p className="text-muted-foreground text-sm">Not scheduled yet.</p>
                  ) : (
                    item.publications.map((p) => (
                      <div key={p.id} className="rounded-lg border p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{p.platform}</Badge>
                          <span>@{p.socialAccount.handle}</span>
                          <StatusBadge status={p.status} />
                          <span className="text-muted-foreground text-xs">
                            {p.publishedAt
                              ? `Published ${formatDateTime(p.publishedAt, timezone)}`
                              : `Scheduled ${formatDateTime(p.scheduledFor, timezone)}`}{" "}
                            · attempts {p.attempts}
                          </span>
                          {p.externalUrl && p.providerKind !== "MOCK" ? (
                            <a
                              href={p.externalUrl}
                              className="text-primary ml-auto inline-flex items-center gap-1 text-xs hover:underline"
                              target="_blank"
                              rel="noreferrer"
                            >
                              <ExternalLink className="size-3" /> View post
                            </a>
                          ) : null}
                        </div>
                        {p.lastError ? (
                          <p className="text-destructive mt-1 text-xs">{p.lastError}</p>
                        ) : null}
                        {p.providerKind === "MOCK" && p.status === "PUBLISHED" ? (
                          <SimulatedDataNotice
                            className="mt-2"
                            data-testid="mock-publication-notice"
                          >
                            Nothing was posted to {labelize(p.platform)}. This account is a demo
                            connection, so the post exists only inside GrowthOS. Connect the real
                            account from Connections to publish for a customer to see.
                          </SimulatedDataNotice>
                        ) : null}
                        {p.metrics[0] ? <MetricGrid snapshot={p.metrics[0]} /> : null}
                        {(p.status === "FAILED" || p.status === "RETRYING") && canEdit ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-2"
                            onClick={() =>
                              run(
                                `retry-${p.id}`,
                                async () => {
                                  await post(`/publications/${p.id}/retry`);
                                },
                                "Retry queued",
                              )
                            }
                            loading={busy === `retry-${p.id}`}
                          >
                            <RefreshCw /> Retry now
                          </Button>
                        ) : null}
                      </div>
                    ))
                  )}
                  <div className="bg-muted rounded-lg p-3 text-xs">
                    <div className="mb-1 flex items-center gap-1 font-semibold">
                      <Link2 className="size-3.5" /> Tracking links
                    </div>
                    {item.trackingLinks.length === 0 ? (
                      <p className="text-muted-foreground">
                        Add a WhatsApp or website link to attribute leads and revenue to this post.
                      </p>
                    ) : (
                      item.trackingLinks.map((l) => (
                        <div key={l.id} className="flex items-center justify-between gap-2 py-1">
                          <span className="truncate">
                            <Badge variant="outline" className="mr-1">
                              {l.kind}
                            </Badge>
                            <code>
                              {trackingBase}
                              {l.code}
                            </code>
                          </span>
                          <span className="text-muted-foreground shrink-0">{l.clicks} clicks</span>
                        </div>
                      ))
                    )}
                    {canEdit ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-2"
                        onClick={() => setLinkOpen(true)}
                      >
                        Add tracking link
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        <div className="space-y-4">
          <Card className="overflow-hidden">
            {/*
              A reel is 9:16, so it is shown 9:16 — by the player that owns every state the
              pipeline can be in. A still-image format keeps the simple square frame.
            */}
            {isVideo ? (
              <div className="p-4">
                <ReelPlayer
                  src={video?.url}
                  poster={finals.find((a) => a.metadata?.role === "cover")?.url ?? previews[0]?.url}
                  state={reelState}
                  durationSec={item.currentVersion?.script?.reduce(
                    (a, sc) => a + (sc.durationSec || 0),
                    0,
                  )}
                  note={
                    reelState === "FALLBACK"
                      ? "Made from your own photos and templates. No premium seconds were used."
                      : undefined
                  }
                />
              </div>
            ) : (
              <div className="bg-muted aspect-square">
                {finalImages[0] ? (
                  <img src={finalImages[0].url} alt="" className="h-full w-full object-contain" />
                ) : previews[0] ? (
                  <img
                    src={previews[0].url}
                    alt=""
                    className="h-full w-full object-contain opacity-90"
                  />
                ) : (
                  <div className="text-muted-foreground flex h-full items-center justify-center text-sm">
                    Not made yet
                  </div>
                )}
              </div>
            )}
            <CardContent className="space-y-2 pt-3 text-xs">
              {finals.length ? (
                <div className="flex items-center gap-1 text-emerald-600">
                  <Check className="size-3.5" /> Ready to post
                </div>
              ) : (
                <div className="text-muted-foreground">
                  This is a rough preview. The finished version is{" "}
                  {isVideo ? "a full-size vertical video" : "full-size images"}.
                </div>
              )}
              {finalImages.length > 1 ? (
                <div className="flex gap-1 overflow-x-auto">
                  {finalImages.map((a) => (
                    <img key={a.id} src={a.url} alt="" className="h-14 w-14 rounded object-cover" />
                  ))}
                </div>
              ) : previews.length > 1 ? (
                <div className="flex gap-1 overflow-x-auto">
                  {previews.map((a) => (
                    <img key={a.id} src={a.url} alt="" className="h-14 rounded object-cover" />
                  ))}
                </div>
              ) : null}
              {item.aiGenerated ? (
                <div className="text-muted-foreground">
                  Labelled “AI-assisted content”. Provenance stored on the item.
                </div>
              ) : null}
            </CardContent>
          </Card>

          {(v?.stage === "FINAL" || item.format === "TEXT_POST") && canApprove ? (
            <ExportPanel
              brandId={brandId}
              contentId={item.id}
              alreadyPublished={item.status === "PUBLISHED"}
            />
          ) : null}

          <GenerationProgress
            phase={generationPhase}
            fellBackToTemplate={item.provenance?.premiumFallback ?? false}
          />

          {/* The plan she approved follows the reel into the editor — but folded away by
              default (§6). Six segments named HOOK, PROBLEM, DEMO, PROOF, BENEFITS, CTA is
              video-production vocabulary, and it was the first thing on screen after "your reel
              is being made". Anyone who wants it is one click away; nobody has to learn it to
              use the product. */}
          {v?.reelPlan?.segments?.length ? (
            <details className="rounded-xl border p-4" data-testid="storyboard-details">
              <summary className="cursor-pointer list-none text-sm font-medium">
                <span className="text-primary hover:underline">See how this reel is built</span>
                {/* The production detail folds away; the spend does not (§7). What this costs her
                    is the one thing on this panel she is being asked to agree to, so it stays on
                    screen whether or not she opens anything. */}
                <span
                  className="text-muted-foreground ml-2 text-xs font-normal"
                  data-testid="storyboard-summary"
                >
                  {Math.round(v.reelPlan.totalDurationSec)}s ·{" "}
                  {v.reelPlan.premiumSeconds > 0
                    ? `uses ${v.reelPlan.premiumSeconds}s of your premium AI allowance`
                    : "no premium AI — built from your own footage and templates"}
                </span>
              </summary>
              <div className="mt-4">
                <Storyboard
                  segments={v.reelPlan.segments}
                  totalDurationSec={v.reelPlan.totalDurationSec}
                  premiumSeconds={v.reelPlan.premiumSeconds}
                  scenes={v.script}
                  assets={item.assets}
                  demo={demoMode}
                  mode={mode}
                />
              </div>
            </details>
          ) : null}

          {/* §20. The render truthfully falls back when no premium provider answers; saying so is
              the difference between a calm explanation and the owner wondering why her "premium"
              reel looks like a slideshow. */}
          {item.provenance?.premiumFallback ? (
            <Card className="border-warning/40 bg-warning/5 p-4" data-testid="premium-fallback">
              <div className="text-sm font-semibold">Made without premium footage</div>
              <p className="text-muted-foreground mt-1 text-sm">
                Premium AI video wasn&apos;t available, so we built this reel from your own photos
                and templates instead. You have not been charged for premium seconds.
              </p>
            </Card>
          ) : null}

          <Card className="p-4">
            <div className="text-sm font-semibold">Next step</div>
            <div className="mt-3 space-y-2">
              {v && v.stage !== "FINAL" && item.format !== "TEXT_POST" && canApprove && !locked ? (
                <RenderConfirm
                  brandId={brandId}
                  contentId={item.id}
                  baseCredits={CONTENT_FORMAT_META[item.format]?.baseCredits ?? 0}
                  busy={busy === "render"}
                  onRender={() =>
                    run(
                      "render",
                      async () => {
                        await runJob("/render");
                      },
                      "Final creative rendered",
                    )
                  }
                />
              ) : null}
              {(v?.stage === "FINAL" || item.format === "TEXT_POST") &&
              ["NEEDS_APPROVAL", "APPROVED", "DRAFT", "FAILED"].includes(item.status) &&
              canApprove ? (
                <>
                  {item.status === "NEEDS_APPROVAL" ? (
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() =>
                        run(
                          "approve",
                          async () => {
                            await post("/approve");
                          },
                          "Approved",
                        )
                      }
                      loading={busy === "approve"}
                    >
                      <Check /> Approve content
                    </Button>
                  ) : null}
                  <Button
                    className="w-full"
                    onClick={() => setScheduleOpen(true)}
                    disabled={accounts.length === 0}
                    data-testid="schedule-open"
                  >
                    <CalendarClock /> Schedule
                  </Button>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => setScheduleOpen(true)}
                    disabled={accounts.length === 0}
                  >
                    <Send /> Publish now
                  </Button>
                  {accounts.length === 0 ? (
                    <p className="text-muted-foreground text-xs">
                      Connect a social account in Integrations first.
                    </p>
                  ) : null}
                </>
              ) : null}
              {item.status === "SCHEDULED" && canEdit ? (
                <>
                  <p className="text-muted-foreground text-xs">
                    Scheduled for {formatDateTime(item.scheduledAt, timezone)} ({timezone}).
                  </p>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => setScheduleOpen(true)}
                  >
                    <CalendarClock /> Reschedule
                  </Button>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() =>
                      run(
                        "now",
                        async () => {
                          await runJob("/publish-now");
                        },
                        "Published",
                      )
                    }
                    loading={busy === "now"}
                    data-testid="publish-now"
                  >
                    <Play /> Publish now
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-destructive w-full"
                    onClick={() =>
                      run(
                        "cancel",
                        async () => {
                          await post("/cancel");
                        },
                        "Schedule cancelled",
                      )
                    }
                    loading={busy === "cancel"}
                  >
                    <XCircle /> Cancel schedule
                  </Button>
                </>
              ) : null}
              {item.status === "PUBLISHED" ? (
                <p className="text-muted-foreground text-sm">
                  Published {formatDateTime(item.publishedAt, timezone)}. Metrics sync every 15
                  minutes; leads and revenue attribute via the tracking links.
                </p>
              ) : null}
              {item.status === "PUBLISHING" ? (
                <p className="text-muted-foreground text-sm">Publishing in progress…</p>
              ) : null}
            </div>
          </Card>

          {item.opportunity ? (
            <Card className="p-4 text-xs">
              <div className="text-sm font-semibold">Origin</div>
              <p className="text-muted-foreground mt-1">{item.opportunity.reason}</p>
              {item.opportunity.trend ? (
                <Link
                  href={`/app/b/${brandId}/trends/${item.opportunity.trend.id}`}
                  className="text-primary mt-2 block hover:underline"
                >
                  Trend: {item.opportunity.trend.title}
                </Link>
              ) : null}
            </Card>
          ) : null}
        </div>
      </div>

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule or publish</DialogTitle>
            <DialogDescription>
              Times are in {timezone}. Mock publishers are used until Meta/YouTube credentials are
              configured.
            </DialogDescription>
          </DialogHeader>
          <ScheduleForm
            accounts={accounts}
            timezone={timezone}
            onSchedule={(when, ids) => {
              setScheduleOpen(false);
              void run(
                "schedule",
                async () => {
                  await post("/schedule", { scheduledAt: when, timezone, socialAccountIds: ids });
                },
                "Scheduled",
              );
            }}
            onNow={(ids) => {
              setScheduleOpen(false);
              void run(
                "now",
                async () => {
                  await post("/schedule", {
                    scheduledAt: new Date().toISOString(),
                    timezone,
                    socialAccountIds: ids,
                  });
                  await runJob("/publish-now");
                },
                "Published",
              );
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={localizeOpen} onOpenChange={setLocalizeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Localize</DialogTitle>
            <DialogDescription>
              Cultural adaptation, not literal translation: idioms, ₹ pricing, local CTAs and tone.
              Creates a new version linked to this one.
            </DialogDescription>
          </DialogHeader>
          <LocalizeForm
            languages={languages}
            current={v?.language ?? "en"}
            onSubmit={(language, region) => {
              setLocalizeOpen(false);
              void runReplacing(
                "loc",
                async () => {
                  await runJob("/localize", { language, region: region || undefined });
                },
                `Localized to ${LANGUAGES[language]?.name ?? language}`,
              );
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add tracking link</DialogTitle>
            <DialogDescription>
              The short link is appended to the caption and attributes clicks, leads and revenue to
              this post.
            </DialogDescription>
          </DialogHeader>
          <LinkForm
            onSubmit={(kind, destinationUrl, label) => {
              setLinkOpen(false);
              void run(
                "link",
                async () => {
                  await post("/tracking-link", { kind, destinationUrl, label });
                },
                "Tracking link created",
              );
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ScheduleForm({
  accounts,
  timezone,
  onSchedule,
  onNow,
}: {
  accounts: { id: string; platform: string; handle: string }[];
  timezone: string;
  onSchedule: (isoLocal: string, ids: string[]) => void;
  onNow: (ids: string[]) => void;
}) {
  const [ids, setIds] = useState<string[]>(accounts.map((a) => a.id));
  const d = new Date(Date.now() + 60 * 60_000);
  const [when, setWhen] = useState(
    new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16),
  );
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label>Accounts</Label>
        <div className="flex flex-wrap gap-2">
          {accounts.map((a) => {
            const on = ids.includes(a.id);
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setIds(on ? ids.filter((x) => x !== a.id) : [...ids, a.id])}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs",
                  on ? "border-primary bg-primary/10 text-primary" : "",
                )}
              >
                {a.platform} · @{a.handle}
              </button>
            );
          })}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Date & time ({timezone})</Label>
        <Input
          type="datetime-local"
          value={when}
          onChange={(e) => setWhen(e.target.value)}
          data-testid="schedule-datetime"
        />
      </div>
      <div className="flex gap-2">
        <Button
          className="flex-1"
          disabled={!ids.length}
          onClick={() => onSchedule(new Date(when).toISOString(), ids)}
          data-testid="schedule-confirm"
        >
          <CalendarClock /> Schedule
        </Button>
        <Button
          variant="secondary"
          className="flex-1"
          disabled={!ids.length}
          onClick={() => onNow(ids)}
          data-testid="publish-now-confirm"
        >
          <Send /> Publish now
        </Button>
      </div>
    </div>
  );
}

function LocalizeForm({
  languages,
  current,
  onSubmit,
}: {
  languages: string[];
  current: string;
  onSubmit: (language: string, region: string) => void;
}) {
  const options = Object.values(LANGUAGES).filter((l) => l.enabled && l.code !== current);
  const [language, setLanguage] = useState(
    options.find((l) => languages.includes(l.code))?.code ?? options[0]?.code ?? "hinglish",
  );
  const [region, setRegion] = useState("");
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label>Target language</Label>
        <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
          {options.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name} {l.nativeName !== l.name ? `(${l.nativeName})` : ""}
            </option>
          ))}
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Region / city (optional)</Label>
        <Input
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          placeholder="Delhi NCR, Hyderabad, Tier-2 North"
        />
      </div>
      <Button
        className="w-full"
        onClick={() => onSubmit(language, region)}
        data-testid="localize-confirm"
      >
        <Languages /> Localize
      </Button>
    </div>
  );
}

function LinkForm({
  onSubmit,
}: {
  onSubmit: (kind: string, destinationUrl: string, label: string) => void;
}) {
  const [kind, setKind] = useState("WHATSAPP");
  const [dest, setDest] = useState("");
  const [label, setLabel] = useState("");
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label>Type</Label>
        <Select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="WHATSAPP">WhatsApp click-to-chat</option>
          <option value="WEBSITE">Website (UTM tagged)</option>
          <option value="LEAD_FORM">Lead form</option>
          <option value="CUSTOM">Custom</option>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>{kind === "WHATSAPP" ? "WhatsApp number" : "Destination URL"}</Label>
        <Input
          value={dest}
          onChange={(e) => setDest(e.target.value)}
          placeholder={kind === "WHATSAPP" ? "919876543210" : "https://yourbrand.in/offer"}
        />
      </div>
      <div className="space-y-1.5">
        <Label>Label</Label>
        <Input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Diwali offer"
        />
      </div>
      <Button className="w-full" disabled={!dest} onClick={() => onSubmit(kind, dest, label)}>
        Create link
      </Button>
    </div>
  );
}

/**
 * A publication's latest metrics, split by who counted them (§18).
 *
 * Reach and engagement come from the platform — when a mock publisher stood in for it, nobody
 * measured them and they are labelled rather than printed as fact. Clicks and WhatsApp taps are
 * counted by our own redirect before the customer ever reaches the platform, so they are real
 * whoever published the post, and they stay unqualified.
 */
function MetricGrid({ snapshot }: { snapshot: MetricSnapshot }) {
  const measured = isClaimSafe(snapshot.sourceClass);
  const reach = {
    views: snapshot.views,
    likes: snapshot.likes,
    comments: snapshot.comments,
    shares: snapshot.shares,
    saves: snapshot.saves,
  };
  const ours = { clicks: snapshot.linkClicks, whatsapp: snapshot.whatsappClicks };
  return (
    <div className="mt-2 space-y-2" data-testid="publication-metrics">
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground text-xs">Reach on the platform</span>
        <ProvenanceBadge sourceClass={snapshot.sourceClass} />
      </div>
      <div className="grid grid-cols-5 gap-2 text-center text-xs">
        {Object.entries(reach).map(([k, val]) => (
          <div key={k} className="bg-muted rounded p-1.5">
            <div className={cn("font-semibold", !measured && "text-muted-foreground")}>
              {measured ? val : "—"}
            </div>
            <div className="text-muted-foreground">{k}</div>
          </div>
        ))}
      </div>
      <div className="text-muted-foreground text-xs">Counted by GrowthOS</div>
      <div className="grid grid-cols-2 gap-2 text-center text-xs">
        {Object.entries(ours).map(([k, val]) => (
          <div key={k} className="bg-muted rounded p-1.5">
            <div className="font-semibold">{val}</div>
            <div className="text-muted-foreground">{k}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
