import { prisma, type Prisma } from "@growthos/db";
import { brandExtractOutput } from "@growthos/ai";
import { getBrandSourceAdapter, type BrandSourceResult } from "@growthos/integrations";
import {
  verticalRegistry,
  type BusinessVertical,
  brandBrainSchema,
  ForbiddenError,
  INDIAN_REGIONS,
  PLANS,
  slugify,
  type BrandBrainInput,
} from "@growthos/shared";
import { getRouter } from "./context";
import { authorizeBrand, authorizeOrg } from "./tenancy";

const REGION_BY_CITY: Record<string, string> = {
  mumbai: "West",
  pune: "West",
  ahmedabad: "West",
  surat: "West",
  delhi: "North",
  jaipur: "North",
  lucknow: "North",
  chandigarh: "North",
  bengaluru: "South",
  bangalore: "South",
  hyderabad: "South",
  chennai: "South",
  kochi: "South",
  coimbatore: "South",
  visakhapatnam: "South",
  kolkata: "East",
  patna: "East",
  guwahati: "North-East",
  indore: "Central",
  bhopal: "Central",
  nagpur: "Central",
};

export function regionForCity(city?: string | null): string | null {
  if (!city) return null;
  return REGION_BY_CITY[city.toLowerCase().trim()] ?? (INDIAN_REGIONS.includes(city) ? city : null);
}

export async function createBrand(input: {
  userId: string;
  organizationId: string;
  workspaceId?: string;
  name: string;
  industry: string;
  /** Explicit vertical; derived from `industry` via the registry when omitted. */
  vertical?: BusinessVertical;
  website?: string;
  instagramHandle?: string;
  description?: string;
  city?: string;
  primaryLanguage?: string;
  isDemo?: boolean;
}) {
  await authorizeOrg(input.userId, input.organizationId, "brand:create");
  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: input.organizationId },
    include: { subscription: true, _count: { select: { brands: true } } },
  });
  const plan = PLANS[org.subscription?.plan ?? "FREE"];
  if (org._count.brands >= plan.maxBrands)
    throw new ForbiddenError(
      `${plan.name} plan allows ${plan.maxBrands} brand(s). Upgrade to add more.`,
    );
  const workspace = input.workspaceId
    ? await prisma.workspace.findFirstOrThrow({
        where: { id: input.workspaceId, organizationId: input.organizationId },
      })
    : await prisma.workspace.findFirstOrThrow({
        where: { organizationId: input.organizationId },
        orderBy: { createdAt: "asc" },
      });
  let slug = slugify(input.name) || "brand";
  let i = 1;
  while (
    await prisma.brand.findUnique({
      where: { workspaceId_slug: { workspaceId: workspace.id, slug } },
    })
  )
    slug = `${slugify(input.name)}-${++i}`;
  const languages = Array.from(new Set([input.primaryLanguage ?? "en", "en"]));
  return prisma.brand.create({
    data: {
      organizationId: input.organizationId,
      workspaceId: workspace.id,
      name: input.name,
      slug,
      industry: input.industry,
      vertical: input.vertical ?? verticalRegistry.fromIndustry(input.industry).key,
      city: input.city,
      region: regionForCity(input.city),
      website: input.website || null,
      instagramHandle: input.instagramHandle?.replace(/^@/, "") || null,
      primaryLanguage: input.primaryLanguage ?? "en",
      timezone: org.timezone,
      isDemo: input.isDemo ?? false,
      brain: {
        create: {
          brandName: input.name,
          brandDescription: input.description ?? "",
          industry: input.industry,
          location: input.city ?? "",
          website: input.website ?? "",
          languages,
          socialLinks: input.instagramHandle
            ? { instagram: `https://instagram.com/${input.instagramHandle.replace(/^@/, "")}` }
            : {},
          completeness: completenessOf({
            brandName: input.name,
            brandDescription: input.description ?? "",
            industry: input.industry,
            location: input.city ?? "",
            website: input.website ?? "",
            languages,
          }),
        },
      },
    },
    include: { brain: true },
  });
}

const COMPLETENESS_FIELDS: (keyof BrandBrainInput)[] = [
  "brandDescription",
  "industry",
  "products",
  "targetAudiences",
  "location",
  "usps",
  "painPoints",
  "brandVoice",
  "brandTone",
  "ctas",
  "languages",
  "visualStyle",
  "contentObjectives",
  "website",
  "whatsappLink",
  "priceRange",
];

export function completenessOf(brain: Partial<BrandBrainInput>): number {
  let filled = 0;
  for (const f of COMPLETENESS_FIELDS) {
    const v = brain[f];
    if (Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim().length > 0 : Boolean(v))
      filled++;
  }
  return Math.round((filled / COMPLETENESS_FIELDS.length) * 100);
}

export async function updateBrandBrain(
  userId: string,
  brandId: string,
  patch: Partial<BrandBrainInput>,
) {
  await authorizeBrand(userId, brandId, "brand:update");
  const current = await prisma.brandBrain.findUniqueOrThrow({ where: { brandId } });
  const merged = brandBrainSchema.parse({ ...toInput(current), ...patch });
  const updated = await prisma.brandBrain.update({
    where: { brandId },
    data: {
      ...merged,
      products: merged.products as Prisma.InputJsonValue,
      personas: merged.personas as Prisma.InputJsonValue,
      socialLinks: merged.socialLinks as Prisma.InputJsonValue,
      completeness: completenessOf(merged),
    },
  });
  await prisma.brand.update({
    where: { id: brandId },
    data: {
      name: merged.brandName,
      industry: merged.industry,
      city: merged.location || undefined,
      region: regionForCity(merged.location) ?? undefined,
      website: merged.website || null,
      primaryLanguage: merged.languages[0] ?? "en",
    },
  });
  return updated;
}

export function toInput(b: Prisma.BrandBrainGetPayload<object>): BrandBrainInput {
  return brandBrainSchema.parse({
    brandName: b.brandName,
    brandDescription: b.brandDescription,
    industry: b.industry,
    subIndustry: b.subIndustry,
    products: b.products,
    targetAudiences: b.targetAudiences,
    personas: b.personas,
    location: b.location,
    serviceRegions: b.serviceRegions,
    priceRange: b.priceRange,
    usps: b.usps,
    painPoints: b.painPoints,
    brandVoice: b.brandVoice,
    brandTone: b.brandTone,
    vocabulary: b.vocabulary,
    bannedWords: b.bannedWords,
    ctas: b.ctas,
    languages: b.languages,
    competitors: b.competitors,
    visualStyle: b.visualStyle,
    contentObjectives: b.contentObjectives,
    conversionObjectives: b.conversionObjectives,
    socialLinks: b.socialLinks,
    website: b.website,
    whatsappLink: b.whatsappLink,
    brandSafetyRules: b.brandSafetyRules,
    colors: b.colors,
    fonts: b.fonts,
  });
}

export interface ExtractionSource {
  type:
    | "WEBSITE"
    | "INSTAGRAM"
    | "MANUAL"
    | "SHOPIFY"
    | "WOOCOMMERCE"
    | "GOOGLE_BUSINESS_PROFILE"
    | "WHATSAPP_CATALOG"
    | "PDF";
  ref: string;
}

/** Brand extraction job: adapters gather raw signals → medium-tier LLM → merge into Brand Brain (user edits win). */
export async function runBrandExtraction(brandId: string, sources: ExtractionSource[]) {
  const brand = await prisma.brand.findUniqueOrThrow({
    where: { id: brandId },
    include: { brain: true },
  });
  const gathered: BrandSourceResult[] = [];
  const errors: string[] = [];
  for (const s of sources) {
    const adapter = getBrandSourceAdapter(s.type);
    if (!adapter) {
      errors.push(`${s.type}: unknown source`);
      continue;
    }
    if (!adapter.isAvailable()) {
      errors.push(`${s.type}: adapter not configured`);
      continue;
    }
    try {
      gathered.push(await adapter.extract(s.ref));
    } catch (err) {
      errors.push(`${s.type}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const pageText = gathered
    .map((g) => `[${g.sourceType}] ${g.title ?? ""}\n${g.description ?? ""}\n${g.text}`)
    .join("\n\n")
    .slice(0, 20000);
  const res = await getRouter().runLLM({
    task: "brand_extract",
    input: {
      name: brand.name,
      industry: brand.industry,
      description: brand.brain?.brandDescription,
      pageText,
      products: gathered.flatMap((g) => g.products),
    },
    system:
      "You are a brand strategist for Indian SMBs. Extract a structured Brand Brain from the supplied material. Be specific to India (₹ prices, cities, festivals). Return JSON matching the requested keys.",
    prompt: `Brand: ${brand.name}\nIndustry: ${brand.industry}\nCity: ${brand.city ?? "unknown"}\nMaterial:\n${pageText || "(no material — infer sensible defaults for this industry)"}`,
    schema: brandExtractOutput,
    ctx: { organizationId: brand.organizationId, brandId },
  });
  const current = brand.brain ? toInput(brand.brain) : ({} as Partial<BrandBrainInput>);
  const keep = <T>(existing: T | undefined, incoming: T): T =>
    Array.isArray(existing)
      ? existing.length
        ? existing
        : incoming
      : typeof existing === "string"
        ? existing.trim()
          ? existing
          : incoming
        : (existing ?? incoming);
  const links = Object.assign({}, ...gathered.map((g) => g.links), current.socialLinks ?? {});
  const colors = current.colors?.length
    ? current.colors
    : gathered.flatMap((g) => g.colors).slice(0, 4);
  const merged = brandBrainSchema.parse({
    ...current,
    brandName: brand.name,
    brandDescription: keep(current.brandDescription, res.data.brandDescription),
    industry: brand.industry,
    subIndustry: keep(current.subIndustry, res.data.subIndustry),
    products: keep(
      current.products,
      [...gathered.flatMap((g) => g.products), ...res.data.products].slice(0, 12),
    ),
    targetAudiences: keep(current.targetAudiences, res.data.targetAudiences),
    personas: keep(current.personas, res.data.personas),
    usps: keep(current.usps, res.data.usps),
    painPoints: keep(current.painPoints, res.data.painPoints),
    brandVoice: keep(current.brandVoice, res.data.brandVoice),
    brandTone: keep(current.brandTone, res.data.brandTone),
    vocabulary: keep(current.vocabulary, res.data.vocabulary),
    ctas: keep(current.ctas, res.data.ctas),
    priceRange: keep(current.priceRange, res.data.priceRange),
    visualStyle: keep(current.visualStyle, res.data.visualStyle),
    contentObjectives: keep(current.contentObjectives, res.data.contentObjectives),
    competitors: keep(current.competitors, res.data.competitors),
    brandSafetyRules: keep(current.brandSafetyRules, res.data.brandSafetyRules),
    socialLinks: links,
    whatsappLink: keep(current.whatsappLink, links.whatsapp ?? ""),
    website: current.website || sources.find((s) => s.type === "WEBSITE")?.ref || "",
    colors,
  });
  const prevSources = (brand.brain?.sources as unknown[] | undefined) ?? [];
  const updated = await prisma.brandBrain.update({
    where: { brandId },
    data: {
      ...merged,
      products: merged.products as Prisma.InputJsonValue,
      personas: merged.personas as Prisma.InputJsonValue,
      socialLinks: merged.socialLinks as Prisma.InputJsonValue,
      completeness: completenessOf(merged),
      sources: [
        ...prevSources,
        ...sources.map((s) => ({
          ...s,
          extractedAt: new Date().toISOString(),
          provider: res.provider,
          model: res.model,
        })),
      ] as Prisma.InputJsonValue,
    },
  });
  await prisma.brand.update({
    where: { id: brandId },
    data: {
      onboardingStep: Math.max(brand.onboardingStep, 2),
      region: brand.region ?? regionForCity(merged.location),
    },
  });
  return {
    brain: updated,
    errors,
    generation: { provider: res.provider, model: res.model, credits: res.credits },
  };
}
