import { prisma, type GenerationKind } from "@growthos/db";
import {
  createAIServices,
  describeAIServices,
  ModelRouter,
  type UsageContext,
  type UsageRecord,
  type UsageRecorder,
} from "@growthos/ai";
import { getStorage } from "@growthos/integrations";
export {
  parseStorageKey,
  verifyStorageSignature,
  signStorageKey,
  tenantMediaKey,
  publicMediaKey,
  DEFAULT_SIGNED_URL_TTL_SEC,
  type ObjectMetadata,
  type StorageScope,
} from "@growthos/integrations";

/** Persists every AI call as a Generation row (cost observability). */
export class PrismaUsageRecorder implements UsageRecorder {
  async record(ctx: UsageContext, u: UsageRecord): Promise<string> {
    const g = await prisma.generation.create({
      data: {
        organizationId: ctx.organizationId === "system" ? null : ctx.organizationId,
        brandId: ctx.brandId,
        contentItemId: ctx.contentItemId,
        versionId: ctx.versionId,
        kind: u.kind as GenerationKind,
        task: u.task,
        provider: u.provider,
        model: u.model,
        tier: u.tier,
        inputTokens: u.inputTokens,
        outputTokens: u.outputTokens,
        latencyMs: u.latencyMs,
        costUsd: u.costUsd,
        credits: u.credits,
        status: u.status,
        retryCount: u.retryCount,
        error: u.error,
        promptSummary: u.promptSummary,
        externalId: u.externalId,
        requestedDurationSec: u.requestedDurationSec,
        actualDurationSec: u.actualDurationSec,
        estimatedCostUsd: u.estimatedCostUsd,
        resultUrl: u.resultUrl,
      },
    });
    return g.id;
  }
}

let router: ModelRouter | null = null;
export function getRouter(): ModelRouter {
  if (!router) router = new ModelRouter(createAIServices(), new PrismaUsageRecorder());
  return router;
}

export function resetRouter(): void {
  router = null;
}

export function aiStatus() {
  return describeAIServices(getRouter().providers);
}

export { getStorage, prisma };

export function isDemoMode(): boolean {
  return (process.env.DEMO_MODE ?? "true") !== "false";
}

export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
