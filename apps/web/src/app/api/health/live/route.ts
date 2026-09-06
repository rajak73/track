import { NextResponse } from "next/server";

/**
 * Liveness (production activation §36): is this process running?
 *
 * Deliberately dependency-free — a database outage must not cause the orchestrator to kill
 * and restart healthy web processes. It also exposes nothing about configuration.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ ok: true, service: "web", time: new Date().toISOString() });
}
