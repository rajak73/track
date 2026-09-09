"use client";
import { Check, Plus, X } from "lucide-react";
import {
  CONTENT_PILLAR_LIST,
  CREATOR_GOAL_LIST,
  CREATOR_NICHE_LIST,
  CREATOR_PLATFORMS,
  POSTING_FREQUENCIES,
  POSTING_FREQUENCY_COPY,
  PRODUCT_MODE_COPY,
  PRODUCT_MODES,
  type ProductMode,
} from "@growthos/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * The creator half of onboarding (§9, §10).
 *
 * Every control here is a plain button or input rather than a bespoke widget, for one reason:
 * this is the first screen a creator sees and most of them will see it on a phone. Big targets,
 * one column, no drag handles.
 */

const PLATFORM_COPY: Record<string, { label: string; hint: string }> = {
  INSTAGRAM: { label: "Instagram", hint: "Reels" },
  YOUTUBE: { label: "YouTube", hint: "Shorts" },
};

/** §10. The first question, and the only one whose answer changes every question after it. */
export function ModePicker({
  value,
  onPick,
}: {
  value: ProductMode;
  onPick: (m: ProductMode) => void;
}) {
  return (
    <div className="grid gap-3" role="radiogroup" aria-label="What brings you here?">
      {PRODUCT_MODES.map((m) => {
        const copy = PRODUCT_MODE_COPY[m];
        const active = value === m;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onPick(m)}
            data-testid={`mode-${m}`}
            className={cn(
              "rounded-lg border p-4 text-left transition-colors",
              "focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2",
              active ? "border-primary bg-primary/5" : "hover:bg-muted/50",
            )}
          >
            <span className="flex items-center justify-between gap-3">
              <span className="font-medium">{copy.label}</span>
              {active ? <Check className="text-primary size-4 shrink-0" /> : null}
            </span>
            <span className="text-muted-foreground mt-1 block text-sm">{copy.oneLine}</span>
          </button>
        );
      })}
    </div>
  );
}

export function NichePicker({
  value,
  subNiche,
  onPick,
  onSubNiche,
}: {
  value: string;
  subNiche: string;
  onPick: (v: string) => void;
  onSubNiche: (v: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CREATOR_NICHE_LIST.map((n) => {
          const active = value === n.key;
          return (
            <button
              key={n.key}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(n.key)}
              data-testid={`niche-${n.key}`}
              className={cn(
                "rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                "focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2",
                active ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted/50",
              )}
            >
              {n.label}
            </button>
          );
        })}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="subNiche">
          More specifically? <span className="text-muted-foreground font-normal">(optional)</span>
        </Label>
        <Input
          id="subNiche"
          data-testid="creator-subniche"
          value={subNiche}
          onChange={(e) => onSubNiche(e.target.value)}
          placeholder="React tutorials for first-job engineers"
        />
        <p className="text-muted-foreground text-xs">
          A specific answer here does more for your ideas than the category above.
        </p>
      </div>
    </div>
  );
}

export function PlatformPicker({
  selected,
  frequency,
  onToggle,
  onFrequency,
}: {
  selected: string[];
  frequency: string;
  onToggle: (p: string) => void;
  onFrequency: (f: string) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-2">
        {CREATOR_PLATFORMS.map((p) => {
          const active = selected.includes(p);
          return (
            <button
              key={p}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(p)}
              data-testid={`platform-${p}`}
              className={cn(
                "flex items-center justify-between rounded-lg border p-3.5 text-left transition-colors",
                "focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2",
                active ? "border-primary bg-primary/5" : "hover:bg-muted/50",
              )}
            >
              <span>
                <span className="block font-medium">{PLATFORM_COPY[p]?.label ?? p}</span>
                <span className="text-muted-foreground text-xs">{PLATFORM_COPY[p]?.hint}</span>
              </span>
              {active ? <Check className="text-primary size-4 shrink-0" /> : null}
            </button>
          );
        })}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="postingFrequency">How often do you want to post?</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {POSTING_FREQUENCIES.map((f) => {
            const active = frequency === f;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={active}
                onClick={() => onFrequency(f)}
                data-testid={`frequency-${f}`}
                className={cn(
                  "rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                  "focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2",
                  active ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted/50",
                )}
              >
                {POSTING_FREQUENCY_COPY[f].label}
              </button>
            );
          })}
        </div>
        <p className="text-muted-foreground text-xs">
          An intention, not a promise. We use it to notice when you have gone quiet.
        </p>
      </div>
    </div>
  );
}

export function GoalPicker({
  selected,
  onToggle,
}: {
  selected: string[];
  onToggle: (g: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-2">
        {CREATOR_GOAL_LIST.map((g) => {
          const active = selected.includes(g.key);
          const rank = selected.indexOf(g.key);
          return (
            <button
              key={g.key}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(g.key)}
              data-testid={`goal-${g.key}`}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors",
                "focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2",
                active ? "border-primary bg-primary/5" : "hover:bg-muted/50",
              )}
            >
              <span>
                <span className="block font-medium">{g.label}</span>
                <span className="text-muted-foreground text-xs">{g.hint}</span>
              </span>
              {/* The first one picked is the one the whole performance page leads with, so it
                  says so rather than leaving the order looking arbitrary. */}
              {active ? (
                <span className="text-primary shrink-0 text-xs font-semibold">
                  {rank === 0 ? "Main goal" : `#${rank + 1}`}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface PillarDraft {
  key?: string;
  name: string;
  description?: string;
}

export function PillarList({
  pillars,
  suggestions,
  onChange,
}: {
  pillars: PillarDraft[];
  suggestions: PillarDraft[];
  onChange: (list: PillarDraft[]) => void;
}) {
  const chosen = new Set(pillars.map((p) => p.name.toLowerCase()));
  const remaining = suggestions.filter((s) => !chosen.has(s.name.toLowerCase()));

  return (
    <div className="space-y-4">
      <div className="space-y-2" data-testid="pillar-list">
        {pillars.map((p, i) => (
          <div key={`${p.name}-${i}`} className="flex items-start gap-2">
            <div className="flex-1 space-y-1">
              <Input
                aria-label={`Pillar ${i + 1} name`}
                data-testid={`pillar-name-${i}`}
                value={p.name}
                onChange={(e) => {
                  const next = [...pillars];
                  next[i] = { ...p, name: e.target.value };
                  onChange(next);
                }}
                placeholder="What this one is about"
              />
              {p.description ? (
                <p className="text-muted-foreground px-1 text-xs">{p.description}</p>
              ) : null}
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove ${p.name || `pillar ${i + 1}`}`}
              data-testid={`pillar-remove-${i}`}
              onClick={() => onChange(pillars.filter((_, j) => j !== i))}
            >
              <X />
            </Button>
          </div>
        ))}
        {pillars.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Pick two or three below, or write your own.
          </p>
        ) : null}
      </div>

      <Button
        variant="outline"
        size="sm"
        data-testid="pillar-add"
        onClick={() => onChange([...pillars, { key: "CUSTOM", name: "" }])}
      >
        <Plus /> Add your own
      </Button>

      {remaining.length ? (
        <Card>
          <CardContent className="space-y-2 p-4">
            <p className="text-sm font-medium">Common in your niche</p>
            <div className="flex flex-wrap gap-2">
              {remaining.map((s) => (
                <Button
                  key={s.name}
                  variant="outline"
                  size="sm"
                  data-testid={`pillar-suggest-${s.key ?? s.name}`}
                  onClick={() => onChange([...pillars, s])}
                >
                  <Plus /> {s.name}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

/** Suggestions come from the niche registry, so a niche change offers a different starting set. */
export function suggestionsForNiche(nicheKey: string): PillarDraft[] {
  const n = CREATOR_NICHE_LIST.find((x) => x.key === nicheKey) ?? CREATOR_NICHE_LIST.at(-1)!;
  return n.suggestedPillars.map((key) => {
    const preset = CONTENT_PILLAR_LIST.find((p) => p.key === key);
    return { key, name: preset?.label ?? key, description: preset?.description };
  });
}
