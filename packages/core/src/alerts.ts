import { prisma } from "@growthos/db";
import { getProviderHealth } from "./provider-health";
import { getSpendSnapshot } from "./spend-guard";

/**
 * Operational alert conditions (production activation §33).
 *
 * Not an incident platform — a small set of questions an operator would otherwise have to
 * remember to ask every morning, answered from data GrowthOS already stores.
 */

export const ALERT_SEVERITIES = ["INFO", "WARNING", "CRITICAL"] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

export interface Alert {
  key: string;
  severity: AlertSeverity;
  title: string;
  /** What an operator should actually do about it. */
  action: string;
  detail: string;
  value?: number;
}

const WINDOW_MIN = 60;

/** Evaluates every condition against the last hour of activity. */
export async function evaluateAlerts(now = new Date()): Promise<Alert[]> {
  const since = new Date(now.getTime() - WINDOW_MIN * 60 * 1000);
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const alerts: Alert[] = [];

  const [queued, running, failedJobs, recentJobs, failedGen, totalGen, failedPub, spend] =
    await Promise.all([
      prisma.job.count({ where: { status: "QUEUED", createdAt: { lt: since } } }),
      prisma.job.count({ where: { status: "PROCESSING", startedAt: { lt: since } } }),
      prisma.job.count({ where: { status: "FAILED", createdAt: { gte: since } } }),
      prisma.job.count({ where: { createdAt: { gte: since } } }),
      prisma.generation.count({ where: { status: "FAILED", createdAt: { gte: since } } }),
      prisma.generation.count({ where: { createdAt: { gte: since } } }),
      prisma.publication.count({ where: { status: "FAILED", updatedAt: { gte: dayAgo } } }),
      getSpendSnapshot(null, null, now),
    ]);

  if (queued > 0)
    alerts.push({
      key: "worker_not_processing",
      severity: "CRITICAL",
      title: `${queued} job(s) queued for over an hour`,
      action: "Check the worker process and its Redis connection.",
      detail: "Nothing is draining the queue, so renders and publishing have stopped.",
      value: queued,
    });

  if (running > 0)
    alerts.push({
      key: "jobs_stuck_running",
      severity: "WARNING",
      title: `${running} job(s) running for over an hour`,
      action: "Inspect the job rows; a provider call may be hung without a timeout.",
      detail: "Long-running jobs hold worker concurrency and may never finish.",
      value: running,
    });

  const jobFailureRate = recentJobs > 0 ? failedJobs / recentJobs : 0;
  if (recentJobs >= 5 && jobFailureRate > 0.25)
    alerts.push({
      key: "job_failure_rate",
      severity: "CRITICAL",
      title: `${Math.round(jobFailureRate * 100)}% of jobs failed in the last hour`,
      action: "Read the error on the most recent failed Job rows.",
      detail: `${failedJobs} of ${recentJobs} jobs failed.`,
      value: jobFailureRate,
    });

  const genFailureRate = totalGen > 0 ? failedGen / totalGen : 0;
  if (totalGen >= 5 && genFailureRate > 0.2)
    alerts.push({
      key: "generation_error_rate",
      severity: "WARNING",
      title: `${Math.round(genFailureRate * 100)}% of AI generations failed in the last hour`,
      action: "Check provider health; the recorded error names the failure kind.",
      detail: `${failedGen} of ${totalGen} generations failed.`,
      value: genFailureRate,
    });

  if (failedPub > 0)
    alerts.push({
      key: "publication_failures",
      severity: "WARNING",
      title: `${failedPub} publication(s) failed in the last 24 hours`,
      action: "Retry from the calendar, or fall back to export-first for those posts.",
      detail: "A failed publication means content the customer approved never went out.",
      value: failedPub,
    });

  const providers = getProviderHealth();
  for (const p of providers.filter((x) => x.state === "ERROR" || x.state === "DEGRADED")) {
    alerts.push({
      key: `provider_${p.key}`,
      severity: p.state === "ERROR" ? "CRITICAL" : "WARNING",
      title: `${p.label} is ${p.state.toLowerCase()}`,
      action: p.requires.length ? `Configure: ${p.requires.join(", ")}` : "Check the provider.",
      detail: p.detail,
    });
  }

  for (const [scope, spent, limit] of [
    ["today", spend.dailyUsd, spend.limits.maxDailyUsd] as const,
  ]) {
    if (limit > 0 && spent / limit >= 0.8)
      alerts.push({
        key: "provider_cost_threshold",
        severity: spent >= limit ? "CRITICAL" : "WARNING",
        title: `Provider spend ${scope} is at ${Math.round((spent / limit) * 100)}% of its cap`,
        action: "Raise the cap deliberately or find what is generating.",
        detail: `$${spent.toFixed(2)} of $${limit.toFixed(2)}.`,
        value: spent,
      });
  }

  // A credit ledger that does not sum to its balances means billing is wrong somewhere.
  const ledger = await prisma.creditLedgerEntry.groupBy({
    by: ["organizationId"],
    _sum: { delta: true },
  });
  const negative = ledger.filter((l) => (l._sum.delta ?? 0) < 0);
  if (negative.length > 0)
    alerts.push({
      key: "credit_ledger_negative",
      severity: "CRITICAL",
      title: `${negative.length} organization(s) have a negative credit balance`,
      action: "Inspect the ledger; a consume ran without a matching grant.",
      detail: "Credits should never go below zero — this indicates a billing defect.",
      value: negative.length,
    });

  return alerts;
}
