"use client";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(
  path: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(path, {
    ...rest,
    headers: {
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...(rest.headers ?? {}),
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    data?: T;
    error?: { code: string; message: string; details?: unknown };
  };
  if (!res.ok || body.ok === false)
    throw new ApiError(
      body.error?.message ?? `Request failed (${res.status})`,
      body.error?.code ?? "ERROR",
      res.status,
      body.error?.details,
    );
  return body.data as T;
}

export interface JobView {
  id: string;
  status: "QUEUED" | "PROCESSING" | "SUCCESS" | "FAILED" | "RETRYING" | "CANCELLED";
  result?: unknown;
  error?: string | null;
}

/**
 * How long the browser is willing to wait for a job before it stops watching.
 *
 * This must sit ABOVE the longest budget the server gives a provider, or the owner is told her
 * video failed while it is still being made. `VIDEO_TIMEOUT_MS` defaults to 600s in
 * packages/ai/src/errors.ts, and a render can retry, so twelve minutes is the ceiling here.
 */
const JOB_WAIT_MS = 720_000;

/**
 * Polls a job until it settles.
 *
 * Giving up is not the same as failing. When the ceiling is reached the job is still running on
 * the server, and saying "timed out" taught the owner to start again — paying twice for the same
 * reel. STILL_RUNNING says what is actually true.
 */
export async function waitForJob(
  jobId: string,
  opts: { intervalMs?: number; timeoutMs?: number } = {},
): Promise<JobView> {
  const started = Date.now();
  const base = opts.intervalMs ?? 1200;
  for (let poll = 0; ; poll++) {
    const job = await api<JobView>(`/api/jobs/${jobId}`);
    if (job.status === "SUCCESS" || job.status === "FAILED" || job.status === "CANCELLED")
      return job;
    if (Date.now() - started > (opts.timeoutMs ?? JOB_WAIT_MS))
      throw new ApiError(
        "This is taking longer than usual. It is still being made — reload this page in a few minutes to see it. Do not start it again; you would be charged twice.",
        "STILL_RUNNING",
        504,
      );
    // Back off so a long render does not make hundreds of requests: 1.2s up to 5s.
    await new Promise((r) => setTimeout(r, Math.min(base * (1 + poll * 0.1), 5000)));
  }
}
