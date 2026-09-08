import { NextResponse } from "next/server";
import { prisma } from "@growthos/db";
import { getStorage, getProviderHealth } from "@growthos/core";
import { resolveModes } from "@growthos/shared";
import { pingJobQueue } from "@growthos/jobs";

/**
 * Readiness (production activation §36): can this process actually serve traffic?
 *
 * Checks only the dependencies a request needs. The response names which check failed but
 * never the connection string, provider or credential behind it.
 */
export const dynamic = "force-dynamic";

async function check(name: string, fn: () => Promise<unknown>) {
  const started = Date.now();
  try {
    await fn();
    return { name, ok: true, ms: Date.now() - started };
  } catch {
    return { name, ok: false, ms: Date.now() - started };
  }
}

export async function GET() {
  const modes = resolveModes();
  const checks = await Promise.all([
    check("database", () => prisma.$queryRaw`SELECT 1`),
    check("storage", async () => {
      // A read of a key that does not exist still proves the driver is reachable.
      await getStorage().head("healthcheck/does-not-exist");
    }),
    // Enqueueing is on the request path — approving an idea or starting a render fails outright
    // if the queue is unreachable — so Redis is a readiness dependency wherever it is the driver.
    ...(modes.jobs === "bullmq" ? [check("queue", () => pingJobQueue())] : []),
  ]);
  const ok = checks.every((c) => c.ok);

  // Reported, never fatal (§33). An unconfigured or externally blocked provider degrades one
  // capability; the export-first pilot works without any of them, and a deployment that called
  // itself dead because Meta has not approved an app would be telling an operator to fix
  // something they cannot fix and stopping traffic that was serving fine.
  const degraded = getProviderHealth()
    .filter((p) => p.state !== "LIVE" && p.state !== "SANDBOX")
    .map((p) => ({ provider: p.key, state: p.state }));

  return NextResponse.json(
    { ok, checks, degraded, time: new Date().toISOString() },
    { status: ok ? 200 : 503 },
  );
}
