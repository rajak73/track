import {
  cleanTitle,
  getBrandDashboard,
  authorizeBrand,
  getCreatorPerformanceForUser,
  listCreatorResultsForUser,
} from "@growthos/core";
import { can } from "@growthos/shared";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { SimulatedDataNotice } from "@/components/app/provenance-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarsChart, TimelineChart } from "@/components/app/charts";
import { formatInr, formatNumber, percent, labelize } from "@/lib/format";
import { AnalyticsFilters } from "./filters";
import { CreatorPerformance } from "./creator-performance";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "next/link";

export const metadata = { title: "Performance" };

export default async function AnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const sp = await searchParams;
  const ctx = await authorizeBrand(user.id, brandId, "analytics:read");

  // Creator Mode measures audience, not money. Rendering the business analytics page and
  // blanking the rupee columns would leave a page whose every remaining number is a ratio the
  // creator has no use for.
  if (ctx.brand.mode === "CREATOR") {
    const [summary, results] = await Promise.all([
      getCreatorPerformanceForUser(user.id, brandId),
      listCreatorResultsForUser(user.id, brandId),
    ]);
    return (
      <div>
        <PageHeader
          title="Results"
          description="How your audience is growing, and which posts did it."
        />
        <CreatorPerformance
          brandId={brandId}
          summary={summary}
          results={results}
          canRecord={can(ctx.role, "performance:record")}
          timezone={ctx.brand.timezone}
        />
      </div>
    );
  }

  const days = Number(sp.days ?? 30);
  const dash = await getBrandDashboard(user.id, brandId, {
    from: new Date(Date.now() - days * 864e5),
    platform: sp.platform === "INSTAGRAM" || sp.platform === "YOUTUBE" ? sp.platform : undefined,
    language: sp.language || undefined,
    format: sp.format || undefined,
  });
  const c = dash.counts;
  const n = dash.northStar;
  const attributed = c.attributedRevenue;
  return (
    <div>
      <PageHeader title="Results" description="What your content brought in." />

      {/* §8. Four numbers, in the order an owner cares about them: money, then the bookings that
          produced it, then the enquiries that produced those. Approval rate and cost-per-lead are
          our numbers for tuning the product, and they are still below — under a summary she has
          to open, rather than above the thing she came to see. */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="results-headline">
        <StatCard
          label="Earned from content"
          value={formatInr(attributed, { compact: true })}
          tone="success"
          hint={`Traced to a post over the last ${days} days`}
        />
        <StatCard label="Bookings" value={formatNumber(c.conversions)} />
        <StatCard label="Enquiries" value={formatNumber(c.leads)} />
        <StatCard label="Posts published" value={formatNumber(c.published)} />
      </div>

      {dash.top.content.length ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>What worked best</CardTitle>
            <CardDescription>Your posts, by what they brought in</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {/* One content item published to two platforms produces two performance records
                carrying the same lead and revenue totals — those are counted per content item,
                not per publication. Listing both showed the owner her best post twice and
                implied twice the result. */}
            {[...new Map(dash.top.content.map((t) => [t.id, t])).values()].slice(0, 5).map((t) => (
              <Link
                key={t.id}
                // A top performer opens what it earned, not the script editor.
                href={`/app/b/${brandId}/studio/${t.id}/results`}
                className="hover:bg-accent flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
              >
                <span className="min-w-0 truncate font-medium">{cleanTitle(t.title)}</span>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {t.leads} enquiries · {formatInr(t.revenue, { compact: true })}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <details className="mt-8" data-testid="results-details">
        <summary className="text-primary cursor-pointer list-none text-sm font-medium hover:underline">
          See details
        </summary>
        <div className="mt-5">
          <AnalyticsFilters brandId={brandId} current={sp} />
          {/* §18. Reach from a mock publisher, or from a post she published by hand, was never
          observed by anyone. Saying so is the difference between a demo and a lie. */}
          {c.simulatedPublications > 0 ? (
            <SimulatedDataNotice className="mb-4" data-testid="simulated-reach-notice">
              <span>
                <strong>
                  {c.simulatedPublications} of your {c.published} posts have no measured reach.
                </strong>{" "}
                They were published through a demo connection or posted by you by hand, so views and
                engagement below cover only the {c.observedPublications} we could actually measure.
                Your clicks, enquiries, bookings and revenue are real for every post.
              </span>
            </SimulatedDataNotice>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Approval rate"
              value={percent(n.approvalRate)}
              hint={`${c.approved}/${c.decided} decided ideas`}
            />
            <StatCard
              label="Approved → published"
              value={percent(n.approvedToPublishedRate)}
              hint={`${c.published} published · ${c.created} created`}
            />
            <StatCard
              label="Leads per post"
              value={n.leadsPerPublished.toFixed(2)}
              hint={`${c.leads} leads · ${percent(n.leadConversionRate)} convert`}
              tone="primary"
            />
            <StatCard
              label="Content ROI"
              value={n.contentRoi == null ? "—" : `${Math.round(n.contentRoi * 100)}%`}
              hint={`${formatInr(c.attributedRevenue, { compact: true })} traced to content vs ${formatInr(c.generationCostInr, { compact: true })} generation cost`}
              tone="success"
            />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Views" value={formatNumber(c.views)} />
            <StatCard label="Watch time" value={`${Math.round(c.watchTimeSec / 3600)}h`} />
            <StatCard label="Engagement" value={formatNumber(c.engagement)} />
            <StatCard label="Profile visits" value={formatNumber(c.profileVisits)} />
            <StatCard label="Link clicks" value={formatNumber(c.linkClicks)} />
            <StatCard label="WhatsApp clicks" value={formatNumber(c.whatsappClicks)} />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Timeline</CardTitle>
                <CardDescription>Views, leads and revenue per publish day</CardDescription>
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
                <CardTitle>Cost of content</CardTitle>
                <CardDescription>Credits consumed on this brand's content</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>Credits used</span>
                  <b>{c.creditsUsed}</b>
                </div>
                <div className="flex justify-between">
                  <span>≈ Generation cost</span>
                  <b>{formatInr(c.generationCostInr)}</b>
                </div>
                <div className="flex justify-between">
                  <span>Revenue per post</span>
                  <b>{formatInr(n.revenuePerPublished)}</b>
                </div>
                <div className="flex justify-between">
                  <span>Cost per lead</span>
                  <b>{n.costPerLead == null ? "—" : formatInr(n.costPerLead)}</b>
                </div>
                <div className="flex justify-between">
                  <span>Conversions</span>
                  <b>{c.conversions}</b>
                </div>
              </CardContent>
            </Card>
          </div>
          <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {[
              ["Top formats (leads/post)", dash.top.formats],
              ["Top languages (leads/post)", dash.top.languages],
              ["Top trend categories (views/post)", dash.top.trends],
              ["Best posting hours (leads/post)", dash.top.postingTimes],
            ].map(([title, rows]) => (
              <Card key={title as string}>
                <CardHeader>
                  <CardTitle className="text-sm">{title as string}</CardTitle>
                </CardHeader>
                <CardContent>
                  <BarsChart
                    data={(rows as { key: string; avg: number }[]).map((r) => ({
                      k: labelize(r.key),
                      v: r.avg,
                    }))}
                    xKey="k"
                    yKey="v"
                    height={160}
                    label="avg"
                  />
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Top content</CardTitle>
              <CardDescription>Ranked by leads then revenue</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Content</TableHead>
                    <TableHead>Format</TableHead>
                    <TableHead>Language</TableHead>
                    <TableHead>Platform</TableHead>
                    <TableHead className="text-right">Views</TableHead>
                    <TableHead className="text-right">Leads</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dash.top.content.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-muted-foreground text-center">
                        No published content in this range
                      </TableCell>
                    </TableRow>
                  ) : (
                    dash.top.content.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell>
                          <Link
                            href={`/app/b/${brandId}/studio/${t.id}`}
                            className="font-medium hover:underline"
                          >
                            {t.title}
                          </Link>
                        </TableCell>
                        <TableCell>{labelize(t.format)}</TableCell>
                        <TableCell>{labelize(t.language)}</TableCell>
                        <TableCell>{t.platform}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(t.views)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{t.leads}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(t.revenue)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Top hooks</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {dash.top.hooks.map((h, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-3 rounded-lg border p-2.5 text-sm"
                >
                  <span className="truncate">“{h.hook}”</span>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {h.leads} leads · {formatNumber(h.views)} views
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </details>
    </div>
  );
}
