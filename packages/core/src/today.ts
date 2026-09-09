import { prisma } from "@growthos/db";
import { authorizeBrand } from "./tenancy";
import { getCreatorPerformance } from "./creator-performance";
import { getCreatorProfile, getCreatorReadiness } from "./creator-profile";
import { profileReadiness, getBusinessProfile } from "./business-profile";

/**
 * Today — the only screen most people will open (simplicity pass §3).
 *
 * The dashboard it replaces answered "how is everything going" with seven metric tiles, four
 * status chips, a chart and an insights panel. That is a question an owner asks once a month, and
 * she was being asked to answer it every time she opened the app between clients.
 *
 * This answers one question: what should I do next. The recommendation is the page; the outcome
 * numbers are one quiet line underneath, because they are reassurance rather than work.
 */

export interface TodayIdea {
  id: string;
  title: string;
  hook: string;
  /** Human format name, already labelled — never the enum. */
  format: string;
  /** One short sentence. Not a ranking dump. */
  reason: string;
  language: string;
  pillar: string | null;
}

export interface TodayBlocker {
  title: string;
  detail: string;
  href: string;
  cta: string;
}

export interface TodaySummaryStat {
  label: string;
  value: string;
}

export interface Today {
  mode: "BUSINESS" | "CREATOR";
  greetingName: string;
  /** The idea to lead with, or null when there is nothing to propose. */
  idea: TodayIdea | null;
  moreIdeas: number;
  /** Something that must be dealt with before the product can do its job. Usually null. */
  blocker: TodayBlocker | null;
  /** Work already in flight: drafts to check, reels ready to post, results to add. */
  waiting: { label: string; href: string; count: number }[];
  /** Four numbers at most. Reassurance, not analysis. */
  summary: TodaySummaryStat[];
  /** Days covered by the summary. */
  summaryDays: number;
}

const FORMAT_LABELS: Record<string, string> = {
  PRODUCT_REEL: "Reel",
  TEMPLATE_REEL: "Reel",
  TALKING_HEAD: "Talking head",
  CAROUSEL: "Carousel",
  STATIC_POST: "Post",
  STORY: "Story",
  GENERATIVE_VIDEO: "Reel",
  SLIDESHOW: "Reel",
};

function formatLabel(format: string): string {
  return FORMAT_LABELS[format] ?? "Reel";
}

/**
 * Titles sometimes arrive prefixed with the format the generator chose — "product reel: ...".
 * That is our word for the thing, repeated next to a badge that already says it.
 */
export function cleanTitle(title: string): string {
  const stripped = title.replace(/^\s*(product|template|generative)?\s*reel\s*:\s*/i, "");
  const t = stripped || title;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * The reason, in one sentence.
 *
 * Ideas carry a stored explanation that in Business Mode is written for whoever tuned the
 * scorer — "trend 57 · brandFit 0.72". Today shows the first clause of the creator-style reason
 * where one exists and a plain fallback otherwise, because a sentence nobody can act on is worse
 * than no sentence.
 */
const MAX_REASON = 64;

/** Engine-speak: numbers, score talk, or our own vocabulary for how the ranking works. */
function isInternal(text: string): boolean {
  return /[0-9]{2,}|score|fit \d|0\.\d|per post|average leads|cohort|benchmark/i.test(text);
}

function shortReason(explanation: string, reason: string): string {
  // Short enough to sit on one line beside two badges. A justification longer than the idea
  // competes with the idea, and one written for whoever tuned the scorer helps nobody at all.
  for (const candidate of [
    (explanation || "").split("·")[0]?.trim() ?? "",
    (reason || "").split(/(?<=\.)\s/)[0]?.trim() ?? "",
  ]) {
    if (candidate.length > 4 && candidate.length <= MAX_REASON && !isInternal(candidate)) {
      return candidate;
    }
  }
  return "Worth posting this week";
}

function compact(n: number): string {
  if (n >= 1_00_00_000) return `${(n / 1_00_00_000).toFixed(1)}Cr`;
  if (n >= 1_00_000) return `${(n / 1_00_000).toFixed(1)}L`;
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(Math.round(n));
}

function rupees(n: number): string {
  return n >= 1000 ? `₹${compact(n)}` : `₹${Math.round(n)}`;
}

export async function getToday(userId: string, brandId: string, days = 30): Promise<Today> {
  const ctx = await authorizeBrand(userId, brandId, "analytics:read");
  // Greet the person. Greeting the workspace produced "Good afternoon, Glow." — the first two
  // words on the screen addressing her by half her salon's name.
  const person = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  const base = `/app/b/${brandId}`;
  const creator = ctx.brand.mode === "CREATOR";
  const since = new Date(Date.now() - days * 864e5);

  const [proposed, proposedCount, needsApproval, readyToPost] = await Promise.all([
    prisma.contentOpportunity.findMany({
      where: { brandId, status: "PROPOSED" },
      orderBy: { createdAt: "desc" },
      take: 1,
    }),
    prisma.contentOpportunity.count({ where: { brandId, status: "PROPOSED" } }),
    prisma.contentItem.count({ where: { brandId, status: "NEEDS_APPROVAL" } }),
    prisma.contentItem.count({ where: { brandId, status: "APPROVED" } }),
  ]);

  const top = proposed[0];
  let pillar: string | null = null;
  if (top?.contentPillarId) {
    pillar =
      (
        await prisma.contentPillar.findUnique({
          where: { id: top.contentPillarId },
          select: { name: true },
        })
      )?.name ?? null;
  }

  const idea: TodayIdea | null = top
    ? {
        id: top.id,
        title: cleanTitle(top.title),
        hook: top.hook,
        format: formatLabel(top.format),
        reason: shortReason(top.explanation, top.reason),
        language: top.language,
        pillar,
      }
    : null;

  const waiting: Today["waiting"] = [];
  if (readyToPost > 0) {
    waiting.push({
      label: readyToPost === 1 ? "1 ready to post" : `${readyToPost} ready to post`,
      href: `${base}/studio?status=APPROVED`,
      count: readyToPost,
    });
  }
  if (needsApproval > 0) {
    waiting.push({
      label: needsApproval === 1 ? "1 draft to check" : `${needsApproval} drafts to check`,
      href: `${base}/studio?status=NEEDS_APPROVAL`,
      count: needsApproval,
    });
  }

  if (creator) {
    const [perf, readiness, profile, awaitingResults] = await Promise.all([
      getCreatorPerformance(brandId),
      getCreatorReadiness(brandId),
      getCreatorProfile(brandId),
      prisma.publication.count({
        where: { contentItem: { brandId }, status: "PUBLISHED", metrics: { none: {} } },
      }),
    ]);
    if (awaitingResults > 0) {
      waiting.push({
        label:
          awaitingResults === 1 ? "1 post needs results" : `${awaitingResults} posts need results`,
        href: `${base}/analytics`,
        count: awaitingResults,
      });
    }
    return {
      mode: "CREATOR",
      greetingName: person?.name || profile?.displayName || ctx.brand.name,
      idea,
      moreIdeas: Math.max(0, proposedCount - 1),
      blocker: readiness.ready
        ? null
        : {
            title: "Finish setting up your profile",
            detail: readiness.items
              .filter((i) => i.required && !i.ok)
              .map((i) => i.label)
              .join(", "),
            href: `${base}/settings`,
            cta: "Finish setup",
          },
      waiting,
      // Three numbers, and only the ones a creator's goals are actually about.
      summary: [
        { label: "posts", value: String(perf.postsPublished) },
        { label: "views", value: compact(perf.views) },
        {
          label: "followers",
          value: `+${compact(perf.followersGained + perf.subscribersGained)}`,
        },
      ],
      summaryDays: days,
    };
  }

  const [published, leads, conversions, revenue, profile] = await Promise.all([
    prisma.contentItem.count({
      where: { brandId, status: "PUBLISHED", publishedAt: { gte: since } },
    }),
    prisma.lead.count({ where: { brandId, createdAt: { gte: since } } }),
    prisma.conversion.count({ where: { brandId, occurredAt: { gte: since } } }),
    prisma.revenueEvent.aggregate({
      where: { brandId, occurredAt: { gte: since }, contentItemId: { not: null } },
      _sum: { amount: true },
    }),
    getBusinessProfile(brandId).catch(() => null),
  ]);
  const readiness = profile ? profileReadiness(profile) : null;

  return {
    mode: "BUSINESS",
    greetingName: person?.name || ctx.brand.name,
    idea,
    moreIdeas: Math.max(0, proposedCount - 1),
    blocker:
      readiness && !readiness.ready
        ? {
            title: "Finish setting up your business",
            detail: readiness.missing.join(", "),
            href: `${base}/settings`,
            cta: "Finish setup",
          }
        : null,
    waiting,
    summary: [
      { label: "posts", value: String(published) },
      { label: "enquiries", value: String(leads) },
      { label: "bookings", value: String(conversions) },
      { label: "earned", value: rupees(Number(revenue._sum.amount ?? 0)) },
    ],
    summaryDays: days,
  };
}
