import type { JobType } from "@growthos/shared";
import { enqueueJob, getQueue, jobDriver } from "./service";
import type { JobPayloads } from "./handlers";

export interface ScheduleDef<T extends JobType = JobType> {
  name: string;
  type: T;
  payload: JobPayloads[T];
  everyMs: number;
}

/** Recurring maintenance. Publishing tick is the heartbeat for scheduled posts. */
export const SCHEDULES: ScheduleDef[] = [
  { name: "publish-due", type: "PUBLISHING", payload: {}, everyMs: 60_000 },
  { name: "analytics-sync", type: "ANALYTICS_SYNC", payload: {}, everyMs: 15 * 60_000 },
  { name: "trend-ingestion", type: "TREND_INGESTION", payload: {}, everyMs: 6 * 60 * 60_000 },
  {
    name: "performance-dataset",
    type: "PERFORMANCE_DATASET_SYNC",
    payload: {},
    everyMs: 60 * 60_000,
  },
  // Reclaims render intermediates only; source and approved media are never touched (§8).
  { name: "media-cleanup", type: "MEDIA_CLEANUP", payload: {}, everyMs: 24 * 60 * 60_000 },
  { name: "billing-renewal", type: "BILLING_RENEWAL", payload: {}, everyMs: 60 * 60_000 },
];

export async function registerRepeatableJobs() {
  if (jobDriver() !== "bullmq") return;
  const q = await getQueue();
  for (const s of SCHEDULES) {
    await q.upsertJobScheduler(
      `schedule:${s.name}`,
      { every: s.everyMs },
      { name: s.type, data: { schedule: s.name, type: s.type, payload: s.payload } },
    );
  }
}

/** Inline scheduler for environments without Redis (dev/demo). */
export function startInlineScheduler(log: (msg: string) => void = console.log) {
  const timers = SCHEDULES.map((s) =>
    setInterval(() => {
      void enqueueJob(s.type, s.payload).catch((err) =>
        log(`schedule ${s.name} failed: ${String(err)}`),
      );
    }, s.everyMs),
  );
  return () => timers.forEach(clearInterval);
}
