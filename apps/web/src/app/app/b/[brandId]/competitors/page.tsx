import { Swords } from "lucide-react";
import { getCompetitorIntelligence } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/app/empty-state";
import { Badge } from "@/components/ui/badge";
import { formatNumber, labelize, timeAgo } from "@/lib/format";
import { CompetitorActions, RemoveCompetitor } from "./actions";

export const metadata = { title: "Competitor intelligence" };

export default async function CompetitorsPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const { competitors, insights } = await getCompetitorIntelligence(user.id, brandId);
  return (
    <div>
      <PageHeader
        title="Others in your trade"
        description="Posting cadence, formats, hooks, themes and gaps across the accounts you track. Live Graph API sync activates with Meta credentials; until then posts are synthesized deterministically per handle."
        actions={<CompetitorActions brandId={brandId} />}
      />
      {competitors.length === 0 ? (
        <EmptyState
          icon={<Swords />}
          title="Track a competitor"
          description="Add 2–5 accounts in your niche to see format shifts, hook patterns and content gaps."
        />
      ) : (
        // *:min-w-0 on the grid, as everywhere else that lays cards out in columns. A grid item
        // defaults to min-width:auto and refuses to shrink below its content, so one long handle
        // inside a card pushed this page 189px wider than a phone screen.
        <div className="grid gap-6 *:min-w-0 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Insights</CardTitle>
                <CardDescription>
                  Generated from tracked posts vs your own published formats.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2">
                {insights.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Sync to compute insights.</p>
                ) : (
                  insights.map((i) => (
                    <div key={i.id} className="rounded-lg border p-3">
                      <Badge variant="secondary" className="mb-1.5">
                        {labelize(i.kind)}
                      </Badge>
                      <div className="text-sm font-medium">{i.title}</div>
                      <p className="text-muted-foreground mt-1 text-xs">{i.description}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Recent competitor posts</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {competitors
                  .flatMap((c) =>
                    c.recentPosts.slice(0, 3).map((p) => ({ ...p, competitor: c.name })),
                  )
                  .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
                  .slice(0, 10)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-lg border p-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{p.caption?.split("\n")[0]}</div>
                        <div className="text-muted-foreground text-xs">
                          {p.competitor} · {labelize(p.format)} · {labelize(p.hookType)} ·{" "}
                          {timeAgo(p.publishedAt)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right text-xs">
                        <div className="font-semibold">{formatNumber(p.views)} views</div>
                        <div className="text-muted-foreground">{formatNumber(p.likes)} likes</div>
                      </div>
                    </div>
                  ))}
              </CardContent>
            </Card>
          </div>
          <div className="space-y-3">
            {competitors.map((c) => (
              <Card key={c.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{c.name}</div>
                    <div className="text-muted-foreground truncate text-xs">
                      {c.handle} · {formatNumber(c.followers)} followers
                    </div>
                  </div>
                  <div className="shrink-0">
                    <RemoveCompetitor brandId={brandId} competitorId={c.id} />
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-muted rounded-md p-2">
                    <div className="font-semibold">{c.postsPerWeek}</div>
                    <div className="text-muted-foreground">posts/wk</div>
                  </div>
                  <div className="bg-muted rounded-md p-2">
                    <div className="truncate font-semibold">{labelize(c.topFormat)}</div>
                    <div className="text-muted-foreground">top format</div>
                  </div>
                  <div className="bg-muted rounded-md p-2">
                    <div className="font-semibold">{formatNumber(c.avgEngagement)}</div>
                    <div className="text-muted-foreground">avg eng.</div>
                  </div>
                </div>
                <div className="text-muted-foreground mt-2 text-[11px]">
                  Synced {timeAgo(c.lastSyncAt)}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
