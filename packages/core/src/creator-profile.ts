import { prisma, type Prisma } from "@growthos/db";
import {
  CONTENT_PILLAR_PRESETS,
  CREATOR_GOAL_REGISTRY,
  CREATOR_NICHE_REGISTRY,
  NotFoundError,
  POSTING_FREQUENCY_COPY,
  ValidationError,
  creatorLearningTier,
  destinationsFor,
  quietDaysThreshold,
  type ContentPillarKey,
  type CreatorGoal,
  type CreatorNiche,
  type PostingFrequency,
} from "@growthos/shared";
import { authorizeBrand } from "./tenancy";

/**
 * Creator profile and content pillars — the Creator Mode counterpart to the Brand Brain's
 * business fields and the offerings catalogue (§5, §8).
 *
 * This service is deliberately thin. Everything the content engine needs to write a script —
 * voice, tone, languages, banned words, target audience — already lives in BrandBrain and is
 * read from there in both modes. What a creator has that a business does not is a niche, a set
 * of platforms, audience-growth goals and recurring themes, and that is all this file adds.
 */

export interface CreatorProfileInput {
  displayName?: string;
  handle?: string;
  niche?: CreatorNiche;
  subNiche?: string;
  primaryPlatform?: string;
  secondaryPlatforms?: string[];
  audienceDescription?: string;
  goals?: CreatorGoal[];
  postingFrequency?: PostingFrequency;
  preferredCta?: string;
  existingHandles?: Record<string, string>;
  contentStyle?: string;
}

export interface CreatorProfileView {
  brandId: string;
  displayName: string;
  handle: string;
  niche: CreatorNiche;
  nicheLabel: string;
  subNiche: string;
  primaryPlatform: string;
  secondaryPlatforms: string[];
  platforms: string[];
  destinations: string[];
  audienceDescription: string;
  goals: CreatorGoal[];
  primaryGoal: CreatorGoal | null;
  postingFrequency: PostingFrequency;
  postsPerWeek: number;
  quietDays: number;
  preferredCta: string;
  existingHandles: Record<string, string>;
  contentStyle: string;
}

function niche(key: string): CreatorNiche {
  return (key in CREATOR_NICHE_REGISTRY ? key : "OTHER") as CreatorNiche;
}

function frequency(key: string): PostingFrequency {
  return (key in POSTING_FREQUENCY_COPY ? key : "TWICE_A_WEEK") as PostingFrequency;
}

function toView(p: Prisma.CreatorProfileGetPayload<object>): CreatorProfileView {
  const n = niche(p.niche);
  const freq = frequency(p.postingFrequency);
  const goals = p.goals.filter((g): g is CreatorGoal => g in CREATOR_GOAL_REGISTRY);
  const platforms = [p.primaryPlatform, ...p.secondaryPlatforms].filter(
    (x, i, a) => x && a.indexOf(x) === i,
  );
  return {
    brandId: p.brandId,
    displayName: p.displayName,
    handle: p.handle,
    niche: n,
    nicheLabel: CREATOR_NICHE_REGISTRY[n].label,
    subNiche: p.subNiche,
    primaryPlatform: p.primaryPlatform,
    secondaryPlatforms: p.secondaryPlatforms,
    platforms,
    destinations: destinationsFor(platforms),
    audienceDescription: p.audienceDescription,
    goals,
    primaryGoal: goals[0] ?? null,
    postingFrequency: freq,
    postsPerWeek: POSTING_FREQUENCY_COPY[freq].postsPerWeek,
    quietDays: quietDaysThreshold(freq),
    preferredCta: p.preferredCta,
    existingHandles: (p.existingHandles ?? {}) as Record<string, string>,
    contentStyle: p.contentStyle,
  };
}

export async function getCreatorProfile(brandId: string): Promise<CreatorProfileView | null> {
  const row = await prisma.creatorProfile.findUnique({ where: { brandId } });
  return row ? toView(row) : null;
}

export async function requireCreatorProfile(brandId: string): Promise<CreatorProfileView> {
  const view = await getCreatorProfile(brandId);
  if (!view) throw new NotFoundError("This workspace has no creator profile");
  return view;
}

export async function upsertCreatorProfile(
  brandId: string,
  input: CreatorProfileInput,
): Promise<CreatorProfileView> {
  const handle = (input.handle ?? "").trim().replace(/^@/, "");
  if (handle && !/^[A-Za-z0-9._]{1,30}$/.test(handle)) {
    throw new ValidationError("A handle can only use letters, numbers, dots and underscores");
  }
  const data = {
    displayName: input.displayName?.trim() ?? "",
    handle,
    niche: input.niche ?? "OTHER",
    subNiche: input.subNiche?.trim() ?? "",
    primaryPlatform: input.primaryPlatform ?? "INSTAGRAM",
    secondaryPlatforms: input.secondaryPlatforms ?? [],
    audienceDescription: input.audienceDescription?.trim() ?? "",
    goals: input.goals ?? [],
    postingFrequency: input.postingFrequency ?? "TWICE_A_WEEK",
    preferredCta: input.preferredCta ?? "FOLLOW",
    existingHandles: (input.existingHandles ?? {}) as Prisma.InputJsonValue,
    contentStyle: input.contentStyle?.trim() ?? "",
  };
  const row = await prisma.creatorProfile.upsert({
    where: { brandId },
    create: { brandId, ...data },
    update: data,
  });
  return toView(row);
}

export async function updateCreatorProfileForUser(
  userId: string,
  brandId: string,
  input: CreatorProfileInput,
) {
  await authorizeBrand(userId, brandId, "brand:update");
  const existing = await prisma.creatorProfile.findUnique({ where: { brandId } });
  if (!existing) throw new NotFoundError("This workspace has no creator profile");
  // Partial update: only the keys actually sent are changed, so a form that renders one section
  // cannot silently blank the sections it did not render.
  return upsertCreatorProfile(brandId, {
    displayName: input.displayName ?? existing.displayName,
    handle: input.handle ?? existing.handle,
    niche: input.niche ?? niche(existing.niche),
    subNiche: input.subNiche ?? existing.subNiche,
    primaryPlatform: input.primaryPlatform ?? existing.primaryPlatform,
    secondaryPlatforms: input.secondaryPlatforms ?? existing.secondaryPlatforms,
    audienceDescription: input.audienceDescription ?? existing.audienceDescription,
    goals: input.goals ?? (existing.goals as CreatorGoal[]),
    postingFrequency: input.postingFrequency ?? frequency(existing.postingFrequency),
    preferredCta: input.preferredCta ?? existing.preferredCta,
    existingHandles:
      input.existingHandles ?? ((existing.existingHandles ?? {}) as Record<string, string>),
    contentStyle: input.contentStyle ?? existing.contentStyle,
  });
}

// =====================================================================
// CONTENT PILLARS
// =====================================================================

export interface ContentPillarInput {
  key?: ContentPillarKey;
  name: string;
  description?: string;
  priority?: number;
}

export interface ContentPillarView {
  id: string;
  key: ContentPillarKey;
  name: string;
  description: string;
  priority: number;
  active: boolean;
}

function pillarView(p: Prisma.ContentPillarGetPayload<object>): ContentPillarView {
  return {
    id: p.id,
    key: (p.key in CONTENT_PILLAR_PRESETS ? p.key : "CUSTOM") as ContentPillarKey,
    name: p.name,
    description: p.description,
    priority: p.priority,
    active: p.active,
  };
}

export async function listContentPillars(
  brandId: string,
  includeInactive = false,
): Promise<ContentPillarView[]> {
  const rows = await prisma.contentPillar.findMany({
    where: { brandId, ...(includeInactive ? {} : { active: true }) },
    orderBy: [{ priority: "desc" }, { name: "asc" }],
  });
  return rows.map(pillarView);
}

export async function listContentPillarsForUser(userId: string, brandId: string) {
  await authorizeBrand(userId, brandId, "brand:read");
  return listContentPillars(brandId);
}

/**
 * Replaces the pillar list in one operation, preserving ids for unchanged names — the same
 * shape as `setOfferings`, and deactivating rather than deleting for the same reason: published
 * content and performance records still point at the pillar they were made under.
 */
export async function setContentPillars(
  brandId: string,
  inputs: ContentPillarInput[],
): Promise<ContentPillarView[]> {
  const seen = new Set<string>();
  for (const i of inputs) {
    const name = i.name.trim();
    if (!name) throw new ValidationError("Every pillar needs a name");
    if (name.length > 60) throw new ValidationError(`Pillar name is too long: ${name}`);
    if (seen.has(name.toLowerCase())) throw new ValidationError(`Duplicate pillar: ${name}`);
    seen.add(name.toLowerCase());
  }
  const existing = await prisma.contentPillar.findMany({ where: { brandId } });
  const keep = new Set<string>();
  const out: ContentPillarView[] = [];
  for (const [index, i] of inputs.entries()) {
    const name = i.name.trim();
    const prior = existing.find((e) => e.name.toLowerCase() === name.toLowerCase());
    const data = {
      key: i.key ?? prior?.key ?? "CUSTOM",
      name,
      description: i.description ?? prior?.description ?? "",
      priority: i.priority ?? Math.max(0, inputs.length - index),
      active: true,
    };
    const saved = prior
      ? await prisma.contentPillar.update({ where: { id: prior.id }, data })
      : await prisma.contentPillar.create({ data: { brandId, ...data } });
    keep.add(saved.id);
    out.push(pillarView(saved));
  }
  await prisma.contentPillar.updateMany({
    where: { brandId, id: { notIn: [...keep] } },
    data: { active: false },
  });
  return out;
}

export async function setContentPillarsForUser(
  userId: string,
  brandId: string,
  inputs: ContentPillarInput[],
) {
  await authorizeBrand(userId, brandId, "pillar:manage");
  return setContentPillars(brandId, inputs);
}

/** The pillars a niche suggests, as ready-to-save inputs. Starting points, not a commitment. */
export function suggestedPillarsFor(key: CreatorNiche): ContentPillarInput[] {
  return CREATOR_NICHE_REGISTRY[key].suggestedPillars.map((p, i) => ({
    key: p,
    name: CONTENT_PILLAR_PRESETS[p].label,
    description: CONTENT_PILLAR_PRESETS[p].description,
    priority: 10 - i,
  }));
}

// =====================================================================
// READINESS
// =====================================================================

export interface CreatorReadinessItem {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
  /** False for items that improve results but do not block getting started. */
  required: boolean;
}

export interface CreatorReadiness {
  items: CreatorReadinessItem[];
  ready: boolean;
  /** 0..100, for the progress meter. Counts required items only. */
  percent: number;
  learningTier: { key: string; label: string; description: string };
}

/**
 * What a creator still needs before the product can do its job. The bar is deliberately lower
 * than the business pilot's activation gate: a creator with a niche, one pillar and some
 * footage can get a useful idea today, whereas a business without a tracked destination cannot
 * attribute anything and would be sold a promise the product could not keep.
 */
export async function getCreatorReadiness(brandId: string): Promise<CreatorReadiness> {
  const [profile, pillars, assets, published, decisions] = await Promise.all([
    getCreatorProfile(brandId),
    listContentPillars(brandId),
    prisma.mediaAsset.count({ where: { brandId } }),
    prisma.contentPerformanceRecord.count({
      where: { brandId, sourceClass: { in: ["REAL", "USER_SUPPLIED"] } },
    }),
    prisma.contentOpportunity.count({ where: { brandId, status: { not: "PROPOSED" } } }),
  ]);

  const items: CreatorReadinessItem[] = [
    {
      key: "niche",
      label: "Your niche is set",
      ok: Boolean(profile && profile.niche !== "OTHER") || Boolean(profile?.subNiche),
      detail: profile?.subNiche || profile?.nicheLabel || "Not chosen yet",
      required: true,
    },
    {
      key: "platform",
      label: "Where you post",
      ok: Boolean(profile?.platforms.length),
      detail: profile?.platforms.join(", ") || "No platform chosen",
      required: true,
    },
    {
      key: "goals",
      label: "What you are trying to grow",
      ok: Boolean(profile?.goals.length),
      detail: profile?.goals.length
        ? profile.goals.map((g) => CREATOR_GOAL_REGISTRY[g].label).join(", ")
        : "No goal chosen",
      required: true,
    },
    {
      key: "pillars",
      label: "At least two content pillars",
      ok: pillars.length >= 2,
      detail: pillars.length ? pillars.map((p) => p.name).join(", ") : "None yet",
      required: true,
    },
    {
      key: "audience",
      label: "Who you make it for",
      ok: Boolean(profile?.audienceDescription),
      detail: profile?.audienceDescription || "Not described yet",
      required: false,
    },
    {
      key: "assets",
      label: "Some of your own footage",
      ok: assets > 0,
      detail: assets ? `${assets} file(s)` : "Nothing uploaded — we can still use templates",
      required: false,
    },
    {
      key: "results",
      label: "Results from at least one post",
      ok: published > 0,
      detail: published
        ? `${published} post(s) with numbers`
        : "Add results after you post, and recommendations start learning from you",
      required: false,
    },
  ];

  const required = items.filter((i) => i.required);
  const done = required.filter((i) => i.ok).length;
  return {
    items,
    ready: done === required.length,
    percent: Math.round((done / required.length) * 100),
    learningTier: creatorLearningTier(published, decisions),
  };
}
