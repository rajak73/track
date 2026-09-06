export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededPick<T>(seed: string, arr: readonly T[], offset = 0): T {
  if (arr.length === 0) throw new Error("seededPick on empty array");
  return arr[(hashString(seed) + offset) % arr.length] as T;
}

export function seededFloat(seed: string, min = 0, max = 1): number {
  const h = hashString(seed) / 0xffffffff;
  return min + h * (max - min);
}

/** Extract the first JSON object/array from a text blob (handles code fences). */
export function extractJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.search(/[[{]/);
    if (start === -1) throw new Error("No JSON found in model output");
    const closer = trimmed[start] === "{" ? "}" : "]";
    const end = trimmed.lastIndexOf(closer);
    if (end === -1) throw new Error("Unterminated JSON in model output");
    return JSON.parse(trimmed.slice(start, end + 1));
  }
}

/**
 * Retries only what can succeed on a second attempt.
 *
 * `isRetryable` decides; by default everything is retried, which is right for callers that
 * have already classified their errors. The LLM path passes the provider classifier so an
 * expired key or a content refusal fails immediately instead of three times.
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: {
    attempts?: number;
    baseDelayMs?: number;
    isRetryable?: (err: unknown) => boolean;
    /** Provider-supplied wait, e.g. a Retry-After header on a 429. */
    retryDelayMs?: (err: unknown, attempt: number) => number | undefined;
    onRetry?: (err: unknown, attempt: number, delayMs: number) => void;
  } = {},
): Promise<{ value: T; retries: number }> {
  const attempts = opts.attempts ?? 3;
  const base = opts.baseDelayMs ?? 250;
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return { value: await fn(i), retries: i };
    } catch (err) {
      lastErr = err;
      if (opts.isRetryable && !opts.isRetryable(err)) throw err;
      if (i < attempts - 1) {
        const delay = opts.retryDelayMs?.(err, i) ?? base * 2 ** i;
        opts.onRetry?.(err, i, delay);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastErr;
}

export function truncate(s: string, max = 240): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
