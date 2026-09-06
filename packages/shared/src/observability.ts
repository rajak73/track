/**
 * Structured logging, correlation and PII redaction (production activation §31, §32, §43).
 *
 * Provider-independent by design: this emits JSON on stdout, which every log platform can
 * ingest. If Sentry or Axiom credentials appear later, they consume this — nothing in the
 * application changes.
 *
 * Runs in the edge runtime too, so it must not import anything Node-specific.
 */

export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function threshold(): number {
  const configured = (process.env.LOG_LEVEL ?? "info").toLowerCase() as LogLevel;
  return LEVEL_ORDER[configured] ?? LEVEL_ORDER.info;
}

/**
 * Field names whose values are personal data. GrowthOS stores a customer's phone and name
 * because a salon typed them in; that is no reason to copy them into every log line.
 */
const PII_KEYS = new Set([
  "phone",
  "phonenumber",
  "mobile",
  "whatsapp",
  "email",
  "customername",
  "customeremail",
  "customerphone",
  "tonumber",
  "recipient",
  "address",
  "name",
  "message",
  "paymentreference",
  "note",
]);

const SECRET_KEYS = new Set([
  "password",
  "token",
  "accesstoken",
  "refreshtoken",
  "apikey",
  "secret",
  "authorization",
  "cookie",
  "signature",
]);

/** Keeps the shape of a phone or email for debugging without keeping the person. */
export function maskValue(value: string): string {
  if (value.includes("@")) {
    const [user, domain] = value.split("@");
    return `${(user ?? "").slice(0, 2)}***@${domain ?? ""}`;
  }
  const digits = value.replace(/\D/g, "");
  if (digits.length >= 8) return `***${digits.slice(-3)}`;
  return value.length > 6 ? `${value.slice(0, 2)}***` : "***";
}

/**
 * Removes secrets outright and masks personal data, recursively.
 *
 * Internal ids are deliberately preserved: they are what an operator needs to follow a
 * workflow, and they identify a row rather than a person.
 */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[deep]";
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const key = k.toLowerCase();
      if (SECRET_KEYS.has(key)) out[k] = "[redacted]";
      else if (PII_KEYS.has(key)) out[k] = typeof v === "string" ? maskValue(v) : "[redacted]";
      else out[k] = redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

export interface LogContext {
  /** Follows one workflow across request, job, generation, publication and tracking. */
  correlationId?: string;
  organizationId?: string;
  brandId?: string;
  userId?: string;
  jobId?: string;
  [key: string]: unknown;
}

export interface Logger {
  debug(msg: string, ctx?: LogContext): void;
  info(msg: string, ctx?: LogContext): void;
  warn(msg: string, ctx?: LogContext): void;
  error(msg: string, ctx?: LogContext): void;
  /** Returns a logger that stamps every line with the given context. */
  child(ctx: LogContext): Logger;
}

function emit(service: string, level: LogLevel, msg: string, ctx: LogContext) {
  if (LEVEL_ORDER[level] < threshold()) return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service,
    msg,
    ...(redact(ctx) as Record<string, unknown>),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export function createLogger(service: string, base: LogContext = {}): Logger {
  const make = (bound: LogContext): Logger => ({
    debug: (msg, ctx) => emit(service, "debug", msg, { ...bound, ...ctx }),
    info: (msg, ctx) => emit(service, "info", msg, { ...bound, ...ctx }),
    warn: (msg, ctx) => emit(service, "warn", msg, { ...bound, ...ctx }),
    error: (msg, ctx) => emit(service, "error", msg, { ...bound, ...ctx }),
    child: (ctx) => make({ ...bound, ...ctx }),
  });
  return make(base);
}

export const CORRELATION_HEADER = "x-correlation-id";

/** Short, URL-safe, unique enough for tracing. */
export function newCorrelationId(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 14);
}

/** Accepts an inbound id when it looks sane, so a trace can span services. */
export function correlationIdFrom(headerValue: string | null | undefined): string {
  const v = (headerValue ?? "").trim();
  return /^[A-Za-z0-9_-]{6,64}$/.test(v) ? v : newCorrelationId();
}
