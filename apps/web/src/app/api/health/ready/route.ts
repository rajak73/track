import { NextResponse } from "next/server";
import { prisma } from "@growthos/db";
import { getStorage } from "@growthos/core";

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
  const checks = await Promise.all([
    check("database", () => prisma.$queryRaw`SELECT 1`),
    check("storage", async () => {
      // A read of a key that does not exist still proves the driver is reachable.
      await getStorage().head("healthcheck/does-not-exist");
    }),
  ]);
  const ok = checks.every((c) => c.ok);
  return NextResponse.json(
    { ok, checks, time: new Date().toISOString() },
    { status: ok ? 200 : 503 },
  );
}
