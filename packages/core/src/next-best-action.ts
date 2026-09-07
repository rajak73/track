import { prisma } from "@growthos/db";
import { verticalRegistry } from "@growthos/shared";
import { authorizeBrand } from "./tenancy";
import { getBusinessProfile, profileReadiness } from "./business-profile";

/**
 * What the business owner should do next (production activation §10).
 *
 * The dashboard used to open with five efficiency ratios — approval rate, approved-to-published —
 * which answer a growth team's questions, not an owner's. She opens the app between clients and
 * needs one sentence: what needs me right now.
 *
 * Deliberately deterministic. Ordering the owner's day is a product decision with a right answer
 * (money already earned beats an idea she has not seen yet); asking a language model to rank it
 * would make it unpredictable and unexplainable for no benefit.
 */
export interface NextAction {
  key: string;
  /** Imperative and specific: "Approve 3 content ideas", not "Content pending". */
  title: string;
  /** Why it matters, in the owner's terms. */
  detail: string;
  href: string;
  cta: string;
  /** Lower sorts first. */
  priority: number;
  count?: number;
}

export interface AttentionSummary {
  /** The single action that should dominate the screen. */
  primary: NextAction | null;
  /** Everything else worth surfacing, already ordered. */
  others: NextAction[];
}

export async function getNextBestActions(
  userId: string,
  brandId: string,
): Promise<AttentionSummary> {
  const ctx = await authorizeBrand(userId, brandId, "analytics:read");
  const vertical = verticalRegistry.get(ctx.brand.vertical);
  const base = `/app/b/${brandId}`;
  // "booking" for a salon, "order" for a restaurant — never a generic "conversion".
  const conversionWord = verticalRegistry
    .conversionLabel(vertical.key, vertical.conversionTypes[0]!)
    .toLowerCase();

  const [profile, ideas, needsApproval, readyToPost, unpaid, newLeads] = await Promise.all([
    getBusinessProfile(brandId).catch(() => null),
    prisma.contentOpportunity.count({ where: { brandId, status: "PROPOSED" } }),
    prisma.contentItem.count({ where: { brandId, status: "NEEDS_APPROVAL" } }),
    prisma.contentItem.count({ where: { brandId, status: "APPROVED" } }),
    // Bookings taken but not yet paid — money already earned, still uncollected.
    prisma.conversion.count({ where: { brandId, revenueEvents: { none: {} } } }),
    prisma.lead.count({ where: { brandId, status: "NEW" } }),
  ]);

  const actions: NextAction[] = [];

  // 1. Money already earned but not collected beats everything else.
  if (unpaid > 0)
    actions.push({
      key: "collect-payment",
      title: `${unpaid} ${plural(conversionWord, unpaid)} waiting for payment`,
      detail: "Record the money once you have collected it, so your revenue stays accurate.",
      href: `${base}/leads`,
      cta: "Record payments",
      priority: 10,
      count: unpaid,
    });

  // 2. A real person is waiting for a reply.
  if (newLeads > 0)
    actions.push({
      key: "new-leads",
      title: `${newLeads} new ${plural("customer enquiry", newLeads)}`,
      detail: "Someone contacted you through your content. Reply and mark what happened.",
      href: `${base}/leads`,
      cta: "See enquiries",
      priority: 20,
      count: newLeads,
    });

  // 3. Work that is finished and only needs posting.
  if (readyToPost > 0)
    actions.push({
      key: "publish",
      title: `${readyToPost} ${plural("reel", readyToPost)} ready to post`,
      detail: "Download it, copy the caption and tracking link, then post it on Instagram.",
      href: `${base}/studio?status=APPROVED`,
      cta: "Post now",
      priority: 30,
      count: readyToPost,
    });

  // 4. Work waiting on her decision.
  if (needsApproval > 0)
    actions.push({
      key: "approve-content",
      title: `${needsApproval} ${plural("reel", needsApproval)} waiting for you to review`,
      detail: "Check the reel we made, then approve it for posting.",
      href: `${base}/studio?status=NEEDS_APPROVAL`,
      cta: "Review",
      priority: 40,
      count: needsApproval,
    });

  // 5. Ideas she has not looked at.
  if (ideas > 0)
    actions.push({
      key: "review-ideas",
      title: `${ideas} content ${plural("idea", ideas)} to look at`,
      detail: "Say yes or no. We only make the ones you approve.",
      href: `${base}/opportunities`,
      cta: "See ideas",
      priority: 50,
      count: ideas,
    });

  // 6. Without this, nothing else can work properly.
  const missing = profile ? profileReadiness(profile).missing : [];
  if (missing.length)
    actions.push({
      key: "complete-profile",
      title: "Finish setting up your business",
      detail: `We still need: ${missing.join(", ")}. Without it we cannot tell which customers your content brought in.`,
      href: `${base}/setup`,
      cta: "Finish setup",
      priority: 5,
      count: missing.length,
    });

  actions.sort((a, b) => a.priority - b.priority);
  return { primary: actions[0] ?? null, others: actions.slice(1) };
}

function plural(word: string, n: number): string {
  return n === 1 ? word : `${word}s`;
}
