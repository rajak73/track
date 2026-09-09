import Link from "next/link";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Eye,
  IndianRupee,
  Sparkles,
  UsersRound,
  Zap,
} from "lucide-react";
import { prisma } from "@growthos/db";
import {
  getBrandDashboard,
  authorizeBrand,
  getNextBestActions,
  getCreatorHome,
  getCreatorProfile,
} from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/status-badge";
import { TimelineChart } from "@/components/app/charts";
import { formatInr, formatNumber, percent, labelize, formatDateTime } from "@/lib/format";
import { Progress } from "@/components/ui/misc";
import { CreatorHome } from "@/components/app/creator-home";

export const metadata = { title: "Dashboard" };

export default async function BrandDashboard({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "analytics:read");

  // The one branch. Creator Mode is a different home screen, not the business dashboard with
  // rupee tiles hidden — a creator has no revenue, no leads and no bookings, so rendering the
  // business dashboard and blanking three quarters of it would show an emptier, more confusing
  // version of a page that was never about them.
  if (ctx.brand.mode === "CREATOR") {
    const [home, creator, proposedIdeas] = await Promise.all([
      getCreatorHome(user.id, brandId),
      getCreatorProfile(brandId),
      prisma.contentOpportunity.count({ where: { brandId, status: "PROPOSED" } }),
    ]);
    // A creator is not an industry in a city, so the business eyebrow would read as nonsense.
    // Their niche and handle are what identifies the account to them.
    const eyebrow = [
      creator?.subNiche || creator?.nicheLabel,
      creator?.handle ? `@${creator.handle}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <div>
        <PageHeader
          eyebrow={eyebrow || "Creator"}
          title={ctx.brand.name}
          description="What needs you today, and how your audience is growing."
          actions={
            <Button asChild>
              <Link href={`/app/b/${brandId}/opportunities`}>
                <Sparkles />{" "}
                {proposedIdeas > 0 ? `${proposedIdeas} ideas waiting` : "Get today's ideas"}
              </Link>
            </Button>
          }
        />
        <CreatorHome data={home} base={`/app/b/${brandId}`} />
      </div>
    );
  }

  const [dash, proposed, upcoming, needsApproval] = await Promise.all([
    getBrandDashboard(user.id, brandId),
    prisma.contentOpportunity.count({ where: { brandId, status: "PROPOSED" } }),
    prisma.contentItem.findMany({
      where: { brandId, status: { in: ["SCHEDULED", "PUBLISHING"] } },
      orderBy: { scheduledAt: "asc" },
      take: 4,
      include: { publications: { select: { platform: true, status: true } } },
    }),
    prisma.contentItem.count({ where: { brandId, status: "NEEDS_APPROVAL" } }),
  ]);
  const attention = await getNextBestActions(user.id, brandId);
  const c = dash.counts;
  const n = dash.northStar;
  const base = `/app/b/${brandId}`;
  const completeness = ctx.brand.brain?.completeness ?? 0;
  return (
    <div>
      <PageHeader
        eyebrow={`${labelize(ctx.brand.industry)} · ${ctx.brand.city ?? "India"}`}
        title={ctx.brand.name}
        description="What needs you today, and what your content earned over the last 30 days."
        actions={
          <Button asChild>
            <Link href={`${base}/opportunities`}>
              <Sparkles /> {proposed > 0 ? `${proposed} ideas waiting` : "Get today's ideas"}
            </Link>
          </Button>
        }
      />

      {/* §10. One thing that needs her, stated as an instruction — before any metric. */}
      {attention.primary ? (
        <Card className="border-primary/40 bg-primary/5 mb-6" data-testid="next-best-action">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
            <div className="flex-1">
              <div className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                Needs you now
              </div>
              <div className="mt-1 text-lg font-semibold">{attention.primary.title}</div>
              <div className="text-muted-foreground mt-1 text-sm">{attention.primary.detail}</div>
            </div>
            <Button asChild size="lg" className="shrink-0">
              <Link href={attention.primary.href} data-testid="next-best-action-cta">
                {attention.primary.cta} <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="mb-6" data-testid="all-caught-up">
          <CardContent className="p-5">
            <div className="text-lg font-semibold">You&apos;re up to date</div>
            <div className="text-muted-foreground mt-1 text-sm">
              Nothing needs you right now. New content ideas arrive as trends appear.
            </div>
          </CardContent>
        </Card>
      )}

      {attention.others.length ? (
        <div className="mb-6 flex flex-wrap gap-2" data-testid="other-actions">
          {attention.others.map((a) => (
            <Button key={a.key} asChild size="sm" variant="outline">
              <Link href={a.href}>{a.title}</Link>
            </Button>
          ))}
        </div>
      ) : null}

      {completeness < 60 ? (
        <Card className="mb-6 border-amber-300/60 bg-amber-50/60 dark:bg-amber-900/10">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <Brain className="size-5 shrink-0 text-amber-600" />
            <div className="flex-1">
              <div className="text-sm font-medium">
                Your Brand Brain is {completeness}% complete
              </div>
              <div className="text-muted-foreground text-xs">
                Better brand context → more relevant trends, hooks and CTAs.
              </div>
              <Progress value={completeness} className="mt-2 max-w-xs" />
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href={`${base}/brain`}>
                Teach the brain <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* §11. Business outcomes lead: money, then customers, then reach. The efficiency ratios
          this row used to open with answer a growth team's questions, not an owner's. */}
      <div className="grid gap-3 *:min-w-0 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Revenue from content"
          value={formatInr(c.attributedRevenue, { compact: true })}
          hint={`of ${formatInr(c.revenue, { compact: true })} recorded · last-touch`}
          icon={<IndianRupee />}
          tone="success"
        />
        <StatCard
          label="Customers won"
          value={formatNumber(c.conversions)}
          hint={`${c.qualifiedLeads} qualified of ${c.leads} enquiries`}
          icon={<CheckCircle2 />}
          tone="primary"
        />
        <StatCard
          label="Enquiries"
          value={formatNumber(c.leads)}
          hint={`${c.whatsappClicks} WhatsApp clicks · ${c.linkClicks} link clicks`}
          icon={<UsersRound />}
        />
        {/* Views are only ever the measured ones (§18); say so when some posts were not. */}
        <StatCard
          label="Reels published"
          value={formatNumber(c.published)}
          hint={
            c.simulatedPublications > 0
              ? `${formatNumber(c.views)} measured views · ${c.simulatedPublications} not measured`
              : `${formatNumber(c.views)} views`
          }
          icon={<Zap />}
        />
      </div>

      {/* Efficiency ratios still matter, but they are a second read, not the headline. */}
      <div className="mt-3 grid gap-3 *:min-w-0 sm:grid-cols-3">
        <StatCard
          label="Revenue per reel"
          value={formatInr(n.revenuePerPublished, { compact: true })}
          hint="attributed under last-touch"
        />
        {/*
          A return, not a percentage. This read "17190%" on the demo workspace — arithmetically
          true (₹47.5K earned against ₹275 of credits) and completely unbelievable to look at, which
          costs more trust than the number is worth. A multiple is the same fact in a form an owner
          can hold, and it is capped in presentation rather than in value: past 100x the point is
          "it cost almost nothing", not the digits.
        */}
        <StatCard
          label="Return on what it cost"
          value={
            n.contentRoi == null
              ? "—"
              : n.contentRoi >= 100
                ? "100×+"
                : `${(n.contentRoi + 1).toFixed(1)}×`
          }
          hint={`${formatInr(c.generationCostInr, { compact: true })} spent making it`}
        />
        <StatCard
          label="Ideas approved"
          value={percent(n.approvalRate)}
          hint={`${c.approved} of ${c.decided} decided`}
        />
      </div>

      <div className="mt-6 grid gap-6 *:min-w-0 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Views, leads and revenue</CardTitle>
            <CardDescription>
              {formatNumber(c.views)} views · {formatNumber(c.engagement)} engagements ·{" "}
              {c.whatsappClicks} WhatsApp clicks
              {c.simulatedPublications > 0 ? (
                <>
                  {" "}
                  <span className="text-amber-700 dark:text-amber-300">
                    Views cover the {c.observedPublications} posts a platform measured;{" "}
                    {c.simulatedPublications} went out through a demo connection or by hand. Leads
                    and revenue cover all of them.
                  </span>
                </>
              ) : null}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TimelineChart
              data={dash.timeline}
              series={[
                { key: "views", label: "Views", color: "var(--chart-1)" },
                { key: "leads", label: "Leads", color: "var(--chart-2)" },
                { key: "revenue", label: "Revenue ₹", color: "var(--chart-3)" },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>What we noticed</CardTitle>
            <CardDescription>What we noticed in your own results, and why</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {dash.insights.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Publish a few posts and insights will appear here.
              </p>
            ) : null}
            {dash.insights.map((i) => (
              <div key={i.id} className="rounded-lg border p-3">
                <div className="text-sm font-medium">{i.title}</div>
                <p className="text-muted-foreground mt-0.5 text-xs">{i.explanation}</p>
                <div className="text-muted-foreground mt-1 text-[10px] uppercase tracking-wide">
                  {i.kind} · {i.sampleSize} posts · {Math.round(i.confidence * 100)}% confidence
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 *:min-w-0 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Posts that brought the most customers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {dash.top.content.length === 0 ? (
              <p className="text-muted-foreground text-sm">No published content in range.</p>
            ) : null}
            {/* §23. Naming a top performer and then opening a script editor answered a question
                she had not asked. This goes to what the post earned. */}
            {dash.top.content.map((t) => (
              <Link
                key={t.id}
                href={`${base}/studio/${t.id}/results`}
                className="hover:bg-accent flex items-center justify-between gap-3 rounded-lg border p-2.5 text-sm"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{t.title}</div>
                  <div className="text-muted-foreground text-xs">
                    {labelize(t.format)} · {t.language} · {t.platform}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs">
                  <div className="font-semibold">{t.leads} leads</div>
                  <div className="text-muted-foreground">
                    <Eye className="mr-0.5 inline size-3" />
                    {formatNumber(t.views)}
                  </div>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Upcoming</CardTitle>
            <CardDescription>
              {needsApproval > 0
                ? `${needsApproval} ${needsApproval === 1 ? "reel is" : "reels are"} waiting for your approval`
                : "Scheduled publications"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {upcoming.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Nothing scheduled yet. Approve an idea to get started.
              </p>
            ) : null}
            {upcoming.map((u) => (
              <Link
                key={u.id}
                href={`${base}/studio/${u.id}`}
                className="hover:bg-accent flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{u.title}</div>
                  <div className="text-muted-foreground text-xs">
                    {formatDateTime(u.scheduledAt, ctx.brand.timezone)} ·{" "}
                    {u.publications.map((p) => p.platform).join(", ")}
                  </div>
                </div>
                <StatusBadge status={u.status} />
              </Link>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>What works best for you</CardTitle>
            <CardDescription>Average leads per post</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <div className="text-muted-foreground mb-1 text-xs font-semibold uppercase">
                Formats
              </div>
              {dash.top.formats.length === 0 ? (
                <p className="text-muted-foreground text-xs">No data yet</p>
              ) : (
                dash.top.formats.map((f) => (
                  <div key={f.key} className="flex justify-between py-0.5">
                    <span>{labelize(f.key)}</span>
                    <span className="tabular-nums">
                      {f.avg} <span className="text-muted-foreground">({f.n})</span>
                    </span>
                  </div>
                ))
              )}
            </div>
            <div>
              <div className="text-muted-foreground mb-1 text-xs font-semibold uppercase">
                Languages
              </div>
              {dash.top.languages.map((f) => (
                <div key={f.key} className="flex justify-between py-0.5">
                  <span>{labelize(f.key)}</span>
                  <span className="tabular-nums">
                    {f.avg} <span className="text-muted-foreground">({f.n})</span>
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
