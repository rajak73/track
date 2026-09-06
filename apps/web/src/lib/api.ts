import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError } from "@growthos/shared";
import { Prisma } from "@growthos/db";
import { requireApiUser, type SessionUser } from "./session";

export type RouteContext<P extends Record<string, string> = Record<string, string>> = {
  params: Promise<P>;
};

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(error: unknown) {
  if (error instanceof AppError)
    return NextResponse.json(
      { ok: false, error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status },
    );
  if (error instanceof ZodError)
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: "Invalid input", details: error.issues } },
      { status: 422 },
    );
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025")
    return NextResponse.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Not found" } },
      { status: 404 },
    );
  console.error(
    JSON.stringify({
      level: "error",
      msg: "api_error",
      error:
        error instanceof Error
          ? {
              name: error.name,
              message: error.message,
              stack: error.stack?.split("\n").slice(0, 4),
            }
          : String(error),
    }),
  );
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL",
        message: error instanceof Error ? error.message : "Something went wrong",
      },
    },
    { status: 500 },
  );
}

type Handler<P extends Record<string, string>> = (ctx: {
  req: NextRequest;
  user: SessionUser;
  params: P;
}) => Promise<Response>;

/** Wraps a route handler with auth + error mapping. */
export function withAuth<P extends Record<string, string> = Record<string, string>>(
  handler: Handler<P>,
) {
  return async (req: NextRequest, ctx: RouteContext<P>) => {
    try {
      const user = await requireApiUser();
      const params = await ctx.params;
      return await handler({ req, user, params });
    } catch (err) {
      return fail(err);
    }
  };
}

export function withPublic<P extends Record<string, string> = Record<string, string>>(
  handler: (ctx: { req: NextRequest; params: P }) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: RouteContext<P>) => {
    try {
      const params = await ctx.params;
      return await handler({ req, params });
    } catch (err) {
      return fail(err);
    }
  };
}

export async function parseBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  const json = await req.json().catch(() => ({}));
  return schema.parse(json);
}

export function parseQuery<T>(req: NextRequest, schema: ZodType<T>): T {
  const obj: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((v, k) => (obj[k] = v));
  return schema.parse(obj);
}

const buckets = new Map<string, { count: number; reset: number }>();
/** Simple in-memory rate limiter for public endpoints (per-process; fronted by a CDN/WAF in prod). */
export function rateLimit(key: string, limit = 60, windowMs = 60_000): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  b.count += 1;
  return b.count <= limit;
}

export function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "local"
  );
}
