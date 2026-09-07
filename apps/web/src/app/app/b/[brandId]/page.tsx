import Link from "next/link";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Coins,
  Eye,
  IndianRupee,
  Sparkles,
  UsersRound,
  Zap,
} from "lucide-react";
import { prisma } from "@growthos/db";
import { getBrandDashboard, authorizeBrand } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/status-badge";
import { TimelineChart } from "@/components/app/charts";
import { formatInr, formatNumber, percent, labelize, formatDateTime } from "@/lib/format";
import { Progress } from "@/components/ui/misc";

export const metadata = { title: "Dashboard" };

export default async function BrandDashboard({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "analytics:read");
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
  const c = dash.counts;
  const n = dash.northStar;
  const base = `/app/b/${brandId}`;
  const completeness = ctx.brand.brain?.completeness ?? 0;
  return (
    <div>
      <PageHeader
        eyebrow={`${labelize(ctx.brand.industry)} · ${ctx.brand.city ?? "India"}`}
        title={ctx.brand.name}
        description="Last 30 days. North-star metrics first; vanity metrics second."
        actions={
          <Button asChild>
            <Link href={`${base}/opportunities`}>
              <Sparkles /> {proposed > 0 ? `${proposed} ideas waiting` : "Get today's ideas"}
            </Link>
          </Button>
        }
      />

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

      <div className="grid gap-3 *:min-w-0 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Content approval rate"
          value={percent(n.approvalRate)}
          hint={`${c.approved} approved of ${c.decided} decided`}
          icon={<CheckCircle2 />}
        />
        <StatCard
          label="Approved → published"
          value={percent(n.approvedToPublishedRate)}
          hint={`${c.published} published`}
          icon={<Zap />}
        />
        <StatCard
          label="Leads / published post"
          value={n.leadsPerPublished.toFixed(2)}
          hint={`${c.leads} leads · ${c.qualifiedLeads} qualified`}
          icon={<UsersRound />}
          tone="primary"
        />
        <StatCard
          label="Revenue / published post"
          value={formatInr(n.revenuePerPublished, { compact: true })}
          hint={`${formatInr(c.attributedRevenue, { compact: true })} traced to content of ${formatInr(c.revenue, { compact: true })} recorded`}
          icon={<IndianRupee />}
          tone="success"
        />
        <StatCard
          label="Content ROI"
          value={n.contentRoi == null ? "—" : `${Math.round(n.contentRoi * 100)}%`}
          hint={`${c.creditsUsed} credits ≈ ${formatInr(c.generationCostInr, { compact: true })}`}
          icon={<Coins />}
        />
      </div>

      <div className="mt-6 grid gap-6 *:min-w-0 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Views, leads and revenue</CardTitle>
            <CardDescription>
              {formatNumber(c.views)} views · {formatNumber(c.engagement)} engagements ·{" "}
              {c.whatsappClicks} WhatsApp clicks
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
            <CardTitle>What the data says</CardTitle>
            <CardDescription>Explainable insights from your performance dataset</CardDescription>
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
            <CardTitle>Top content by leads</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {dash.top.content.length === 0 ? (
              <p className="text-muted-foreground text-sm">No published content in range.</p>
            ) : null}
            {dash.top.content.map((t) => (
              <Link
                key={t.id}
                href={`${base}/studio/${t.id}`}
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
                ? `${needsApproval} item(s) need approval in Studio`
                : "Scheduled publications"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {upcoming.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Nothing scheduled. Approve an idea in Blitz to get started.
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
            <CardTitle>Best formats & languages</CardTitle>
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
