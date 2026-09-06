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

/** Polls a job until it settles. */
export async function waitForJob(
  jobId: string,
  opts: { intervalMs?: number; timeoutMs?: number } = {},
): Promise<JobView> {
  const started = Date.now();
  for (;;) {
    const job = await api<JobView>(`/api/jobs/${jobId}`);
    if (job.status === "SUCCESS" || job.status === "FAILED" || job.status === "CANCELLED")
      return job;
    if (Date.now() - started > (opts.timeoutMs ?? 180_000))
      throw new ApiError("Job timed out", "TIMEOUT", 504);
    await new Promise((r) => setTimeout(r, opts.intervalMs ?? 1200));
  }
}
