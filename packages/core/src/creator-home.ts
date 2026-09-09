import { prisma } from "@growthos/db";
import { authorizeBrand } from "./tenancy";
import type { AttentionSummary, NextAction } from "./next-best-action";
import { getCreatorProfile, getCreatorReadiness } from "./creator-profile";
import { getCreatorPerformance, type CreatorPerformanceSummary } from "./creator-performance";

/**
 * What a creator should do next (§11).
 *
 * Same shape and the same deliberate determinism as the business version — ordering someone's
 * day is a product decision with a right answer, and a language model would only make it
 * unpredictable. What differs is the ranking, because the creator's failure mode is different:
 * a business owner's worst outcome is money left uncollected, a creator's is silence. Not having
 * posted outranks everything except finishing setup.
 */

export interface CreatorHome {
  attention: AttentionSummary;
  performance: CreatorPerformanceSummary;
  readinessPercent: number;
  learning: { label: string; description: string };
  quietDays: number;
}

export async function getCreatorHome(userId: string, brandId: string): Promise<CreatorHome> {
  await authorizeBrand(userId, brandId, "analytics:read");
  const base = `/app/b/${brandId}`;

  const [profile, readiness, performance, ideas, needsApproval, readyToPost, awaitingResults] =
    await Promise.all([
      getCreatorProfile(brandId),
      getCreatorReadiness(brandId),
      getCreatorPerformance(brandId),
      prisma.contentOpportunity.count({ where: { brandId, status: "PROPOSED" } }),
      prisma.contentItem.count({ where: { brandId, status: "NEEDS_APPROVAL" } }),
      prisma.contentItem.count({ where: { brandId, status: "APPROVED" } }),
      // Published, but nobody has told us how it did. This is the rung the whole learning loop
      // is stuck on until a creator fills it in, so it is worth a nudge of its own.
      prisma.publication.count({
        where: { contentItem: { brandId }, status: "PUBLISHED", metrics: { none: {} } },
      }),
    ]);

  const quietDays = profile?.quietDays ?? 4;
  const daysSince = performance.consistency.daysSinceLastPost;
  const actions: NextAction[] = [];

  if (!readiness.ready) {
    actions.push({
      key: "finish-setup",
      title: "Finish setting up your profile",
      detail: readiness.items
        .filter((i) => i.required && !i.ok)
        .map((i) => i.label)
        .join(", "),
      href: `${base}/creator`,
      cta: "Finish setup",
      priority: 0,
    });
  }

  if (daysSince !== null && daysSince >= quietDays) {
    actions.push({
      key: "gone-quiet",
      title: `You have not posted in ${daysSince} days`,
      detail: `You said you wanted to post ${profile?.postsPerWeek ?? 2}× a week. Reach falls off fastest during gaps.`,
      href: `${base}/opportunities`,
      cta: "Get an idea",
      priority: 1,
    });
  }

  if (readyToPost > 0) {
    actions.push({
      key: "post-approved",
      title:
        readyToPost === 1 ? "Your Reel is ready to post" : `${readyToPost} Reels ready to post`,
      detail: "Download it, post it, then mark it published here so results can be tracked.",
      href: `${base}/studio?status=APPROVED`,
      cta: "Open",
      priority: 2,
      count: readyToPost,
    });
  }

  if (awaitingResults > 0) {
    actions.push({
      key: "add-results",
      title:
        awaitingResults === 1
          ? "Add results from your last post"
          : `Add results from ${awaitingResults} posts`,
      detail:
        "Until you do, ideas are based on your niche rather than on what your audience actually watched.",
      href: `${base}/analytics`,
      cta: "Add numbers",
      priority: 3,
      count: awaitingResults,
    });
  }

  if (needsApproval > 0) {
    actions.push({
      key: "review-drafts",
      title: needsApproval === 1 ? "A draft is waiting for you" : `${needsApproval} drafts waiting`,
      detail: "Check the hook and the script before it is rendered.",
      href: `${base}/studio?status=NEEDS_APPROVAL`,
      cta: "Review",
      priority: 4,
      count: needsApproval,
    });
  }

  if (ideas > 0) {
    actions.push({
      key: "review-ideas",
      title: ideas === 1 ? "1 idea for you" : `${ideas} ideas for you`,
      detail: "Approve the ones that sound like you. Reject the rest — that teaches us too.",
      href: `${base}/opportunities`,
      cta: "Review ideas",
      priority: 5,
      count: ideas,
    });
  }

  if (!actions.length) {
    actions.push({
      key: "all-clear",
      title: "Nothing needs you right now",
      detail: "You are on rhythm and everything published has its numbers in.",
      href: `${base}/opportunities`,
      cta: "Look at ideas anyway",
      priority: 9,
    });
  }

  actions.sort((a, b) => a.priority - b.priority);
  return {
    attention: { primary: actions[0] ?? null, others: actions.slice(1) },
    performance,
    readinessPercent: readiness.percent,
    learning: {
      label: readiness.learningTier.label,
      description: readiness.learningTier.description,
    },
    quietDays,
  };
}
