import { prisma } from "@growthos/db";
import { isClaimSafe, round, type DataSourceClass } from "@growthos/shared";
import { authorizeBrand } from "./tenancy";
import { computeContentCogs, type ContentCogs } from "./content-cost";

/**
 * What one piece of content actually did (pilot UX §22–§24).
 *
 * The dashboard could say a Reel was the top performer and then take the owner to a script editor.
 * The question she was asking — "did this earn anything?" — had no screen at all. This is that
 * screen's data, and it keeps the same separation the rest of the product keeps: reach is only
 * counted when a platform measured it, while clicks, enquiries, bookings and money are ours and
 * are real for every post.
 */
export interface ContentResults {
  contentItemId: string;
  title: string;
  format: string;
  status: string;
  publishedAt: Date | null;

  /** True when at least one publication's metrics came from a real platform. */
  reachMeasured: boolean;
  /** How many publications went out through a demo connection or by hand. */
  unmeasuredPublications: number;
  measuredPublications: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;

  /** Counted by our own redirect, before the customer reaches the platform. Always real. */
  linkClicks: number;
  whatsappClicks: number;

  leads: number;
  conversions: number;
  conversionsUnpaid: number;
  revenueInr: number;
  /** Whether any of the revenue was verified by a payment provider rather than typed in. */
  revenueSourceClasses: DataSourceClass[];

  cogs: ContentCogs;
  /** (revenue − cost) ÷ cost. Null when nothing has been spent, because dividing by zero is not
   *  an infinite return, it is an unanswerable question. */
  roi: number | null;
  netInr: number;
  costPerLeadInr: number | null;
}

export async function getContentResults(
  userId: string,
  brandId: string,
  contentItemId: string,
): Promise<ContentResults> {
  await authorizeBrand(userId, brandId, "analytics:read");
  const item = await prisma.contentItem.findFirstOrThrow({
    where: { id: contentItemId, brandId },
    select: { id: true, title: true, format: true, status: true, publishedAt: true },
  });

  const [publications, trackingLinks, leads, conversions, revenue, cogs] = await Promise.all([
    prisma.publication.findMany({
      where: { contentItemId },
      select: {
        id: true,
        providerKind: true,
        publishMode: true,
        status: true,
        metrics: { orderBy: { capturedAt: "desc" }, take: 1 },
      },
    }),
    prisma.trackingLink.findMany({
      where: { contentItemId },
      select: { kind: true, clicks: true },
    }),
    prisma.lead.count({
      where: {
        brandId,
        OR: [{ lastTouchContentId: contentItemId }, { firstTouchContentId: contentItemId }],
      },
    }),
    prisma.conversion.findMany({
      where: { brandId, contentItemId },
      select: { id: true, revenueEvents: { select: { id: true } } },
    }),
    prisma.revenueEvent.findMany({
      where: { brandId, contentItemId },
      select: { amount: true, sourceClass: true },
    }),
    computeContentCogs(contentItemId),
  ]);

  // Reach is only reach when somebody measured it (§18).
  const measured = publications.filter(
    (p) => p.metrics[0] && isClaimSafe(p.metrics[0].sourceClass),
  );
  const sum = (k: "views" | "likes" | "comments" | "shares" | "saves") =>
    measured.reduce((a, p) => a + (p.metrics[0]?.[k] ?? 0), 0);

  const linkClicks = trackingLinks
    .filter((l) => l.kind !== "WHATSAPP")
    .reduce((a, l) => a + l.clicks, 0);
  const whatsappClicks = trackingLinks
    .filter((l) => l.kind === "WHATSAPP")
    .reduce((a, l) => a + l.clicks, 0);

  const revenueInr = round(
    revenue.reduce((a, r) => a + Number(r.amount), 0),
    2,
  );
  const costInr = cogs.totalCogsInr;
  const netInr = round(revenueInr - costInr, 2);

  return {
    contentItemId: item.id,
    title: item.title,
    format: item.format,
    status: item.status,
    publishedAt: item.publishedAt,

    reachMeasured: measured.length > 0,
    measuredPublications: measured.length,
    unmeasuredPublications:
      publications.filter((p) => p.status === "PUBLISHED").length - measured.length,
    views: sum("views"),
    likes: sum("likes"),
    comments: sum("comments"),
    shares: sum("shares"),
    saves: sum("saves"),

    linkClicks,
    whatsappClicks,

    leads,
    conversions: conversions.length,
    conversionsUnpaid: conversions.filter((c) => c.revenueEvents.length === 0).length,
    revenueInr,
    revenueSourceClasses: [...new Set(revenue.map((r) => r.sourceClass))],

    cogs,
    roi: costInr > 0 ? round((revenueInr - costInr) / costInr, 4) : null,
    netInr,
    costPerLeadInr: leads > 0 ? round(costInr / leads, 2) : null,
  };
}
