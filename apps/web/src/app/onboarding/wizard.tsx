"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, CircleAlert, Loader2 } from "lucide-react";
import {
  INDIAN_CITIES,
  LANGUAGES,
  VERTICAL_STATUS_LABELS,
  verticalRegistry,
  type BusinessVertical,
  type VerticalDefinition,
  type VerticalField,
} from "@growthos/shared";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/fetcher";
import { OfferingList, VerticalFieldInput, WhatsappPreview, type OfferingDraft } from "./steps";

type Step =
  | "vertical"
  | "basics"
  | "location"
  | "offerings"
  | "audience"
  | "conversion"
  | "style"
  | "assets"
  | "review";

interface Draft {
  vertical: BusinessVertical;
  currentStep: Step;
  completedSteps: Step[];
  data: Record<string, string>;
  steps: Step[];
  conversionFields: VerticalField[];
  missing: string[];
  ready: boolean;
  brandId: string | null;
}

const TITLES: Record<Step, string> = {
  vertical: "What kind of business is this?",
  basics: "About your business",
  location: "Where are you?",
  offerings: "What do you sell?",
  audience: "Who are your customers?",
  conversion: "How do customers reach you?",
  style: "How should your content sound?",
  assets: "Photos and videos",
  review: "Ready to go",
};

const WHY: Record<Step, string> = {
  vertical: "It decides which trends we look for and what we call the things you sell.",
  basics: "This is what your content will talk about.",
  location: "Local trends and nearby customers depend on it.",
  offerings: "Content names a real thing at a real price, so we need your list.",
  audience: "Who we should sound like we are talking to.",
  conversion: "Without this we cannot tell which customers your content brought in.",
  style: "So the writing sounds like you and not like an advert.",
  assets: "Your own photos always beat anything we can generate.",
  review: "",
};

type SaveState = "idle" | "saving" | "saved" | "error";

/** The draft holds the offerings as JSON in one key, because `data` is a flat string map. */
function parseOfferings(raw: string | undefined): OfferingDraft[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as OfferingDraft[]).filter((o) => typeof o?.name === "string" && o.name.trim())
      : [];
  } catch {
    return [];
  }
}

export function OnboardingWizard({
  userName,
  additional = false,
}: {
  userName: string;
  /** True on "Add a business": a finished draft is replaced rather than reopened. */
  additional?: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [step, setStep] = useState<Step>("vertical");
  const [form, setForm] = useState<Record<string, string>>({});
  const [offerings, setOfferings] = useState<OfferingDraft[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [busy, setBusy] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const loaded = useRef(false);

  // Load whatever she left behind. This is the whole point of the draft: a refresh, a closed tab
  // or a return the next day must not cost her the answers she already gave.
  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const d = await api<Draft>(`/api/onboarding/draft${additional ? "?fresh=1" : ""}`);
      setDraft(d);
      setForm(d.data ?? {});
      setOfferings(parseOfferings(d.data?.__offerings));
      const done = new Set(d.completedSteps);
      const next = d.steps.find((s) => !done.has(s)) ?? "review";
      setStep(next);
      if (d.completedSteps.length > 0) setResumed(true);
    } catch {
      // A spinner that never stops is a dead end: say what went wrong and give her the way out.
      setLoadFailed(true);
      setSaveState("error");
    }
  }, [additional]);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    void load();
  }, [load]);

  const definition: VerticalDefinition = verticalRegistry.get(draft?.vertical ?? "SALON");
  const steps = draft?.steps ?? ["vertical"];
  const index = Math.max(0, steps.indexOf(step));

  /**
   * Saves at step boundaries rather than on every keystroke (§12): enough to survive a closed tab,
   * without a request per character.
   */
  const persist = useCallback(
    async (patch: {
      data?: Record<string, string>;
      completeStep?: Step;
      currentStep?: Step;
      vertical?: BusinessVertical;
    }) => {
      setSaveState("saving");
      try {
        const d = await api<Draft>("/api/onboarding/draft", { method: "PATCH", json: patch });
        setDraft(d);
        setSaveState("saved");
        return true;
      } catch {
        // Never claim success. Her typing stays in local state so retrying costs nothing (§14).
        setSaveState("error");
        return false;
      }
    },
    [],
  );

  function validateStep(): boolean {
    const next: Record<string, string> = {};
    if (step === "basics" && !form.name?.trim())
      next.name = "We need your business name to write anything.";
    if (step === "location" && !form.location?.trim())
      next.location = "Add the area customers know you by.";
    if (step === "conversion")
      for (const f of draft?.conversionFields ?? []) {
        const v = (form[f.key] ?? "").trim();
        if (!v && f.required) next[f.key] = `${f.label} is needed before we can go on.`;
        else if (v && f.type === "phone" && v.replace(/\D/g, "").length < 10)
          next[f.key] =
            "That does not look like an Indian mobile number. Enter 10 digits, for example 9876543210.";
        else if (v && f.type === "url" && !/\./.test(v))
          next[f.key] = "That does not look like a web address.";
      }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function goNext() {
    if (!validateStep()) return;
    setBusy(true);
    const target = steps[index + 1] ?? "review";
    const data = { ...form };
    if (step === "offerings") {
      // Store the list itself, not only its length: coming back the next day must return her menu.
      const kept = offerings.filter((o) => o.name.trim());
      data.__offerings = JSON.stringify(kept);
      data.__offeringCount = String(kept.length);
    }
    const ok = await persist({ data, completeStep: step, currentStep: target });
    setBusy(false);
    if (ok) setStep(target);
  }

  async function finish() {
    setBusy(true);
    try {
      await persist({ data: form, completeStep: "assets" });
      const res = await api<{ brandId: string; ready: boolean; missing: string[] }>(
        "/api/onboarding/complete",
        { method: "POST", json: { offerings: offerings.filter((o) => o.name.trim()) } },
      );
      setDraft((d) =>
        d ? { ...d, ready: res.ready, missing: res.missing, brandId: res.brandId } : d,
      );
      setStep("review");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "We could not finish setting up your business.");
    } finally {
      setBusy(false);
    }
  }

  if (!draft)
    return loadFailed ? (
      <Card className="my-10" data-testid="onboarding-load-error">
        <CardContent className="space-y-3 p-6">
          <p className="flex items-center gap-2 font-medium">
            <CircleAlert className="text-destructive size-4" /> We could not open your setup
          </p>
          <p className="text-muted-foreground text-sm">
            Nothing you entered has been lost — it is saved on our side. This is usually a dropped
            connection.
          </p>
          <Button onClick={() => void load()} data-testid="onboarding-load-retry">
            Try again
          </Button>
        </CardContent>
      </Card>
    ) : (
      <div className="text-muted-foreground flex items-center gap-2 py-16 text-sm">
        <Loader2 className="size-4 animate-spin" /> Loading your setup…
      </div>
    );

  return (
    <div data-testid="onboarding-wizard">
      {resumed && step !== "review" ? (
        <Card className="mb-5" data-testid="resume-banner">
          <CardContent className="p-4">
            <p className="font-medium">Welcome back, {userName.split(" ")[0] || "there"}</p>
            <p className="text-muted-foreground mt-1 text-sm">
              We kept everything you entered. Carrying on from where you stopped.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <div className="mb-6">
        <div className="text-muted-foreground flex items-center justify-between text-xs">
          <span>
            Step {index + 1} of {steps.length}
          </span>
          <SaveBadge state={saveState} onRetry={() => void persist({ data: form })} />
        </div>
        <div className="bg-muted mt-2 h-1.5 w-full overflow-hidden rounded-full">
          <div
            className="bg-primary h-full transition-all"
            style={{ width: `${((index + 1) / steps.length) * 100}%` }}
          />
        </div>
      </div>

      <h1 className="text-2xl font-semibold">{TITLES[step]}</h1>
      {WHY[step] ? <p className="text-muted-foreground mt-1 text-sm">{WHY[step]}</p> : null}

      <div className="mt-6 space-y-4">
        {step === "vertical" ? (
          <VerticalPicker
            value={draft.vertical}
            onPick={async (v) => {
              setDraft((d) => (d ? { ...d, vertical: v } : d));
              await persist({ vertical: v });
            }}
          />
        ) : null}

        {step === "basics" ? (
          <>
            <Field
              id="name"
              label="Business name"
              value={form.name ?? ""}
              error={errors.name}
              onChange={(v) => setForm({ ...form, name: v })}
              placeholder="Aura Beauty Lounge"
            />
            <Field
              id="website"
              label="Website"
              optional
              hint="Just your domain is fine — aurasalon.in works."
              value={form.website ?? ""}
              onChange={(v) => setForm({ ...form, website: v })}
              placeholder="aurasalon.in"
            />
            <Field
              id="instagramHandle"
              label="Instagram handle"
              optional
              value={form.instagramHandle ?? ""}
              onChange={(v) => setForm({ ...form, instagramHandle: v })}
              placeholder="@aurabeauty"
            />
            <div className="space-y-1.5">
              <Label htmlFor="primaryLanguage">Main language for your content</Label>
              <Select
                id="primaryLanguage"
                value={form.primaryLanguage ?? "en"}
                onChange={(e) => setForm({ ...form, primaryLanguage: e.target.value })}
              >
                {Object.entries(LANGUAGES).map(([code, l]) => (
                  <option key={code} value={code}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </div>
          </>
        ) : null}

        {step === "location" ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="city">City</Label>
              <Select
                id="city"
                value={form.city ?? "Mumbai"}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              >
                {INDIAN_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <Field
              id="location"
              label="Area or locality"
              hint="The neighbourhood customers would search for."
              value={form.location ?? ""}
              error={errors.location}
              onChange={(v) => setForm({ ...form, location: v })}
              placeholder="Bandra West"
            />
          </>
        ) : null}

        {step === "offerings" ? (
          <>
            <p className="text-muted-foreground text-sm">
              Add at least one. Real prices matter — content names the actual offer.
            </p>
            <OfferingList
              label={definition.offeringLabel}
              categories={definition.offeringCategories}
              offerings={offerings}
              onChange={setOfferings}
            />
          </>
        ) : null}

        {step === "audience" ? (
          <div className="space-y-1.5">
            <Label htmlFor="audience">Who comes to you?</Label>
            <Textarea
              id="audience"
              rows={3}
              value={form.audience ?? ""}
              onChange={(e) => setForm({ ...form, audience: e.target.value })}
              placeholder="Working women 25–40 in Bandra, mostly weekends"
              aria-describedby="audience-hint"
            />
            <p id="audience-hint" className="text-muted-foreground text-xs">
              A sentence is plenty. You can change this later.
            </p>
          </div>
        ) : null}

        {/* The step that makes attribution possible at all. Which questions appear here comes
            entirely from the vertical: a salon is asked for a booking number, a D2C brand for its
            store, a restaurant for its ordering links. */}
        {step === "conversion" ? (
          <>
            {draft.conversionFields.map((f) => (
              <div key={f.key} className="space-y-2">
                <VerticalFieldInput
                  field={f}
                  value={form[f.key] ?? ""}
                  error={errors[f.key]}
                  onChange={(v) => setForm({ ...form, [f.key]: v })}
                />
                {f.type === "phone" ? (
                  <WhatsappPreview preview={previewWhatsapp(form[f.key] ?? "")} />
                ) : null}
              </div>
            ))}
          </>
        ) : null}

        {step === "style" ? (
          <div className="space-y-1.5">
            <Label htmlFor="brandTone">How should your content sound?</Label>
            <Select
              id="brandTone"
              value={form.brandTone ?? "warm"}
              onChange={(e) => setForm({ ...form, brandTone: e.target.value })}
            >
              <option value="warm">Warm and friendly</option>
              <option value="premium">Premium and understated</option>
              <option value="energetic">Energetic and fun</option>
              <option value="expert">Expert and reassuring</option>
            </Select>
          </div>
        ) : null}

        {step === "assets" ? (
          <Card>
            <CardContent className="p-4 text-sm">
              <p className="font-medium">You can add photos once your workspace exists</p>
              <p className="text-muted-foreground mt-1">
                Your own photos and videos always beat anything we generate. We will ask for them
                right after this, and you can skip for now.
              </p>
            </CardContent>
          </Card>
        ) : null}

        {step === "review" ? (
          <ReadinessSummary
            draft={draft}
            onGo={() => router.push(draft.brandId ? `/app/b/${draft.brandId}` : "/app")}
          />
        ) : null}
      </div>

      {step !== "review" ? (
        <div className="mt-8 flex items-center gap-2">
          {index > 0 ? (
            <Button
              variant="outline"
              onClick={() => setStep(steps[index - 1]!)}
              data-testid="onboarding-back"
            >
              <ArrowLeft /> Back
            </Button>
          ) : null}
          <Button
            className="flex-1 sm:flex-none"
            onClick={index === steps.length - 2 ? finish : goNext}
            loading={busy}
            data-testid="onboarding-next"
          >
            {index === steps.length - 2 ? "Finish setup" : "Continue"} <ArrowRight />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function previewWhatsapp(raw: string): { normalized: string; link: string } | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  if (withCountry.length < 11 || withCountry.length > 15) return null;
  return { normalized: withCountry, link: `https://wa.me/${withCountry}` };
}

function SaveBadge({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state === "saving")
    return (
      <span className="flex items-center gap-1" data-testid="save-state-saving">
        <Loader2 className="size-3 animate-spin" /> Saving…
      </span>
    );
  if (state === "saved")
    return (
      <span className="flex items-center gap-1 text-emerald-600" data-testid="save-state-saved">
        <Check className="size-3" /> Saved
      </span>
    );
  if (state === "error")
    return (
      <button
        onClick={onRetry}
        className="text-destructive flex items-center gap-1 underline"
        data-testid="save-state-error"
      >
        <CircleAlert className="size-3" /> Couldn&apos;t save — your entries are still here. Retry
      </button>
    );
  return null;
}

function Field({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  placeholder,
  optional,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  placeholder?: string;
  optional?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {optional ? (
          <span className="text-muted-foreground ml-1 font-normal">(optional)</span>
        ) : null}
      </Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") ||
          undefined
        }
        data-testid={`onboarding-${id}`}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-destructive text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function VerticalPicker({
  value,
  onPick,
}: {
  value: BusinessVertical;
  onPick: (v: BusinessVertical) => void;
}) {
  return (
    <div className="grid gap-2" data-testid="vertical-picker">
      {verticalRegistry.all().map((v) => {
        const usable = v.status === "PILOT_READY" || v.status === "BETA";
        return (
          <button
            key={v.key}
            type="button"
            role="radio"
            aria-checked={value === v.key}
            disabled={!usable}
            onClick={() => onPick(v.key)}
            data-testid={`vertical-${v.key}`}
            className={`flex items-start justify-between gap-3 rounded-lg border p-4 text-left ${
              value === v.key ? "border-primary bg-primary/5" : "hover:bg-accent"
            } ${usable ? "" : "cursor-not-allowed opacity-60"}`}
          >
            <span className="min-w-0">
              <span className="block font-medium">{v.label}</span>
              <span className="text-muted-foreground block text-xs">{v.description}</span>
            </span>
            {/* Never imply a vertical is production-ready when only its architecture is proven. */}
            <Badge variant={v.status === "PILOT_READY" ? "success" : usable ? "info" : "muted"}>
              {VERTICAL_STATUS_LABELS[v.status]}
            </Badge>
          </button>
        );
      })}
    </div>
  );
}

function ReadinessSummary({ draft, onGo }: { draft: Draft; onGo: () => void }) {
  return (
    <div data-testid="readiness-summary">
      <Card className={draft.ready ? "border-emerald-400/50" : "border-amber-400/50"}>
        <CardContent className="p-5">
          <h2 className="text-lg font-semibold">
            {draft.ready
              ? "Your business is ready"
              : `${draft.missing.length} thing${draft.missing.length === 1 ? "" : "s"} left before your first content`}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {draft.ready
              ? "We have everything we need to start recommending content and tracking the customers it brings."
              : "You can start now and add these later, but we cannot connect customers to your content until they are in."}
          </p>
          {draft.missing.length ? (
            <ul className="mt-3 space-y-1.5 text-sm" data-testid="readiness-missing">
              {draft.missing.map((m) => (
                <li key={m} className="flex items-center gap-2">
                  <CircleAlert className="size-4 shrink-0 text-amber-600" /> {m}
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
      <Button className="mt-5 w-full" size="lg" onClick={onGo} data-testid="onboarding-go">
        See my content ideas <ArrowRight />
      </Button>
    </div>
  );
}
