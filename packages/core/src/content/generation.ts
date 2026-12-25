import { prisma, type OpportunityStatus, type Prisma } from "@growthos/db";
import { scriptOutput, hooksOutput, captionOutput, type Scene } from "@growthos/ai";
import {
  composeFrame,
  makeThumbnail,
  renderSlideshow,
  templateFor,
  ffmpegAvailable,
  ffmpegDiagnosis,
  REEL_H,
  REEL_W,
  SQUARE,
  type BrandStyle,
} from "@growthos/rendering";
import {
  CONTENT_FORMAT_META,
  ConflictError,
  NotFoundError,
  randomCode,
  ValidationError,
  type ContentFormat,
} from "@growthos/shared";
import { getRouter, getStorage, tenantMediaKey } from "../context";
import { assertFinishedContent } from "../entitlements";
import {
  assertCredits,
  assertPremiumSeconds,
  consumeCredits,
  recordPremiumSecondsUsed,
} from "../credits";
import { assertWithinSpendLimits, estimatePremiumCostUsd } from "../spend-guard";
import { persistContentCogs } from "../content-cost";
import { toInput } from "../brand-brain";
import { authorizeBrand } from "../tenancy";

async function brandStyle(brandId: string): Promise<
  BrandStyle & {
    brainInput: ReturnType<typeof toInput>;
    organizationId: string;
    industry: string;
    city: string | null;
  }
> {
  const brand = await prisma.brand.findUniqueOrThrow({
    where: { id: brandId },
    include: { brain: true },
  });
  if (!brand.brain) throw new NotFoundError("Brand Brain missing");
  const brain = toInput(brand.brain);
  let logoBytes: Buffer | null = null;
  if (brand.logoAssetId) {
    const logo = await prisma.mediaAsset.findUnique({ where: { id: brand.logoAssetId } });
    if (logo) logoBytes = await getStorage().get(logo.storageKey);
  }
  return {
    name: brand.name,
    primaryColor: brain.colors[0] ?? "#7c3aed",
    secondaryColor: brain.colors[1] ?? "#0f172a",
    logoBytes,
    whatsappNumber: brain.whatsappLink,
    brainInput: brain,
    organizationId: brand.organizationId,
    industry: brand.industry,
    city: brand.city,
  };
}

async function storeAsset(
  brandId: string,
  key: string,
  bytes: Buffer,
  mimeType: string,
  kind: "IMAGE" | "VIDEO" | "AUDIO",
  extra: Partial<Prisma.MediaAssetUncheckedCreateInput> = {},
) {
  const obj = await getStorage().put(key, bytes, mimeType);
  return prisma.mediaAsset.create({
    data: {
      brandId,
      kind,
      // storageKey only: the URL is derived at read time so changing origin cannot orphan the row.
      storageKey: obj.key,
      mimeType,
      sizeBytes: obj.sizeBytes,
      source: "RENDERED",
      ...extra,
    },
  });
}

function frameSpecs(scenes: Scene[], cta: string, format: string) {
  return scenes.map((s, i) => ({
    text: s.onScreenText,
    index: i,
    total: scenes.length,
    cta: i === scenes.length - 1 ? cta : undefined,
    kind:
      i === 0 ? ("hook" as const) : i === scenes.length - 1 ? ("cta" as const) : ("body" as const),
    aiLabel: "AI-assisted",
    price: undefined as string | undefined,
    backgroundBytes: null as Buffer | null,
    formatIsSquare: format === "CAROUSEL" || format === "IMAGE" || format === "MEME",
  }));
}

/**
 * Runs a generation step and restores the opportunity's previous status if it throws.
 *
 * Generation is the only place that moves an opportunity into GENERATING, so it is also the
 * only place that can put it back. Leaving it stuck there would make a provider outage look
 * like lost work.
 */
async function withOpportunityRollback<T>(
  opportunityId: string,
  previousStatus: OpportunityStatus,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (err) {
    await prisma.contentOpportunity
      .update({
        where: { id: opportunityId },
        data: { status: previousStatus },
      })
      .catch(() => undefined);
    throw err;
  }
}

/**
 * Stage 1 — cheap preview. Creates the ContentItem (if needed) and version 1 with script,
 * caption, storyboard and low-res preview frames. Charges only LLM credits (near-zero on mock).
 */
export async function generatePreview(opportunityId: string, opts: { userId?: string } = {}) {
  const opp = await prisma.contentOpportunity.findUniqueOrThrow({
    where: { id: opportunityId },
    include: { trend: true },
  });
  if (!["APPROVED", "EDIT_REQUESTED", "GENERATING"].includes(opp.status))
    throw new ValidationError(`Opportunity is ${opp.status}; approve it first`);
  // Claimed in one conditional update: of two runs racing for the same idea, only one generates
  // and charges. A failure after the claim puts the status back, so the idea stays retryable (§52).
  const claim = await prisma.contentOpportunity.updateMany({
    where: { id: opportunityId, status: { in: ["APPROVED", "EDIT_REQUESTED"] } },
    data: { status: "GENERATING" },
  });
  if (!claim.count) throw new ConflictError("A preview for this idea is already being generated");
  return withOpportunityRollback(opportunityId, opp.status, () => buildPreview(opp, opts));
}

async function buildPreview(
  opp: Prisma.ContentOpportunityGetPayload<{ include: { trend: true } }>,
  opts: { userId?: string },
) {
  const opportunityId = opp.id;
  const style = await brandStyle(opp.brandId);
  const format = opp.format as ContentFormat;
  let item = await prisma.contentItem.findFirst({ where: { opportunityId, brandId: opp.brandId } });
  if (!item)
    item = await prisma.contentItem.create({
      data: {
        brandId: opp.brandId,
        opportunityId,
        title: opp.title,
        format,
        language: opp.language,
        objective: opp.objective,
        ctaType: opp.ctaType,
        offeringId: opp.offeringId,
        attributionCode: randomCode(8),
        status: "DRAFT",
        provenance: { trendId: opp.trendId, generatedBy: "growthos-pipeline", stage: "preview" },
      },
    });
  const sceneCount =
    format === "CAROUSEL"
      ? 6
      : format === "IMAGE" || format === "MEME" || format === "TEXT_POST"
        ? 1
        : 5;
  const ctx = {
    organizationId: style.organizationId,
    brandId: opp.brandId,
    contentItemId: item.id,
  };
  const script = await getRouter().runLLM({
    task: "script_generate",
    input: {
      brain: style.brainInput,
      opportunity: {
        title: opp.title,
        hook: opp.hook,
        concept: opp.concept,
        format,
        cta: opp.cta,
        language: opp.language,
        audience: opp.targetAudience,
      },
      sceneCount,
    },
    system: `You write short-form social scripts for Indian brands. Language: ${opp.language}. Respect banned words and brand voice. Return JSON: hook, caption (with line breaks + 1 CTA), script (array of ${sceneCount} scenes: index, durationSec (2-6), onScreenText (≤ 12 words), voiceover (spoken line), visual (shot description)), cta, hashtags (6-10, no spaces).`,
    prompt: JSON.stringify({
      brand: style.brainInput,
      opportunity: {
        title: opp.title,
        hook: opp.hook,
        concept: opp.concept,
        cta: opp.cta,
        audience: opp.targetAudience,
        format,
        objective: opp.objective,
      },
      trend: opp.trend
        ? { title: opp.trend.title, hook: opp.trend.hook, audio: opp.trend.audio }
        : null,
    }),
    schema: scriptOutput,
    ctx,
    minCredits: 1,
  });
  // Recompute the hybrid composition so the preview shows exactly what the final render
  // will cost in premium seconds (BR-009 + BR-011).
  const breakdown = (opp.scoreBreakdown ?? {}) as { reelPlan?: { premiumSeconds?: number } | null };
  const reelPlan = breakdown.reelPlan ?? null;
  const reelPlanPremiumSeconds = Math.max(0, Number(reelPlan?.premiumSeconds ?? 0));
  const template = templateFor(format, null);
  const version = await prisma.contentVersion.create({
    data: {
      contentItemId: item.id,
      version: (await prisma.contentVersion.count({ where: { contentItemId: item.id } })) + 1,
      language: opp.language,
      hook: script.data.hook,
      caption: script.data.caption,
      script: script.data.script as unknown as Prisma.InputJsonValue,
      cta: script.data.cta,
      hashtags: script.data.hashtags,
      templateKey: template.key,
      stage: "PREVIEW",
      reelPlan: (reelPlan ?? {}) as Prisma.InputJsonValue,
      premiumSeconds: reelPlanPremiumSeconds,
      estimatedCredits: opp.estimatedCredits,
      createdById: opts.userId,
      note: "Preview generated from approved opportunity",
      storyboard: {
        scenes: script.data.script.map((s) => ({
          index: s.index,
          visual: s.visual,
          durationSec: s.durationSec,
        })),
        template: template.key,
      },
    },
  });
  const previews = await renderPreviewFrames(
    item.id,
    version.id,
    script.data.script,
    script.data.cta,
    format,
    template.key,
    style,
  );
  await prisma.contentVersion.update({
    where: { id: version.id },
    data: { previewAssetIds: previews.map((p) => p.id) },
  });
  const updated = await prisma.contentItem.update({
    where: { id: item.id },
    data: {
      currentVersionId: version.id,
      status: "NEEDS_APPROVAL",
      generationCredits: { increment: script.credits },
      generationCostUsd: { increment: script.costUsd },
    },
  });
  if (script.credits > 0)
    await consumeCredits({
      organizationId: style.organizationId,
      credits: script.credits,
      description: `Preview script: ${opp.title.slice(0, 60)}`,
      contentItemId: item.id,
      generationId: script.generationId,
      referenceKey: script.generationId ? `gen:${script.generationId}` : undefined,
    });
  await prisma.contentOpportunity.update({
    where: { id: opportunityId },
    data: { status: "GENERATED" },
  });
  return { item: updated, version };
}

async function renderPreviewFrames(
  contentItemId: string,
  versionId: string,
  scenes: Scene[],
  cta: string,
  format: string,
  templateKey: string,
  style: BrandStyle & { organizationId: string },
) {
  const template = templateFor(format, templateKey);
  const brandId = (
    await prisma.contentItem.findUniqueOrThrow({
      where: { id: contentItemId },
      select: { brandId: true },
    })
  ).brandId;
  const isSquare = format === "CAROUSEL" || format === "IMAGE" || format === "MEME";
  const size = isSquare ? { w: 540, h: 540 } : { w: 540, h: 960 };
  const assets = [];
  const specs = frameSpecs(scenes, cta, format);
  for (const spec of specs) {
    const png = await composeFrame(spec, template, style, size);
    const thumb = await makeThumbnail(png, 360);
    assets.push(
      await storeAsset(
        brandId,
        tenantMediaKey({
          organizationId: style.organizationId,
          brandId,
          scope: "previews",
          parts: [contentItemId, versionId],
          name: `preview-${spec.index}.jpg`,
        }),
        thumb,
        "image/jpeg",
        "IMAGE",
        {
          width: 360,
          height: Math.round((360 * size.h) / size.w),
          label: `Preview frame ${spec.index + 1}`,
          metadata: { versionId, stage: "PREVIEW", index: spec.index },
        },
      ),
    );
  }
  return assets;
}

/**
 * Stage 2 — final render after user approval. Deterministic rendering (sharp + ffmpeg),
 * TTS voiceover when the format calls for it, generative video only for GENERATIVE_VIDEO.
 * Credits are asserted before any expensive work and consumed on success.
 */
export async function generateFinal(contentItemId: string, opts: { userId?: string } = {}) {
  const item = await prisma.contentItem.findUniqueOrThrow({
    where: { id: contentItemId },
    include: {
      currentVersion: true,
      brand: {
        include: {
          assets: {
            where: { kind: { in: ["IMAGE", "VIDEO"] }, source: { in: ["UPLOAD", "SEED"] } },
          },
        },
      },
    },
  });
  const version = item.currentVersion;
  if (!version) throw new ValidationError("No version to render");
  const format = item.format as ContentFormat;
  const meta = CONTENT_FORMAT_META[format]!;
  const style = await brandStyle(item.brandId);
  // The plan chosen at opportunity time is re-planned against today's budget so a render
  // can never exceed the premium ceiling just because it was queued earlier (RULE-03).
  const storedPlan = (version.reelPlan ?? null) as { premiumSeconds?: number } | null;
  // reelPlan is JSON written by a model-planned route, so it is untrusted input by the time it
  // gets here. Math.max(0, NaN) is NaN, and NaN then passes every downstream `>` comparison —
  // including the premium cost ceiling. Anything non-finite means no premium footage.
  const plannedSeconds = Number(storedPlan?.premiumSeconds ?? version.premiumSeconds ?? 0);
  const premiumSeconds = Number.isFinite(plannedSeconds) ? Math.max(0, plannedSeconds) : 0;
  if (premiumSeconds > 0) await assertPremiumSeconds(style.organizationId, premiumSeconds);
  // The second meter (§26): finished pieces, counted separately from the premium seconds inside
  // them. A no-op on every Business plan, which does not meter finished content at all.
  await assertFinishedContent(style.organizationId);
  // Reserved, not yet spent. Premium seconds are only genuinely consumed if a premium provider
  // actually produces footage; on a fallback the reservation is released below rather than
  // billed for a slideshow the owner could have had for the base price (§52).
  const premiumReservedCredits = Math.ceil(premiumSeconds * 4);
  const required = meta.baseCredits + premiumReservedCredits;
  await assertCredits(style.organizationId, required);
  // Credits protect the customer's wallet; this protects ours. A retry storm or a mispriced
  // model must not be able to spend real provider money at machine speed (§17).
  await assertWithinSpendLimits({
    organizationId: style.organizationId,
    brandId: item.brandId,
    estimatedUsd: estimatePremiumCostUsd(premiumSeconds),
  });
  const scenes = (version.script as unknown as Scene[]) ?? [];
  if (!scenes.length) throw new ValidationError("Version has no script");
  const template = templateFor(format, version.templateKey);
  const ctx = {
    organizationId: style.organizationId,
    brandId: item.brandId,
    contentItemId,
    versionId: version.id,
  };
  const finalAssets = [];
  let credits = required;
  let costUsd = 0;
  // Whether the premium generator actually produced the footage, as opposed to falling back to
  // the deterministic render. Provenance must describe what ran, not what was requested (§52).
  let generativeVideoUsed = false;
  const backgrounds: (Buffer | null)[] = [];
  for (const a of item.brand.assets.filter((x) => x.kind === "IMAGE").slice(0, scenes.length))
    backgrounds.push(await getStorage().get(a.storageKey));
  const specs = frameSpecs(scenes, version.cta, format).map((s, i) => ({
    ...s,
    backgroundBytes: backgrounds[i % Math.max(1, backgrounds.length)] ?? null,
  }));

  if (format === "TEXT_POST") {
    // nothing to render
  } else if (format === "IMAGE" || format === "MEME" || format === "CAROUSEL") {
    const size = { w: SQUARE, h: SQUARE };
    const list = format === "CAROUSEL" ? specs : [specs[0]!];
    if (!backgrounds.length && format !== "MEME") {
      const img = await getRouter().generateImage(
        {
          prompt: `${style.brainInput.visualStyle || "clean product photography"}: ${scenes[0]!.visual || item.title}`,
          width: size.w,
          height: size.h,
          brandColors: style.brainInput.colors,
          label: item.brand.name,
        },
        ctx,
      );
      costUsd += img.costUsd;
      credits += img.credits;
      for (const s of list) s.backgroundBytes = img.bytes;
    }
    for (const s of list) {
      const png = await composeFrame(s, template, style, size);
      finalAssets.push(
        await storeAsset(
          item.brandId,
          tenantMediaKey({
            organizationId: item.brand.organizationId,
            brandId: item.brandId,
            scope: "renders",
            parts: [contentItemId, version.id],
            name: `final-${s.index}.png`,
          }),
          png,
          "image/png",
          "IMAGE",
          {
            width: size.w,
            height: size.h,
            label: `Final ${format.toLowerCase()} ${s.index + 1}`,
            metadata: { versionId: version.id, stage: "FINAL", index: s.index },
          },
        ),
      );
    }
  } else {
    // Video formats
    let voiceover: { bytes: Buffer; ext: string } | null = null;
    if (format === "VOICEOVER_REEL" || format === "AI_UGC") {
      const text = scenes.map((s) => s.voiceover || s.onScreenText).join(". ");
      const tts = await getRouter().synthesize({ text, language: version.language }, ctx);
      voiceover = { bytes: tts.bytes, ext: tts.mimeType.includes("wav") ? "wav" : "mp3" };
      credits += tts.credits;
      costUsd += tts.costUsd;
      finalAssets.push(
        await storeAsset(
          item.brandId,
          tenantMediaKey({
            organizationId: item.brand.organizationId,
            brandId: item.brandId,
            scope: "renders",
            parts: [contentItemId, version.id],
            name: `voiceover.${voiceover.ext}`,
          }),
          voiceover.bytes,
          tts.mimeType,
          "AUDIO",
          {
            durationSec: tts.durationSec,
            label: "Voiceover",
            metadata: { versionId: version.id, provider: tts.provider },
          },
        ),
      );
    }
    let videoBytes: Buffer | null = null;
    if (format === "GENERATIVE_VIDEO" || format === "AI_UGC") {
      const gen = await getRouter().generateVideo(
        {
          prompt: `${scenes.map((s) => s.visual).join(". ")}. Vertical 9:16, Indian setting.`,
          durationSec: scenes.reduce((a, s) => a + s.durationSec, 0),
          aspect: "9:16",
        },
        ctx,
      );
      costUsd += gen.costUsd;
      credits += gen.credits;
      if (!gen.placeholder && gen.bytes) {
        videoBytes = gen.bytes;
        generativeVideoUsed = true;
      }
    }
    if (!videoBytes) {
      if (!(await ffmpegAvailable()))
        // Say which of the two it is. "Install ffmpeg" sends an operator to fix something that
        // is already installed when the real answer is that the host was too busy to answer.
        throw new Error((await ffmpegDiagnosis()).reason);
      const frames = [];
      for (const s of specs)
        frames.push({
          png: await composeFrame(s, template, style, { w: REEL_W, h: REEL_H }),
          durationSec: scenes[s.index]?.durationSec ?? 3,
        });
      const rendered = await renderSlideshow({
        frames,
        voiceover,
        width: REEL_W,
        height: REEL_H,
        fps: 30,
      });
      videoBytes = rendered.bytes;
      await prisma.generation.create({
        data: {
          organizationId: style.organizationId,
          brandId: item.brandId,
          contentItemId,
          versionId: version.id,
          kind: "RENDER",
          task: "render_video",
          provider: "ffmpeg",
          model: "libx264",
          tier: "cheap",
          latencyMs: 0,
          costUsd: 0.002,
          credits: 0,
          status: "SUCCESS",
        },
      });
    }
    const cover = await composeFrame(specs[0]!, template, style, { w: 540, h: 960 });
    finalAssets.push(
      await storeAsset(
        item.brandId,
        tenantMediaKey({
          organizationId: item.brand.organizationId,
          brandId: item.brandId,
          scope: "renders",
          parts: [contentItemId, version.id],
          name: "cover.png",
        }),
        cover,
        "image/png",
        "IMAGE",
        {
          width: 540,
          height: 960,
          label: "Cover",
          metadata: { versionId: version.id, stage: "FINAL", role: "cover" },
        },
      ),
    );
    finalAssets.push(
      await storeAsset(
        item.brandId,
        tenantMediaKey({
          organizationId: item.brand.organizationId,
          brandId: item.brandId,
          scope: "renders",
          parts: [contentItemId, version.id],
          name: "final.mp4",
        }),
        videoBytes,
        "video/mp4",
        "VIDEO",
        {
          width: REEL_W,
          height: REEL_H,
          durationSec: scenes.reduce((a, s) => a + s.durationSec, 0),
          label: "Final reel",
          metadata: { versionId: version.id, stage: "FINAL", role: "video" },
        },
      ),
    );
  }
  // What actually happened decides what is charged. getPremiumBudget() meters the allowance off
  // ContentVersion.premiumSeconds, so leaving the planned figure on a fallback render would eat
  // the owner's premium seconds for footage no provider ever generated.
  const premiumSecondsUsed = generativeVideoUsed ? premiumSeconds : 0;
  if (!generativeVideoUsed) credits -= premiumReservedCredits;
  // Anything beyond this period's allowance comes out of what she bought, and that has to be
  // written down — purchased seconds are paid for and must not reappear next month (§34). Recorded
  // before the version becomes FINAL, because that is what meters the allowance.
  await recordPremiumSecondsUsed(style.organizationId, premiumSecondsUsed);
  await prisma.contentVersion.update({
    where: { id: version.id },
    data: {
      finalAssetIds: finalAssets.map((a) => a.id),
      stage: "FINAL",
      premiumSeconds: premiumSecondsUsed,
    },
  });
  await consumeCredits({
    organizationId: style.organizationId,
    credits,
    description: `Final render (${meta.label}): ${item.title.slice(0, 60)}`,
    contentItemId,
    referenceKey: `render:${version.id}`,
  });
  const updated = await prisma.contentItem.update({
    where: { id: contentItemId },
    data: {
      status: "APPROVED",
      generationCredits: { increment: credits },
      generationCostUsd: { increment: costUsd },
      provenance: {
        ...(item.provenance as object),
        stage: "final",
        renderedAt: new Date().toISOString(),
        renderer: generativeVideoUsed ? "generative+ffmpeg" : "sharp+ffmpeg",
        premiumSecondsPlanned: premiumSeconds,
        premiumSecondsUsed,
        premiumFallback: premiumSeconds > 0 && !generativeVideoUsed,
      },
    },
  });
  await persistContentCogs(contentItemId).catch(() => undefined);
  if (opts.userId)
    await prisma.auditLog.create({
      data: {
        organizationId: style.organizationId,
        userId: opts.userId,
        action: "content.render_final",
        entity: "ContentItem",
        entityId: contentItemId,
        metadata: { credits },
      },
    });
  return {
    item: updated,
    assets: finalAssets,
    credits,
    premiumSecondsUsed,
    premiumFallback: premiumSeconds > 0 && !generativeVideoUsed,
  };
}

/** Regenerate a single part (hook | caption | script) into a NEW version — never destroys history. */
export async function regeneratePart(
  userId: string,
  brandId: string,
  contentItemId: string,
  part: "hook" | "caption" | "script" | "all",
) {
  await authorizeBrand(userId, brandId, "content:update");
  const item = await prisma.contentItem.findFirstOrThrow({
    where: { id: contentItemId, brandId },
    include: { currentVersion: true, opportunity: true },
  });
  const v = item.currentVersion;
  if (!v) throw new ValidationError("No current version");
  const style = await brandStyle(brandId);
  const ctx = { organizationId: style.organizationId, brandId, contentItemId };
  let data: Prisma.ContentVersionUncheckedCreateInput = {
    contentItemId,
    version: (await prisma.contentVersion.count({ where: { contentItemId } })) + 1,
    reelPlan: (v.reelPlan ?? {}) as Prisma.InputJsonValue,
    premiumSeconds: v.premiumSeconds,
    estimatedCredits: v.estimatedCredits,
    language: v.language,
    hook: v.hook,
    caption: v.caption,
    script: v.script as Prisma.InputJsonValue,
    cta: v.cta,
    hashtags: v.hashtags,
    templateKey: v.templateKey,
    stage: "PREVIEW",
    createdById: userId,
    note: `Regenerated ${part}`,
    storyboard: v.storyboard as Prisma.InputJsonValue,
  };
  let credits = 0;
  if (part === "hook") {
    const r = await getRouter().runLLM({
      task: "hooks_generate",
      input: {
        brain: style.brainInput,
        concept: item.opportunity?.concept ?? item.title,
        language: v.language,
        count: 3,
      },
      system:
        "Generate 3 scroll-stopping hooks (≤ 12 words) in the requested language for Indian audiences. JSON: { hooks: [] }",
      prompt: JSON.stringify({
        concept: item.opportunity?.concept ?? item.title,
        language: v.language,
        previous: v.hook,
      }),
      schema: hooksOutput,
      ctx,
      minCredits: 1,
    });
    data.hook = r.data.hooks.find((h) => h !== v.hook) ?? r.data.hooks[0] ?? v.hook;
    credits += r.credits;
  } else if (part === "caption") {
    const r = await getRouter().runLLM({
      task: "caption_rewrite",
      input: {
        brain: style.brainInput,
        hook: v.hook,
        body: item.opportunity?.concept ?? "",
        cta: v.cta,
        language: v.language,
      },
      system:
        "Rewrite the caption for Instagram/YouTube Shorts in the requested language. JSON: { caption, hashtags }",
      prompt: JSON.stringify({
        hook: v.hook,
        cta: v.cta,
        language: v.language,
        previous: v.caption,
      }),
      schema: captionOutput,
      ctx,
      minCredits: 1,
    });
    data.caption = r.data.caption;
    data.hashtags = r.data.hashtags;
    credits += r.credits;
  } else {
    const r = await getRouter().runLLM({
      task: "script_generate",
      input: {
        brain: style.brainInput,
        opportunity: {
          title: item.title,
          hook: part === "all" ? item.opportunity?.hook : v.hook,
          concept: item.opportunity?.concept ?? "",
          format: item.format,
          cta: v.cta,
          language: v.language,
          audience: item.opportunity?.targetAudience ?? "",
        },
        sceneCount: Math.max(3, (v.script as unknown[]).length),
      },
      system:
        "Regenerate the script with a fresh angle. Same JSON shape as before: hook, caption, script[], cta, hashtags.",
      prompt: JSON.stringify({ title: item.title, language: v.language, previousHook: v.hook }),
      schema: scriptOutput,
      ctx,
      minCredits: 1,
    });
    data = {
      ...data,
      hook: part === "all" ? r.data.hook : v.hook,
      caption: part === "all" ? r.data.caption : v.caption,
      script: r.data.script as unknown as Prisma.InputJsonValue,
      cta: r.data.cta,
      hashtags: part === "all" ? r.data.hashtags : v.hashtags,
    };
    credits += r.credits;
  }
  const nv = await prisma.contentVersion.create({ data });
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
      status: "NEEDS_APPROVAL",
      generationCredits: { increment: credits },
    },
  });
  if (credits)
    await consumeCredits({
      organizationId: style.organizationId,
      credits,
      description: `Regenerate ${part}: ${item.title.slice(0, 50)}`,
      contentItemId,
    });
  return nv;
}

export { renderPreviewFrames, brandStyle };
