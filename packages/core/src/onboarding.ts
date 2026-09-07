import { prisma } from "@growthos/db";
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
  "vertical",
  "basics",
  "location",
  "offerings",
  "audience",
  "conversion",
  "style",
  "assets",
  "review",
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const STEP_TITLES: Record<OnboardingStep, string> = {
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

/** Fields the dedicated steps already own, so the generic step does not ask twice. */
const FIELDS_OWNED_BY_STEPS: Record<string, OnboardingStep> = {
  offerings: "offerings",
  location: "location",
};

export interface OnboardingDraftView {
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

/** A vertical only sees the steps its definition calls for. */
export function stepsFor(vertical: VerticalDefinition): OnboardingStep[] {
  const asksLocation = vertical.onboardingFields.some((f) => f.key === "location");
  return ONBOARDING_STEPS.filter((s) => (s === "location" ? asksLocation : true));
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

export async function getOrCreateDraft(userId: string): Promise<OnboardingDraftView> {
  const row =
    (await prisma.onboardingDraft.findUnique({ where: { userId } })) ??
    (await prisma.onboardingDraft.create({ data: { userId } }));
  return toView(row);
}

export async function getDraft(userId: string): Promise<OnboardingDraftView | null> {
  const row = await prisma.onboardingDraft.findUnique({ where: { userId } });
  return row ? toView(row) : null;
}

export interface SaveDraftInput {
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
      vertical: input.vertical ?? existing.vertical,
      currentStep: input.currentStep ?? existing.currentStep,
      completedSteps: [...completed],
      data,
    },
  });
  return toView(row);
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
): string[] {
  const missing: string[] = [];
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
  const steps = stepsFor(definition);
  // Offerings live in their own table once a brand exists; before that the wizard keeps a count.
  const offeringCount = Number(data.__offeringCount ?? 0);
  const missing = missingForReadiness(definition, data, offeringCount);
  return {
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
  const name = (d.name ?? "").trim();
  if (!name) throw new Error("Add your business name before finishing.");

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
      industry: vertical.industryKeys[0] ?? "other",
      vertical: draft.vertical,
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

  if (offerings.length)
    await setOfferings(
      userId,
      brandId,
      offerings.filter((o) => o.name.trim()),
    );

  // The vertical's own answers — booking number, store URL, cuisine — live on the brain, which is
  // what resolveDestinations() reads to work out where a tracked CTA should land.
  const verticalFields: Record<string, string> = {};
  for (const field of vertical.onboardingFields) {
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

  const offeringCount = await prisma.offering.count({ where: { brandId } });
  const missing = missingForReadiness(vertical, d, offeringCount);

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
