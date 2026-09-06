import { format as fmt, formatDistanceToNowStrict } from "date-fns";
import { TZDate } from "@date-fns/tz";
export { formatInr, formatNumber, percent } from "@growthos/shared";

export function formatDate(
  d: Date | string | null | undefined,
  pattern = "d MMM yyyy",
  tz = "Asia/Kolkata",
): string {
  if (!d) return "—";
  return fmt(new TZDate(new Date(d), tz), pattern);
}

export function formatDateTime(d: Date | string | null | undefined, tz = "Asia/Kolkata"): string {
  return formatDate(d, "d MMM, h:mm a", tz);
}

export function timeAgo(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return `${formatDistanceToNowStrict(new Date(d))} ago`;
}

export function labelize(s: string | null | undefined): string {
  if (!s) return "—";
  return s
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const STATUS_TONE: Record<string, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  NEEDS_APPROVAL: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  APPROVED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  SCHEDULED: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
  PUBLISHING: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200",
  PUBLISHED: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200",
  FAILED: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
  QUEUED: "bg-muted text-muted-foreground",
  UPLOADING: "bg-sky-100 text-sky-800",
  PROCESSING: "bg-indigo-100 text-indigo-800",
  RETRYING: "bg-amber-100 text-amber-800",
  CANCELLED: "bg-muted text-muted-foreground",
  SUCCESS: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  EMERGING: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  RISING: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
  HOT: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200",
  SATURATED: "bg-muted text-muted-foreground",
  DECLINING: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
  PROPOSED: "bg-sky-100 text-sky-800",
  REJECTED: "bg-red-100 text-red-800",
  SAVED: "bg-amber-100 text-amber-800",
  GENERATING: "bg-indigo-100 text-indigo-800",
  GENERATED: "bg-violet-100 text-violet-800",
  NEW: "bg-sky-100 text-sky-800",
  CONTACTED: "bg-amber-100 text-amber-800",
  QUALIFIED: "bg-indigo-100 text-indigo-800",
  CONVERTED: "bg-emerald-100 text-emerald-800",
  LOST: "bg-muted text-muted-foreground",
  CONNECTED: "bg-emerald-100 text-emerald-800",
  DISCONNECTED: "bg-muted text-muted-foreground",
};
