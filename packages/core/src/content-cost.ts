import { prisma } from "@growthos/db";
import { CREDIT_TO_INR, round, USD_TO_INR } from "@growthos/shared";

/**
 * Rupee content economics (BRD §6). Credits alone are not enough — the pilot needs to
 * answer "what did this Reel actually cost us in rupees?".
 */
export interface ContentCogs {
  contentItemId: string;
  finalDurationSec: number;
  premiumSeconds: number;
  premiumProvider: string | null;
  premiumModel: string | null;
  /** Per-kind rupee cost. */
  premiumVideoInr: number;
  llmInr: number;
  imageInr: number;
  ttsInr: number;
  renderInr: number;
  translationInr: number;
  totalCogsInr: number;
  totalCogsUsd: number;
  creditsCharged: number;
  creditRevenueInr: number;
  generationCount: number;
  /**
   * True when every AI generation (LLM/image/video/TTS) came from a mock provider, so those
   * costs are ₹0 by construction rather than measured. Deterministic render cost is still real.
   */
  aiProvidersMocked: boolean;
}

const KIND_TO_FIELD: Record<
  string,
  keyof Pick<
    ContentCogs,
    "premiumVideoInr" | "llmInr" | "imageInr" | "ttsInr" | "renderInr" | "translationInr"
  >
> = {
  VIDEO: "premiumVideoInr",
  LLM: "llmInr",
  IMAGE: "imageInr",
  TTS: "ttsInr",
  RENDER: "renderInr",
  TRANSLATION: "translationInr",
};

export async function computeContentCogs(contentItemId: string): Promise<ContentCogs> {
  const [item, generations, versions] = await Promise.all([
    prisma.contentItem.findUniqueOrThrow({
      where: { id: contentItemId },
      select: { id: true, generationCredits: true },
    }),
    prisma.generation.findMany({ where: { contentItemId, status: "SUCCESS" } }),
    prisma.contentVersion.findMany({
      where: { contentItemId },
      select: { premiumSeconds: true, stage: true, script: true },
    }),
  ]);

  const out: ContentCogs = {
    contentItemId: item.id,
    finalDurationSec: 0,
    premiumSeconds: 0,
    premiumProvider: null,
    premiumModel: null,
    premiumVideoInr: 0,
    llmInr: 0,
    imageInr: 0,
    ttsInr: 0,
    renderInr: 0,
    translationInr: 0,
    totalCogsInr: 0,
    totalCogsUsd: 0,
    creditsCharged: item.generationCredits,
    creditRevenueInr: item.generationCredits * CREDIT_TO_INR,
    generationCount: generations.length,
    aiProvidersMocked:
      generations.filter((g) => g.kind !== "RENDER").length > 0 &&
      generations.filter((g) => g.kind !== "RENDER").every((g) => g.provider === "mock"),
  };

  const finalVersion = versions.find((v) => v.stage === "FINAL") ?? versions[0];
  if (finalVersion) {
    out.premiumSeconds = round(finalVersion.premiumSeconds, 2);
    const scenes = (finalVersion.script as { durationSec?: number }[] | null) ?? [];
    out.finalDurationSec = round(
      scenes.reduce((a, s) => a + (s.durationSec ?? 0), 0),
      1,
    );
  }

  for (const g of generations) {
    const field = KIND_TO_FIELD[g.kind];
    const inr = g.costUsd * USD_TO_INR;
    if (field) out[field] = round(out[field] + inr, 4);
    out.totalCogsUsd = round(out.totalCogsUsd + g.costUsd, 6);
    if (g.kind === "VIDEO" && g.provider !== "mock") {
      out.premiumProvider = g.provider;
      out.premiumModel = g.model;
      if (g.actualDurationSec)
        out.premiumSeconds = round(Math.max(out.premiumSeconds, g.actualDurationSec), 2);
    }
  }
  out.totalCogsInr = round(out.totalCogsUsd * USD_TO_INR, 2);
  return out;
}

/** Persists the breakdown on the content item so pilot reporting does not recompute it. */
export async function persistContentCogs(contentItemId: string): Promise<ContentCogs> {
  const cogs = await computeContentCogs(contentItemId);
  await prisma.contentItem.update({
    where: { id: contentItemId },
    data: { cogsBreakdown: cogs as unknown as object, generationCostUsd: cogs.totalCogsUsd },
  });
  return cogs;
}

/** Human summary used in the Studio panel and the operator cockpit. */
export function describeCogs(c: ContentCogs): string {
  const parts = [`${c.finalDurationSec || 30}s final`, `${c.premiumSeconds}s premium`];
  if (c.premiumProvider) parts.push(`${c.premiumProvider}/${c.premiumModel}`);
  parts.push(`₹${c.totalCogsInr.toFixed(2)} COGS`);
  if (c.aiProvidersMocked)
    parts.push("(AI providers mocked — AI cost is ₹0 by construction, not measured)");
  return parts.join(" · ");
}
