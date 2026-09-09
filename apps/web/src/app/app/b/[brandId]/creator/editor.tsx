"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Check, CircleAlert, Plus, X } from "lucide-react";
import {
  CONTENT_PILLAR_LIST,
  CREATOR_GOAL_LIST,
  CREATOR_NICHE_LIST,
  CREATOR_PLATFORMS,
  POSTING_FREQUENCIES,
  POSTING_FREQUENCY_COPY,
} from "@growthos/shared";
import type { ContentPillarView, CreatorProfileView, CreatorReadiness } from "@growthos/core";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { api } from "@/lib/fetcher";
import { cn } from "@/lib/utils";

/**
 * The creator's profile, editable in place.
 *
 * Split into two saves rather than one, because they are two permissions: changing the niche is
 * channel configuration (brand:update) and editing pillars is ordinary editorial work
 * (pillar:manage). A reader who may do one and not the other sees exactly one form disabled.
 */
export function CreatorProfileEditor({
  brandId,
  profile,
  pillars: initialPillars,
  readiness,
  canEditProfile,
  canEditPillars,
}: {
  brandId: string;
  profile: CreatorProfileView;
  pillars: ContentPillarView[];
  readiness: CreatorReadiness;
  canEditProfile: boolean;
  canEditPillars: boolean;
}) {
  const [form, setForm] = useState({
    displayName: profile.displayName,
    handle: profile.handle,
    niche: profile.niche as string,
    subNiche: profile.subNiche,
    audienceDescription: profile.audienceDescription,
    contentStyle: profile.contentStyle,
    postingFrequency: profile.postingFrequency as string,
    platforms: profile.platforms,
    goals: profile.goals as string[],
  });
  const [pillars, setPillars] = useState(
    initialPillars.map((p) => ({ key: p.key as string, name: p.name, description: p.description })),
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPillars, setSavingPillars] = useState(false);

  const toggle = (list: string[], v: string) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  async function saveProfile() {
    if (!form.platforms.length) return toast.error("Pick at least one platform.");
    if (!form.goals.length) return toast.error("Pick at least one goal.");
    setSavingProfile(true);
    try {
      await api(`/api/brands/${brandId}/creator-profile`, {
        method: "PATCH",
        json: {
          displayName: form.displayName,
          handle: form.handle,
          niche: form.niche,
          subNiche: form.subNiche,
          primaryPlatform: form.platforms[0],
          secondaryPlatforms: form.platforms.slice(1),
          audienceDescription: form.audienceDescription,
          goals: form.goals,
          postingFrequency: form.postingFrequency,
          contentStyle: form.contentStyle,
        },
      });
      toast.success("Profile saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save your profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePillars() {
    const kept = pillars.filter((p) => p.name.trim());
    if (kept.length < 2) return toast.error("Keep at least two pillars.");
    setSavingPillars(true);
    try {
      await api(`/api/brands/${brandId}/content-pillars`, {
        method: "PUT",
        json: { pillars: kept },
      });
      toast.success("Pillars saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save your pillars");
    } finally {
      setSavingPillars(false);
    }
  }

  const chosen = new Set(pillars.map((p) => p.name.toLowerCase()));
  const suggestions = CONTENT_PILLAR_LIST.filter((p) => !chosen.has(p.label.toLowerCase()));

  return (
    <div className="grid gap-6 *:min-w-0 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle>Your channel</CardTitle>
            <CardDescription>Who you are and what you make.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="displayName">What you post as</Label>
                <Input
                  id="displayName"
                  data-testid="creator-display-name"
                  disabled={!canEditProfile}
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="handle">Handle</Label>
                <Input
                  id="handle"
                  data-testid="creator-handle"
                  disabled={!canEditProfile}
                  value={form.handle}
                  onChange={(e) => setForm({ ...form, handle: e.target.value })}
                  placeholder="ananyacodes"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="niche">Niche</Label>
              <Select
                id="niche"
                data-testid="creator-niche"
                disabled={!canEditProfile}
                value={form.niche}
                onChange={(e) => setForm({ ...form, niche: e.target.value })}
              >
                {CREATOR_NICHE_LIST.map((n) => (
                  <option key={n.key} value={n.key}>
                    {n.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="subNiche">More specifically</Label>
              <Input
                id="subNiche"
                data-testid="creator-subniche"
                disabled={!canEditProfile}
                value={form.subNiche}
                onChange={(e) => setForm({ ...form, subNiche: e.target.value })}
                placeholder="React tutorials for first-job engineers"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Where you post</Label>
              <div className="flex flex-wrap gap-2">
                {CREATOR_PLATFORMS.map((p) => (
                  <Button
                    key={p}
                    type="button"
                    size="sm"
                    disabled={!canEditProfile}
                    variant={form.platforms.includes(p) ? "default" : "outline"}
                    data-testid={`creator-platform-${p}`}
                    onClick={() => setForm({ ...form, platforms: toggle(form.platforms, p) })}
                  >
                    {form.platforms.includes(p) ? <Check /> : null}{" "}
                    {p === "YOUTUBE" ? "YouTube" : "Instagram"}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audienceDescription">Who watches you</Label>
              <Textarea
                id="audienceDescription"
                rows={2}
                data-testid="creator-audience"
                disabled={!canEditProfile}
                value={form.audienceDescription}
                onChange={(e) => setForm({ ...form, audienceDescription: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contentStyle">How your content should feel</Label>
              <Textarea
                id="contentStyle"
                rows={2}
                data-testid="creator-style"
                disabled={!canEditProfile}
                value={form.contentStyle}
                onChange={(e) => setForm({ ...form, contentStyle: e.target.value })}
                placeholder="Fast cuts, voiceover, no face on camera"
              />
            </div>

            <div className="space-y-1.5">
              <Label>What you are trying to grow</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {CREATOR_GOAL_LIST.map((g) => {
                  const active = form.goals.includes(g.key);
                  return (
                    <button
                      key={g.key}
                      type="button"
                      disabled={!canEditProfile}
                      aria-pressed={active}
                      data-testid={`creator-goal-${g.key}`}
                      onClick={() => setForm({ ...form, goals: toggle(form.goals, g.key) })}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:opacity-60",
                        active ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted/50",
                      )}
                    >
                      {g.label}
                      {active && form.goals[0] === g.key ? (
                        <span className="text-primary ml-1 text-xs">· main</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="postingFrequency">How often you want to post</Label>
              <Select
                id="postingFrequency"
                data-testid="creator-frequency"
                disabled={!canEditProfile}
                value={form.postingFrequency}
                onChange={(e) => setForm({ ...form, postingFrequency: e.target.value })}
              >
                {POSTING_FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {POSTING_FREQUENCY_COPY[f].label}
                  </option>
                ))}
              </Select>
            </div>

            {canEditProfile ? (
              <Button onClick={saveProfile} loading={savingProfile} data-testid="creator-save">
                Save profile
              </Button>
            ) : (
              <p className="text-muted-foreground text-sm">
                You can see this but not change it. Ask an admin on your account.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Content pillars</CardTitle>
            <CardDescription>
              The themes you post under. Ideas are spread across them instead of chasing one topic.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2" data-testid="pillar-editor">
              {pillars.map((p, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Input
                    aria-label={`Pillar ${i + 1}`}
                    data-testid={`pillar-name-${i}`}
                    disabled={!canEditPillars}
                    value={p.name}
                    onChange={(e) => {
                      const next = [...pillars];
                      next[i] = { ...p, name: e.target.value };
                      setPillars(next);
                    }}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={!canEditPillars}
                    aria-label={`Remove ${p.name || `pillar ${i + 1}`}`}
                    data-testid={`pillar-remove-${i}`}
                    onClick={() => setPillars(pillars.filter((_, j) => j !== i))}
                  >
                    <X />
                  </Button>
                </div>
              ))}
            </div>
            {canEditPillars ? (
              <>
                <div className="flex flex-wrap gap-2">
                  {suggestions.slice(0, 6).map((s) => (
                    <Button
                      key={s.key}
                      variant="outline"
                      size="sm"
                      data-testid={`pillar-add-${s.key}`}
                      onClick={() =>
                        setPillars([
                          ...pillars,
                          { key: s.key, name: s.label, description: s.description },
                        ])
                      }
                    >
                      <Plus /> {s.label}
                    </Button>
                  ))}
                </div>
                <Button onClick={savePillars} loading={savingPillars} data-testid="pillars-save">
                  Save pillars
                </Button>
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Setup</CardTitle>
          <CardDescription>{readiness.percent}% of the essentials done</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3" data-testid="creator-readiness">
          {readiness.items.map((i) => (
            <div key={i.key} className="flex items-start gap-2 text-sm">
              {i.ok ? (
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              ) : (
                <CircleAlert
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    i.required ? "text-amber-600" : "text-muted-foreground",
                  )}
                />
              )}
              <div className="min-w-0">
                <p className={cn("font-medium", !i.required && !i.ok && "text-muted-foreground")}>
                  {i.label}
                  {!i.required ? (
                    <span className="text-muted-foreground ml-1 text-xs font-normal">
                      (optional)
                    </span>
                  ) : null}
                </p>
                <p className="text-muted-foreground text-xs">{i.detail}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
