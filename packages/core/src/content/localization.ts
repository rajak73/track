import { prisma, type Prisma } from "@growthos/db";
import { localizeOutput, type Scene } from "@growthos/ai";
import { isLanguageEnabled, LANGUAGES, ValidationError } from "@growthos/shared";
import { getRouter } from "../context";
import { consumeCredits } from "../credits";
import { authorizeBrand } from "../tenancy";
import { brandStyle, renderPreviewFrames } from "./generation";

/**
 * Localization pipeline (not translation):
 * original concept → audience → region → language → cultural adaptation → local vocabulary
 * → currency → local CTA → tone → final version. Produces a NEW ContentVersion linked to the source.
 */
export async function localizeContent(
  userId: string,
  brandId: string,
  contentItemId: string,
  input: { language: string; region?: string; audience?: string },
) {
  await authorizeBrand(userId, brandId, "content:update");
  if (!isLanguageEnabled(input.language))
    throw new ValidationError(
      `${LANGUAGES[input.language]?.name ?? input.language} is not enabled yet`,
    );
  const item = await prisma.contentItem.findFirstOrThrow({
    where: { id: contentItemId, brandId },
    include: { currentVersion: true, opportunity: true, brand: true },
  });
  const src = item.currentVersion;
  if (!src) throw new ValidationError("No current version");
  const style = await brandStyle(brandId);
  const region = input.region ?? item.brand.region ?? "Pan-India";
  const audience =
    input.audience ?? item.opportunity?.targetAudience ?? style.brainInput.targetAudiences[0] ?? "";
  const res = await getRouter().runLLM({
    task: "localize",
    input: {
      brain: style.brainInput,
      source: {
        hook: src.hook,
        caption: src.caption,
        script: src.script,
        cta: src.cta,
        hashtags: src.hashtags,
        language: src.language,
      },
      targetLanguage: input.language,
      region,
      audience,
    },
    system: `You localize Indian marketing content. Target: ${LANGUAGES[input.language]?.name ?? input.language} for ${region}, audience: ${audience}. Do NOT translate literally. Adapt idioms, references, currency (₹), festivals, local CTAs (WhatsApp-first) and tone. Hinglish must be natural spoken Hinglish in Latin script. Keep product names. Return JSON: hook, caption, script (same scene count), cta, hashtags, culturalNotes (what you adapted and why).`,
    prompt: JSON.stringify({
      source: {
        hook: src.hook,
        caption: src.caption,
        script: src.script,
        cta: src.cta,
        hashtags: src.hashtags,
        language: src.language,
      },
      brandVoice: style.brainInput.brandVoice,
      bannedWords: style.brainInput.bannedWords,
      vocabulary: style.brainInput.vocabulary,
    }),
    schema: localizeOutput,
    ctx: { organizationId: style.organizationId, brandId, contentItemId, versionId: src.id },
    minCredits: 1,
  });
  const nv = await prisma.contentVersion.create({
    data: {
      contentItemId,
      version: (await prisma.contentVersion.count({ where: { contentItemId } })) + 1,
      reelPlan: (src.reelPlan ?? {}) as Prisma.InputJsonValue,
      premiumSeconds: src.premiumSeconds,
      estimatedCredits: src.estimatedCredits,
      language: input.language,
      region,
      hook: res.data.hook,
      caption: res.data.caption,
      script: res.data.script as unknown as Prisma.InputJsonValue,
      cta: res.data.cta,
      hashtags: res.data.hashtags,
      templateKey: src.templateKey,
      stage: "PREVIEW",
      localizedFromId: src.id,
      culturalNotes: res.data.culturalNotes,
      createdById: userId,
      note: `Localized to ${LANGUAGES[input.language]?.name ?? input.language} (${region})`,
      storyboard: src.storyboard as Prisma.InputJsonValue,
    },
  });
  const previews = await renderPreviewFrames(
    contentItemId,
    nv.id,
    nv.script as unknown as Scene[],
    nv.cta,
    item.format,
    nv.templateKey ?? "bold-hook",
    style,
  );
  await prisma.contentVersion.update({
    where: { id: nv.id },
    data: { previewAssetIds: previews.map((p) => p.id) },
  });
  await prisma.contentItem.update({
    where: { id: contentItemId },
    data: {
      currentVersionId: nv.id,
      language: input.language,
      status: "NEEDS_APPROVAL",
      generationCredits: { increment: res.credits },
    },
  });
  if (res.credits)
    await consumeCredits({
      organizationId: style.organizationId,
      credits: res.credits,
      description: `Localize → ${input.language}: ${item.title.slice(0, 50)}`,
      contentItemId,
      generationId: res.generationId,
      referenceKey: res.generationId ? `gen:${res.generationId}` : undefined,
    });
  return nv;
}
