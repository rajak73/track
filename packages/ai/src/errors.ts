/**
 * Provider failure classification (production activation §10).
 *
 * Mocks fail in one way; real providers fail in eight. Retrying an expired API key or a
 * content refusal burns money and delays the user's answer without any chance of success,
 * so every failure is classified before the retry loop decides what to do with it.
 */
export const PROVIDER_ERROR_KINDS = [
  "RATE_LIMIT",
  "TIMEOUT",
  "AUTH",
  "REFUSAL",
  "INVALID_REQUEST",
  "SERVER",
  "SCHEMA",
  "TRUNCATED",
  "UNKNOWN",
] as const;
export type ProviderErrorKind = (typeof PROVIDER_ERROR_KINDS)[number];

/** Only these can succeed on a second attempt. */
const RETRYABLE: ProviderErrorKind[] = ["RATE_LIMIT", "TIMEOUT", "SERVER", "SCHEMA", "TRUNCATED"];

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly provider: string;
  readonly status?: number;
  /** Honoured by the retry loop when the provider tells us how long to wait. */
  readonly retryAfterMs?: number;
  readonly retryable: boolean;

  constructor(
    message: string,
    opts: {
      kind: ProviderErrorKind;
      provider: string;
      status?: number;
      retryAfterMs?: number;
      cause?: unknown;
    },
  ) {
    super(message, { cause: opts.cause });
    this.name = "ProviderError";
    this.kind = opts.kind;
    this.provider = opts.provider;
    this.status = opts.status;
    this.retryAfterMs = opts.retryAfterMs;
    this.retryable = RETRYABLE.includes(opts.kind);
  }
}

function statusOf(err: unknown): number | undefined {
  const e = err as { status?: number; statusCode?: number; response?: { status?: number } };
  return e?.status ?? e?.statusCode ?? e?.response?.status;
}

function retryAfterMsOf(err: unknown): number | undefined {
  const headers = (err as { headers?: Record<string, string> })?.headers;
  const raw = headers?.["retry-after"] ?? headers?.["Retry-After"];
  if (!raw) return undefined;
  const seconds = Number(raw);
  return Number.isFinite(seconds) ? seconds * 1000 : undefined;
}

/**
 * Maps an arbitrary provider exception onto a kind the retry loop understands.
 * Anything unrecognised is UNKNOWN and therefore NOT retried — failing fast on an
 * unfamiliar error is safer than hammering a provider we do not understand.
 */
export function classifyProviderError(err: unknown, provider: string): ProviderError {
  if (err instanceof ProviderError) return err;
  const message = err instanceof Error ? err.message : String(err);
  const status = statusOf(err);
  const lower = message.toLowerCase();
  const retryAfterMs = retryAfterMsOf(err);

  const kind: ProviderErrorKind =
    status === 429 || lower.includes("rate limit")
      ? "RATE_LIMIT"
      : status === 401 || status === 403 || lower.includes("api key") || lower.includes("unauthor")
        ? "AUTH"
        : lower.includes("refus")
          ? "REFUSAL"
          : status === 400 || status === 404 || status === 422
            ? "INVALID_REQUEST"
            : status !== undefined && status >= 500
              ? "SERVER"
              : lower.includes("timeout") ||
                  lower.includes("timed out") ||
                  lower.includes("aborted") ||
                  (err as { name?: string })?.name === "AbortError"
                ? "TIMEOUT"
                : lower.includes("unterminated json") || lower.includes("max_tokens")
                  ? "TRUNCATED"
                  : // A model answering in prose is the case the repair prompt exists for.
                    lower.includes("schema validation failed") || lower.includes("no json found")
                    ? "SCHEMA"
                    : "UNKNOWN";

  return new ProviderError(message, { kind, provider, status, retryAfterMs, cause: err });
}

/** Fails a promise that never settles, so one hung connection cannot hold a job forever. */
export async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)),
          ms,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Per-capability timeouts. Video generation is legitimately slow; a caption is not. */
export const PROVIDER_TIMEOUTS_MS = {
  llm: Number(process.env.LLM_TIMEOUT_MS ?? 90_000),
  image: Number(process.env.IMAGE_TIMEOUT_MS ?? 120_000),
  video: Number(process.env.VIDEO_TIMEOUT_MS ?? 600_000),
  speech: Number(process.env.SPEECH_TIMEOUT_MS ?? 120_000),
  translation: Number(process.env.TRANSLATION_TIMEOUT_MS ?? 60_000),
};
