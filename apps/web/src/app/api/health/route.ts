import { NextResponse } from "next/server";
import { prisma } from "@growthos/db";
import { aiStatus } from "@growthos/core";
import { jobDriver } from "@growthos/jobs";

export async function GET() {
  let db = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = "error";
  }
  return NextResponse.json(
    { ok: db === "ok", db, jobDriver: jobDriver(), ai: aiStatus(), time: new Date().toISOString() },
    { status: db === "ok" ? 200 : 503 },
  );
}
