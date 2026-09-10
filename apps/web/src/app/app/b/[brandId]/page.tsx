import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Brain,
  CalendarDays,
  CheckCircle2,
  Circle,
  Flame,
  IndianRupee,
  Sparkles,
  type LucideIcon,
  UsersRound,
  Wand2,
  Zap,
} from "lucide-react";
import { prisma } from "@growthos/db";
import {
  authorizeBrand,
  getBrandDashboard,
  getNextBestActions,
  listTrendsForBrand,
} from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/status-badge";
import { TimelineChart } from "@/components/app/charts";
import { formatDateTime, formatInr, formatNumber, labelize, percent } from "@/lib/format";
import { Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Dashboard" };

const formats = [
  {
    title: "Slideshow",
    body: "A strong hook, five fast points, and your product woven in naturally.",
    href: "trends",
  },
  {
    title: "Wall of text",
    body: "One bold thought over simple motion. Fast to make, easy to test.",
    href: "studio",
  },
  {
    title: "Hook and demo",
    body: "Stop the scroll, then show the product doing the useful thing.",
    href: "studio",
  },
  {
    title: "Green screen meme",
    body: "A familiar format adapted to your customer's pain point.",
    href: "trends",
  },
];

const guide = [
  [
    "Remix the structure, not the topic",
    "Use the hook shape, pacing, and psychology from a winner, then rewrite it around your product.",
  ],
  [
    "Warm accounts before pushing volume",
    "Act like a normal user first: complete the profile, watch, like, comment, then start with one post daily.",
  ],
  [
    "Schedule a full week once you see a signal",
    "When a format wins, create variants immediately so the calendar compounds the insight.",
  ],
  [
    "Track money, not just views",
    "Views tell you distribution. Leads and bookings tell you whether the post helped the business.",
  ],
] as const;

const quickLinks: {
  title: string;
  body: string;
  href: string;
  icon: LucideIcon;
}[] = [
  { title: "Blitz", body: "Swipe through ideas", href: "opportunities", icon: Sparkles },
  { title: "AI Studio", body: "Create or edit posts", href: "ai-studio", icon: Wand2 },
  { title: "Calendar", body: "Schedule the week", href: "calendar", icon: CalendarDays },
  { title: "Analytics", body: "Double down on winners", href: "analytics", icon: BarChart3 },
];

export default async function BrandDashboard({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "analytics:read");
  const [dash, proposed, upcoming, needsApproval, trends] = await Promise.all([
    getBrandDashboard(user.id, brandId),
    prisma.contentOpportunity.count({ where: { brandId, status: "PROPOSED" } }),
    prisma.contentItem.findMany({
      where: { brandId, status: { in: ["SCHEDULED", "PUBLISHING"] } },
      orderBy: { scheduledAt: "asc" },
      take: 4,
      include: { publications: { select: { platform: true, status: true } } },
    }),
    prisma.contentItem.count({ where: { brandId, status: "NEEDS_APPROVAL" } }),
    listTrendsForBrand(user.id, brandId, { sort: "fit" }),
  ]);
  const attention = await getNextBestActions(user.id, brandId);
  const c = dash.counts;
  const n = dash.northStar;
  const base = `/app/b/${brandId}`;
  const completeness = ctx.brand.brain?.completeness ?? 0;
  const trending = trends.slice(0, 12);
  const quickstart = [
    {
      label: "Swipe content in Blitz",
      done: proposed === 0 && c.decided > 0,
      href: "opportunities",
    },
    { label: "Connect your account", done: c.observedPublications > 0, href: "integrations" },
    { label: "Upload product media", done: completeness >= 60, href: "library" },
    { label: "Make your first post", done: c.published > 0, href: "studio" },
  ];
  const completed = quickstart.filter((item) => item.done).length;

  return (
    <div>
      <PageHeader
        eyebrow={`${labelize(ctx.brand.industry)} / ${ctx.brand.city ?? "India"}`}
        title="Lets get your product seen."
        description="Remix proven short-form ideas, create content from your brand context, schedule it, and track what it earns."
        actions={
          <Button asChild>
            <Link href={`${base}/opportunities`}>
              <Sparkles /> Open Blitz
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Card className="overflow-hidden border-black/10 bg-foreground text-background">
            <CardContent className="grid gap-6 p-6 md:grid-cols-[1fr_280px]">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-background/20 px-3 py-1 text-xs font-medium text-background/80">
                  <Flame className="size-3.5" /> Trending Content
                </div>
                <h2 className="mt-5 max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">
                  Turn what is already working into content for {ctx.brand.name}.
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-background/70">
                  Start with a proven format, remix the hook around your product, approve the
                  storyboard, then fill the calendar without leaving the app.
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  <Button asChild variant="secondary">
                    <Link href={`${base}/opportunities`}>
                      Start swiping <ArrowRight />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="ghost"
                    className="text-background hover:bg-background/10 hover:text-background"
                  >
                    <Link href={`${base}/trends`}>Browse library</Link>
                  </Button>
                </div>
              </div>
              <div className="grid gap-2">
                {formats.map((format) => (
                  <Link
                    key={format.title}
                    href={`${base}/${format.href}`}
                    className="rounded-lg border border-background/15 bg-background/5 p-3 text-sm transition-colors hover:bg-background/10"
                  >
                    <div className="font-semibold">{format.title}</div>
                    <div className="mt-1 text-xs leading-relaxed text-background/65">
                      {format.body}
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Remixable inspiration</h2>
                <p className="text-muted-foreground text-sm">
                  Proven posts scored for your niche, region, and brand fit.
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={`${base}/trends`}>View all</Link>
              </Button>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {trending.map((trend) => (
                <Link
                  key={trend.id}
                  href={`${base}/trends/${trend.id}`}
                  className="group rounded-lg border bg-card p-4 transition-shadow hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="muted">{trend.sourcePlatform}</Badge>
                      <Badge variant="outline">{labelize(trend.format)}</Badge>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold tabular-nums">
                        {formatNumber(trend.views)}
                      </div>
                      <div className="text-muted-foreground text-[10px] uppercase">views</div>
                    </div>
                  </div>
                  <div className="mt-5 aspect-[9/12] rounded-lg border bg-muted p-4">
                    <div className="flex h-full flex-col justify-between">
                      <div className="text-sm font-semibold leading-snug">"{trend.hook}"</div>
                      <div className="space-y-2">
                        <div className="h-2 w-5/6 rounded bg-foreground/15" />
                        <div className="h-2 w-2/3 rounded bg-foreground/10" />
                        <div className="h-2 w-4/5 rounded bg-foreground/10" />
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">{trend.city ?? trend.region}</span>
                        <span className="inline-flex items-center gap-1 font-medium text-primary">
                          Remix <ArrowRight className="size-3" />
                        </span>
                      </div>
                    </div>
                  </div>
                  <h3 className="mt-3 line-clamp-2 text-sm font-semibold">{trend.title}</h3>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span>Score {Math.round(trend.overallTrendScore)}</span>
                    <span>{formatNumber(trend.viewVelocity)}/hr</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <div className="grid gap-3 *:min-w-0 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Revenue from content"
              value={formatInr(c.attributedRevenue, { compact: true })}
              hint={`of ${formatInr(c.revenue, { compact: true })} recorded / last-touch`}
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
              hint={`${c.whatsappClicks} WhatsApp clicks / ${c.linkClicks} link clicks`}
              icon={<UsersRound />}
            />
            <StatCard
              label="Posts published"
              value={formatNumber(c.published)}
              hint={
                c.simulatedPublications > 0
                  ? `${formatNumber(c.views)} measured views / ${c.simulatedPublications} not measured`
                  : `${formatNumber(c.views)} views`
              }
              icon={<Zap />}
            />
          </div>

          <div className="grid gap-6 *:min-w-0 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Growth tracking</CardTitle>
                <CardDescription>Views, leads, and revenue from your content loop.</CardDescription>
              </CardHeader>
              <CardContent>
                <TimelineChart
                  data={dash.timeline}
                  series={[
                    { key: "views", label: "Views", color: "var(--chart-1)" },
                    { key: "leads", label: "Leads", color: "var(--chart-2)" },
                    { key: "revenue", label: "Revenue", color: "var(--chart-3)" },
                  ]}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>What works</CardTitle>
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

        <aside className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Quickstart</CardTitle>
              <CardDescription>
                Complete these to get the most out of the content engine.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4 flex items-center justify-between text-sm">
                <span className="font-medium">
                  {completed}/{quickstart.length}
                </span>
                <span className="text-muted-foreground">setup complete</span>
              </div>
              <Progress value={(completed / quickstart.length) * 100} />
              <div className="mt-4 space-y-2">
                {quickstart.map((item) => (
                  <Link
                    key={item.label}
                    href={`${base}/${item.href}`}
                    className="flex items-center gap-2 rounded-lg border p-2.5 text-sm hover:bg-accent"
                  >
                    {item.done ? (
                      <CheckCircle2 className="size-4 text-emerald-600" />
                    ) : (
                      <Circle className="text-muted-foreground size-4" />
                    )}
                    <span className="flex-1">{item.label}</span>
                    <ArrowRight className="text-muted-foreground size-3.5" />
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>

          {attention.primary ? (
            <Card className="border-primary/40 bg-primary/5" data-testid="next-best-action">
              <CardHeader>
                <CardTitle>Needs you now</CardTitle>
                <CardDescription>{attention.primary.detail}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="font-semibold">{attention.primary.title}</div>
                <Button asChild className="mt-4 w-full">
                  <Link href={attention.primary.href} data-testid="next-best-action-cta">
                    {attention.primary.cta} <ArrowRight />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card data-testid="all-caught-up">
              <CardContent className="p-5">
                <div className="text-lg font-semibold">You're up to date</div>
                <div className="text-muted-foreground mt-1 text-sm">
                  New content ideas appear as trends are scored for your brand.
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Brand profile</CardTitle>
              <CardDescription>
                Better context means sharper remixing and fewer generic posts.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{completeness}% complete</span>
                <Brain className="text-muted-foreground size-4" />
              </div>
              <Progress value={completeness} className="mt-3" />
              <Button asChild variant="outline" className="mt-4 w-full">
                <Link href={`${base}/brain`}>Update brand context</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Content calendar</CardTitle>
              <CardDescription>
                {needsApproval > 0
                  ? `${needsApproval} posts are waiting for approval`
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
                      {formatDateTime(u.scheduledAt, ctx.brand.timezone)} /{" "}
                      {u.publications.map((p) => p.platform).join(", ")}
                    </div>
                  </div>
                  <StatusBadge status={u.status} />
                </Link>
              ))}
              <Button asChild variant="outline" className="mt-2 w-full">
                <Link href={`${base}/calendar`}>
                  Open calendar <CalendarDays />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </aside>
      </div>

      <div className="mt-6 grid gap-6 *:min-w-0 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Posts that brought customers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {dash.top.content.length === 0 ? (
              <p className="text-muted-foreground text-sm">No published content in range.</p>
            ) : null}
            {dash.top.content.map((t) => (
              <Link
                key={t.id}
                href={`${base}/studio/${t.id}/results`}
                className="hover:bg-accent flex items-center justify-between gap-3 rounded-lg border p-2.5 text-sm"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{t.title}</div>
                  <div className="text-muted-foreground text-xs">
                    {labelize(t.format)} / {t.language} / {t.platform}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs">
                  <div className="font-semibold">{t.leads} leads</div>
                  <div className="text-muted-foreground">{formatNumber(t.views)} views</div>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Content economics</CardTitle>
            <CardDescription>What the system can measure honestly.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <div className="flex justify-between rounded-lg border p-3">
              <span className="text-muted-foreground">Revenue per post</span>
              <span className="font-semibold">
                {formatInr(n.revenuePerPublished, { compact: true })}
              </span>
            </div>
            <div className="flex justify-between rounded-lg border p-3">
              <span className="text-muted-foreground">Return on content cost</span>
              <span className="font-semibold">
                {n.contentRoi == null
                  ? "-"
                  : n.contentRoi >= 100
                    ? "100x+"
                    : `${(n.contentRoi + 1).toFixed(1)}x`}
              </span>
            </div>
            <div className="flex justify-between rounded-lg border p-3">
              <span className="text-muted-foreground">Ideas approved</span>
              <span className="font-semibold">{percent(n.approvalRate)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Fastlane-style guide</CardTitle>
            <CardDescription>How to use the loop without guessing.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {guide.map(([title, body]) => (
              <details key={title} className="group rounded-lg border p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium">
                  {title}
                  <ArrowRight className="text-muted-foreground size-3.5 transition-transform group-open:rotate-90" />
                </summary>
                <p className="text-muted-foreground mt-2 text-xs leading-relaxed">{body}</p>
              </details>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-4">
        {quickLinks.map(({ title, body, href, icon: Icon }) => (
          <Link
            key={title}
            href={`${base}/${href}`}
            className="rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
          >
            <Icon className="text-primary size-5" />
            <div className="mt-3 font-semibold">{title}</div>
            <div className="text-muted-foreground mt-1 text-sm">{body}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
