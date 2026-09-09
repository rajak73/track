import { prisma } from "@growthos/db";
import type {
  ContentPillarKey,
  CreatorGoal,
  CreatorNiche,
  PostingFrequency,
  ProductMode,
} from "@growthos/shared";
import {
  normalizeWhatsappNumber,
  verticalRegistry,
  waMeLink,
  type BusinessVertical,
  type VerticalDefinition,
  type VerticalField,
} from "@growthos/shared";

/**
 * Vertical-driven onboarding (pilot UX §2, §3, §11).
 *
 * The engine knows about STEPS, not about salons. Which questions a step asks comes from the
 * vertical registry: `onboardingFields` says what this kind of business must answer, and
 * `offeringLabel` says what it calls the thing it sells. Adding a vertical is a data change —
 * see docs/ONBOARDING_ARCHITECTURE.md.
 */

export const ONBOARDING_STEPS = [
  "mode",
  "vertical",
  "niche",
  "basics",
  "location",
  "offerings",
  "platforms",
  "audience",
  "goals",
  "pillars",
  "conversion",
  "style",
  "assets",
  "review",
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/**
 * The two flows. They share five steps and differ in five, which is the honest ratio: a creator
 * and a salon owner both have to say who they are talking to, how it should sound and what
 * footage they have — and only one of them has a price list or a booking number.
 *
 * The orders are written out rather than filtered from one list because sequence is part of the
 * design: a creator is asked for their niche before anything else, because every later question
 * reads better once we know it.
 */
const BUSINESS_STEP_ORDER: OnboardingStep[] = [
  "mode",
  "vertical",
  "basics",
  "location",
  "offerings",
  "audience",
  "conversion",
  "style",
  "assets",
  "review",
];

const CREATOR_STEP_ORDER: OnboardingStep[] = [
  "mode",
  "niche",
  "basics",
  "platforms",
  "audience",
  "goals",
  "pillars",
  "style",
  "assets",
  "review",
];

export const STEP_TITLES: Record<OnboardingStep, string> = {
  mode: "What brings you here?",
  vertical: "What kind of business is this?",
  niche: "What do you make content about?",
  basics: "About your business",
  location: "Where are you?",
  offerings: "What do you sell?",
  platforms: "Where do you post?",
  audience: "Who are your customers?",
  goals: "What are you trying to grow?",
  pillars: "What do you post about?",
  conversion: "How do customers reach you?",
  style: "How should your content sound?",
  assets: "Photos and videos",
  review: "Ready to go",
};

/** Titles that read wrong for a creator. Everything not listed here is shared verbatim. */
const CREATOR_STEP_TITLES: Partial<Record<OnboardingStep, string>> = {
  basics: "About you",
  audience: "Who are you making it for?",
  style: "How should your content sound?",
  assets: "Your photos and videos",
  review: "Ready to go",
};

export function stepTitle(step: OnboardingStep, mode: ProductMode = "BUSINESS"): string {
  return (mode === "CREATOR" ? CREATOR_STEP_TITLES[step] : undefined) ?? STEP_TITLES[step];
}

/** Fields the dedicated steps already own, so the generic step does not ask twice. */
const FIELDS_OWNED_BY_STEPS: Record<string, OnboardingStep> = {
  offerings: "offerings",
  location: "location",
};

export interface OnboardingDraftView {
  mode: ProductMode;
  vertical: BusinessVertical;
  verticalDefinition: VerticalDefinition;
  currentStep: OnboardingStep;
  completedSteps: OnboardingStep[];
  data: Record<string, string>;
  brandId: string | null;
  organizationId: string | null;
  completedAt: Date | null;
  updatedAt: Date | null;
  /** Steps this vertical actually needs, in order. */
  steps: OnboardingStep[];
  /** The vertical-specific questions the "how customers reach you" step must ask. */
  conversionFields: VerticalField[];
  /** Everything still missing before the business can be told it is ready. */
  missing: string[];
  ready: boolean;
}

/** A vertical only sees the steps its definition calls for; a creator sees the creator flow. */
export function stepsFor(
  vertical: VerticalDefinition,
  mode: ProductMode = "BUSINESS",
): OnboardingStep[] {
  if (mode === "CREATOR") return [...CREATOR_STEP_ORDER];
  const asksLocation = vertical.onboardingFields.some((f) => f.key === "location");
  return BUSINESS_STEP_ORDER.filter((s) => (s === "location" ? asksLocation : true));
}

/**
 * The vertical questions belonging to the conversion step: everything the vertical declares that
 * a dedicated step does not already own. For a salon that is the booking WhatsApp number; for a
 * D2C brand the store URL; for a restaurant the cuisine and its ordering links.
 */
export function conversionFieldsFor(vertical: VerticalDefinition): VerticalField[] {
  return vertical.onboardingFields.filter((f) => !FIELDS_OWNED_BY_STEPS[f.key]);
}

/** Human, per-field validation. Never "expected string, received undefined". */
export function validateField(field: VerticalField, raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return field.required ? `${field.label} is needed before we can go on.` : null;

  if (field.type === "phone") {
    const normalized = normalizeWhatsappNumber(value);
    if (!normalized)
      return "That does not look like an Indian mobile number. Enter 10 digits, for example 9876543210.";
    return null;
  }
  if (field.type === "url") {
    const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    try {
      const u = new URL(withScheme);
      if (!u.hostname.includes(".")) return "That does not look like a web address.";
    } catch {
      return "That does not look like a web address.";
    }
    return null;
  }
  if (field.type === "number" && Number.isNaN(Number(value)))
    return `${field.label} should be a number.`;
  return null;
}

/** Bare domains are how people say their website out loud; accept them. */
export function normalizeUrlValue(value: string): string {
  const v = value.trim();
  if (!v) return "";
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

/** What a WhatsApp destination will actually open, so the owner can check it before finishing. */
export function whatsappPreview(raw: string): { normalized: string; link: string } | null {
  const normalized = normalizeWhatsappNumber(raw);
  const link = normalized ? waMeLink(normalized) : null;
  if (!normalized || !link) return null;
  return { normalized, link };
}

export interface GetDraftOptions {
  /**
   * The owner is deliberately setting up ANOTHER business (§10). A draft that has already been
   * turned into a brand is spent: reuse it and "Add a business" would silently rename the first
   * one instead of creating a second. So a finished draft is cleared and a new one begun — while
   * an unfinished one is still resumed, so a refresh halfway through does not cost her the answers.
   */
  startFresh?: boolean;
}

export async function getOrCreateDraft(
  userId: string,
  opts: GetDraftOptions = {},
): Promise<OnboardingDraftView> {
  const existing = await prisma.onboardingDraft.findUnique({ where: { userId } });
  if (existing && opts.startFresh && existing.completedAt)
    return toView(
      await prisma.onboardingDraft.update({
        where: { userId },
        data: {
          vertical: "SALON",
          mode: "BUSINESS",
          currentStep: "mode",
          completedSteps: [],
          data: {},
          // The organization stays: a second business belongs to the same account.
          brandId: null,
          completedAt: null,
        },
      }),
    );
  return toView(existing ?? (await prisma.onboardingDraft.create({ data: { userId } })));
}

export async function getDraft(userId: string): Promise<OnboardingDraftView | null> {
  const row = await prisma.onboardingDraft.findUnique({ where: { userId } });
  return row ? toView(row) : null;
}

export interface SaveDraftInput {
  mode?: ProductMode;
  vertical?: BusinessVertical;
  currentStep?: OnboardingStep;
  /** Merged into what is already stored, so a step only sends its own fields. */
  data?: Record<string, string>;
  /** Marks a step finished. Idempotent. */
  completeStep?: OnboardingStep;
}

/**
 * Persists progress. Merges rather than replaces, so a step that only knows its own fields can
 * save without needing to send the whole draft back.
 */
export async function saveDraft(
  userId: string,
  input: SaveDraftInput,
): Promise<OnboardingDraftView> {
  const existing =
    (await prisma.onboardingDraft.findUnique({ where: { userId } })) ??
    (await prisma.onboardingDraft.create({ data: { userId } }));

  const data = { ...(existing.data as Record<string, string>), ...(input.data ?? {}) };
  const completed = new Set(existing.completedSteps as OnboardingStep[]);
  if (input.completeStep) completed.add(input.completeStep);

  const row = await prisma.onboardingDraft.update({
    where: { userId },
    data: {
      mode: input.mode ?? existing.mode,
      vertical: input.vertical ?? existing.vertical,
      currentStep: input.currentStep ?? existing.currentStep,
      // Switching mode invalidates the steps already finished — they belong to the other flow.
      completedSteps: input.mode && input.mode !== existing.mode ? ["mode"] : [...completed],
      data,
    },
  });
  return toView(row);
}

/** One thing the business sells, as held in the draft before any Offering row exists. */
export interface DraftOffering {
  name: string;
  category?: string;
  priceMin?: number | null;
  priceMax?: number | null;
}

/**
 * Where the draft keeps the list itself, not just its length.
 *
 * `data` is a flat string map on purpose, so the list is stored as JSON under one key. It has to
 * be stored: keeping only a count meant an owner who closed the tab after typing her menu came
 * back to an empty offerings step and finished setup with nothing to sell.
 */
export const DRAFT_OFFERINGS_KEY = "__offerings";

export function offeringsFromDraft(data: Record<string, string>): DraftOffering[] {
  const raw = data[DRAFT_OFFERINGS_KEY];
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((o): o is DraftOffering => typeof (o as DraftOffering)?.name === "string")
      .filter((o) => o.name.trim().length > 0);
  } catch {
    return [];
  }
}

export function serializeOfferings(list: DraftOffering[]): string {
  return JSON.stringify(list.filter((o) => o.name.trim()));
}

/** One content pillar, as held in the draft before any ContentPillar row exists. */
export interface DraftPillar {
  key?: string;
  name: string;
  description?: string;
}

export const DRAFT_PILLARS_KEY = "__pillars";

export function pillarsFromDraft(data: Record<string, string>): DraftPillar[] {
  const raw = data[DRAFT_PILLARS_KEY];
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p): p is DraftPillar => typeof (p as DraftPillar)?.name === "string")
      .filter((p) => p.name.trim().length > 0);
  } catch {
    return [];
  }
}

export function serializePillars(list: DraftPillar[]): string {
  return JSON.stringify(list.filter((p) => p.name.trim()));
}

/** Multi-select answers are stored as one comma-separated string, like every other draft field. */
export function listFromDraft(data: Record<string, string>, key: string): string[] {
  return (data[key] ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Where a returning owner should land: the first step they have not finished. */
export function resumeStep(view: OnboardingDraftView): OnboardingStep {
  const done = new Set(view.completedSteps);
  return view.steps.find((s) => !done.has(s)) ?? "review";
}

/**
 * Everything still missing before this business can be told it is ready.
 *
 * One authoritative calculation (§15) — the wizard, the readiness screen and the dashboard's
 * next-best-action all read this rather than each deciding for themselves.
 */
export function missingForReadiness(
  vertical: VerticalDefinition,
  data: Record<string, string>,
  offeringCount: number,
  mode: ProductMode = "BUSINESS",
): string[] {
  const missing: string[] = [];

  // A creator is not asked for a price list or a booking number, so running them through the
  // vertical's required fields would block readiness on questions never put to them.
  if (mode === "CREATOR") {
    if (!data.name?.trim()) missing.push("Your creator name");
    if (!data.niche?.trim()) missing.push("Your niche");
    if (!(data.platforms ?? "").trim()) missing.push("Where you post");
    if (!(data.goals ?? "").trim()) missing.push("What you are trying to grow");
    if (pillarsFromDraft(data).length < 2) missing.push("At least two content pillars");
    return missing;
  }

  if (!data.name?.trim()) missing.push("Your business name");

  for (const field of vertical.onboardingFields) {
    if (!field.required) continue;
    if (field.key === "offerings") {
      if (offeringCount < 1)
        missing.push(`At least one ${vertical.offeringLabel.singular.toLowerCase()}`);
      continue;
    }
    if (validateField(field, data[field.key])) missing.push(field.label);
  }
  return missing;
}

function toView(row: {
  mode: ProductMode;
  vertical: string;
  currentStep: string;
  completedSteps: string[];
  data: unknown;
  brandId: string | null;
  organizationId: string | null;
  completedAt: Date | null;
  updatedAt: Date;
}): OnboardingDraftView {
  const definition = verticalRegistry.get(row.vertical);
  const data = (row.data ?? {}) as Record<string, string>;
  const steps = stepsFor(definition, row.mode);
  // Offerings live in their own table once a brand exists; before that the draft holds the list.
  const offeringCount = offeringsFromDraft(data).length || Number(data.__offeringCount ?? 0);
  const missing = missingForReadiness(definition, data, offeringCount, row.mode);
  return {
    mode: row.mode,
    vertical: definition.key,
    verticalDefinition: definition,
    currentStep: (steps.includes(row.currentStep as OnboardingStep)
      ? row.currentStep
      : steps[0]) as OnboardingStep,
    completedSteps: (row.completedSteps as OnboardingStep[]).filter((s) => steps.includes(s)),
    data,
    brandId: row.brandId,
    organizationId: row.organizationId,
    completedAt: row.completedAt,
    updatedAt: row.updatedAt,
    steps,
    conversionFields: conversionFieldsFor(definition),
    missing,
    ready: missing.length === 0,
  };
}

export interface CompleteOnboardingResult {
  organizationId: string;
  brandId: string;
  ready: boolean;
  missing: string[];
}

/**
 * Turns a finished draft into a real organization, brand and profile (§15).
 *
 * Idempotent by draft: if the brand already exists it is updated rather than duplicated. The
 * previous flow created the brand and then extracted the brain in two unguarded steps, so a
 * failure between them left an orphan brand and the retry button quietly made a second one.
 */
export async function completeOnboarding(
  userId: string,
  offerings: {
    name: string;
    category?: string;
    priceMin?: number | null;
    priceMax?: number | null;
  }[] = [],
): Promise<CompleteOnboardingResult> {
  const { createOrganization } = await import("./tenancy");
  const { createBrand } = await import("./brand-brain");
  const { setOfferings } = await import("./offerings");

  const draft = await getOrCreateDraft(userId);
  const d = draft.data;
  const vertical = draft.verticalDefinition;
  const isCreator = draft.mode === "CREATOR";
  const name = (d.name ?? "").trim();
  if (!name) {
    throw new Error(
      isCreator
        ? "Add your creator name before finishing."
        : "Add your business name before finishing.",
    );
  }

  // Reuse whatever this draft already made, so a retry never duplicates.
  let organizationId = draft.organizationId;
  if (!organizationId) {
    const memberships = await prisma.organizationMember.findMany({ where: { userId }, take: 1 });
    organizationId =
      memberships[0]?.organizationId ??
      (await createOrganization({ userId, name, type: "BRAND" })).org.id;
  }

  let brandId = draft.brandId;
  if (brandId) {
    await prisma.brand.update({
      where: { id: brandId },
      data: {
        name,
        city: d.city || undefined,
        website: d.website ? normalizeUrlValue(d.website) : undefined,
        instagramHandle: d.instagramHandle || undefined,
        primaryLanguage: d.primaryLanguage || undefined,
      },
    });
  } else {
    const brand = await createBrand({
      userId,
      organizationId,
      name,
      mode: draft.mode,
      // A creator has no vertical — nothing is sold, so no offering vocabulary applies. OTHER is
      // the registry's own answer for "this pack does not describe you", which is exactly right.
      industry: isCreator ? "other" : (vertical.industryKeys[0] ?? "other"),
      vertical: isCreator ? "OTHER" : draft.vertical,
      city: d.city || undefined,
      website: d.website ? normalizeUrlValue(d.website) : undefined,
      instagramHandle: d.instagramHandle || undefined,
      description: d.description || undefined,
      primaryLanguage: d.primaryLanguage || undefined,
    });
    brandId = brand.id;
    await prisma.onboardingDraft.update({
      where: { userId },
      data: { organizationId, brandId },
    });
  }

  if (isCreator) {
    const { upsertCreatorProfile, setContentPillars } = await import("./creator-profile");
    const platforms = listFromDraft(d, "platforms");
    await upsertCreatorProfile(brandId, {
      displayName: name,
      handle: d.handle ?? "",
      niche: (d.niche || "OTHER") as CreatorNiche,
      subNiche: d.subNiche ?? "",
      primaryPlatform: platforms[0] ?? "INSTAGRAM",
      secondaryPlatforms: platforms.slice(1),
      audienceDescription: d.audience ?? "",
      goals: listFromDraft(d, "goals") as CreatorGoal[],
      postingFrequency: (d.postingFrequency || "TWICE_A_WEEK") as PostingFrequency,
      preferredCta: d.preferredCta || "FOLLOW",
      contentStyle: d.contentStyle ?? d.brandTone ?? "",
    });
    const pillars = pillarsFromDraft(d);
    if (pillars.length) {
      await setContentPillars(
        brandId,
        pillars.map((pi, i) => ({
          key: (pi.key ?? "CUSTOM") as ContentPillarKey,
          name: pi.name,
          description: pi.description ?? "",
          priority: pillars.length - i,
        })),
      );
    }
  } else {
    // The client sends what it currently has on screen; the draft is the fallback, so finishing
    // setup in a session that never re-opened the offerings step still saves what she typed.
    const offeringList = (offerings.length ? offerings : offeringsFromDraft(d)).filter((o) =>
      o.name.trim(),
    );
    if (offeringList.length) await setOfferings(userId, brandId, offeringList);
  }

  // The vertical's own answers — booking number, store URL, cuisine — live on the brain, which is
  // what resolveDestinations() reads to work out where a tracked CTA should land.
  const verticalFields: Record<string, string> = {};
  for (const field of isCreator ? [] : vertical.onboardingFields) {
    if (field.key === "offerings") continue;
    const raw = d[field.key];
    if (!raw?.trim()) continue;
    verticalFields[field.key] =
      field.type === "url"
        ? normalizeUrlValue(raw)
        : field.type === "phone"
          ? (normalizeWhatsappNumber(raw) ?? raw.trim())
          : raw.trim();
  }
  if (d.location?.trim()) verticalFields.location = d.location.trim();

  await prisma.brandBrain.upsert({
    where: { brandId },
    create: {
      brandId,
      brandName: name,
      industry: vertical.industryKeys[0] ?? "other",
      verticalFields,
      ...(d.brandTone ? { toneOfVoice: d.brandTone } : {}),
    },
    update: {
      verticalFields,
      ...(d.brandTone ? { toneOfVoice: d.brandTone } : {}),
    },
  });

  // A brand that has just been created has no brand-fit scores, so its trend feed would open on
  // a wall of "Not yet scored for this brand" — the one thing that page exists to tell her. Fit is
  // arithmetic over the brain we just wrote, not a model call, so it is cheap enough to do now.
  // Never let it fail the setup: an unscored feed is a worse feed, not a broken account.
  try {
    const { scoreTrendsForBrand } = await import("./trends/service");
    await scoreTrendsForBrand(brandId);
  } catch {
    // The nightly TREND_SCORING job will catch up.
  }

  const offeringCount = await prisma.offering.count({ where: { brandId } });
  const missing = missingForReadiness(vertical, d, offeringCount, draft.mode);

  await prisma.onboardingDraft.update({
    where: { userId },
    data: {
      completedSteps: [...new Set([...draft.completedSteps, ...draft.steps])],
      currentStep: "review",
      data: { ...d, __offeringCount: String(offeringCount) },
      completedAt: missing.length ? null : new Date(),
    },
  });

  return { organizationId, brandId, ready: missing.length === 0, missing };
}
