import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import {
  AppError,
  CORRELATION_HEADER,
  clientIpFromHeaders,
  correlationIdFrom,
  createLogger,
  type LogContext,
} from "@growthos/shared";
import { Prisma } from "@growthos/db";
import { requireApiUser, type SessionUser } from "./session";

export type RouteContext<P extends Record<string, string> = Record<string, string>> = {
  params: Promise<P>;
};

const log = createLogger("web");

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

/**
 * Maps an error onto a response. The correlation id travels in the body and the header, so a
 * support operator can follow one failure across web, worker and provider logs (§32).
 */
export function fail(error: unknown, correlationId?: string) {
  const headers = correlationId ? { [CORRELATION_HEADER]: correlationId } : undefined;
  if (error instanceof AppError)
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
          correlationId,
        },
      },
      { status: error.status, headers },
    );
  if (error instanceof ZodError)
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION",
          message: "Invalid input",
          details: error.issues,
          correlationId,
        },
      },
      { status: 422, headers },
    );
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025")
    return NextResponse.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Not found", correlationId } },
      { status: 404, headers },
    );
  log.error("api_error", {
    correlationId,
    error:
      error instanceof Error
        ? {
            name: error.name,
            message: error.message,
            stack: error.stack?.split("\n").slice(0, 4),
          }
        : String(error),
  });
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL",
        // An unexpected failure should not leak internals to the client; the correlation id
        // is what connects the user's report to the full server-side error.
        message: "Something went wrong",
        correlationId,
      },
    },
    { status: 500, headers },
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
    const correlationId = correlationIdFrom(req.headers.get(CORRELATION_HEADER));
    const started = Date.now();
    try {
      const user = await requireApiUser();
      const params = await ctx.params;
      const res = await handler({ req, user, params });
      res.headers.set(CORRELATION_HEADER, correlationId);
      log.debug("api_request", {
        correlationId,
        userId: user.id,
        method: req.method,
        path: req.nextUrl.pathname,
        status: res.status,
        ms: Date.now() - started,
      } satisfies LogContext);
      return res;
    } catch (err) {
      return fail(err, correlationId);
    }
  };
}

export function withPublic<P extends Record<string, string> = Record<string, string>>(
  handler: (ctx: { req: NextRequest; params: P }) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: RouteContext<P>) => {
    const correlationId = correlationIdFrom(req.headers.get(CORRELATION_HEADER));
    try {
      const params = await ctx.params;
      const res = await handler({ req, params });
      res.headers.set(CORRELATION_HEADER, correlationId);
      return res;
    } catch (err) {
      return fail(err, correlationId);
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

/**
 * Rate limit for public endpoints.
 *
 * Backed by Redis when configured, so the limit is shared across web instances rather than
 * multiplied by their number (§30). Falls back to a per-process counter in development, and
 * never rejects traffic because Redis itself is unhappy.
 */
export async function rateLimit(key: string, limit = 60, windowMs = 60_000): Promise<boolean> {
  const { checkRateLimit } = await import("@growthos/jobs");
  const result = await checkRateLimit(key, limit, windowMs);
  return result.allowed;
}

/** Client address as written by our trusted proxy (see `clientIpFromHeaders`). */
export function clientIp(req: NextRequest): string {
  return clientIpFromHeaders(req.headers);
}
