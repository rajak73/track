import Link from "next/link";
import { ArrowRight, BarChart3, Eye, Heart, Sparkles, UserPlus } from "lucide-react";
import type { CreatorHome as CreatorHomeData } from "@growthos/core";
import { CREATOR_METRIC_SOURCE_LABEL } from "@growthos/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/app/stat-card";
import { ProvenanceBadge } from "@/components/app/provenance-badge";
import { formatNumber, percent } from "@/lib/format";

/**
 * Creator Home (§11).
 *
 * Action first, numbers second, and deliberately not a social analytics dashboard — a creator
 * can already see their view count in the app they posted from. What they cannot see anywhere
 * else is what to do next, which is why that occupies the top of the screen and the metrics get
 * one row underneath.
 */
export function CreatorHome({ data, base }: { data: CreatorHomeData; base: string }) {
  const { attention, performance: p } = data;
  const primary = attention.primary;
  // Nothing measured yet means an empty state, never a row of confident zeroes.
  const measured = p.postsWithMetrics > 0;

  return (
    <div className="space-y-6">
      {primary ? (
        <Card className="border-primary/30 bg-primary/5" data-testid="creator-next-action">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wider">
                What should I do next?
              </p>
              <p className="mt-1 text-lg font-semibold">{primary.title}</p>
              {primary.detail ? (
                <p className="text-muted-foreground mt-1 text-sm">{primary.detail}</p>
              ) : null}
            </div>
            <Button asChild className="shrink-0">
              <Link href={primary.href}>
                {primary.cta} <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {attention.others.length ? (
        <div className="flex flex-wrap gap-2" data-testid="creator-other-actions">
          {attention.others.map((a) => (
            <Button key={a.key} asChild variant="outline" size="sm">
              <Link href={a.href}>{a.title}</Link>
            </Button>
          ))}
        </div>
      ) : null}

      {measured ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label={p.primaryGoal ? p.primaryGoal.label : "Views"}
              value={
                p.primaryGoal?.metric === "engagementRate"
                  ? percent(p.engagementRate ?? 0)
                  : formatNumber(p.primaryGoal?.value ?? p.views)
              }
              icon={<Eye />}
              tone="success"
              hint={
                p.primaryGoal
                  ? "Your main goal, across every post with numbers"
                  : "Across all posts"
              }
            />
            <StatCard
              label="Followers gained"
              value={formatNumber(p.followersGained + p.subscribersGained)}
              icon={<UserPlus />}
              hint="Followers and subscribers together"
            />
            <StatCard
              label="Engagement"
              value={p.engagementRate === null ? "—" : percent(p.engagementRate)}
              icon={<Heart />}
              hint="Likes, comments, shares and saves per view"
            />
            <StatCard
              label="Posts in 28 days"
              value={`${p.consistency.postsLast28Days} / ${p.consistency.targetLast28Days}`}
              icon={<BarChart3 />}
              tone={p.consistency.onTrack ? "success" : undefined}
              hint={p.consistency.onTrack ? "On your rhythm" : "Below the rhythm you set"}
            />
          </div>

          {/* One line of provenance under the numbers, because these totals are usually a mix of
              what the creator typed and what a demo workspace invented. */}
          <div
            className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs"
            data-testid="creator-metric-provenance"
          >
            <span>Where these came from:</span>
            {p.sources.map((s) => (
              <span key={s} className="flex items-center gap-1">
                <ProvenanceBadge
                  sourceClass={
                    s === "PLATFORM_REPORTED"
                      ? "REAL"
                      : s === "USER_SUPPLIED"
                        ? "USER_SUPPLIED"
                        : "SYNTHETIC"
                  }
                  compact
                />
                {CREATOR_METRIC_SOURCE_LABEL[s]}
              </span>
            ))}
            <span>
              · {p.postsWithMetrics} of {p.postsPublished} posts have numbers
            </span>
          </div>
        </>
      ) : (
        <Card data-testid="creator-no-metrics">
          <CardHeader>
            <CardTitle>No results yet</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground space-y-3 text-sm">
            <p>
              {p.postsPublished === 0
                ? "Once you post something and mark it published, add the numbers from your app and this fills in."
                : `You have ${p.postsPublished} published post(s) with no numbers yet. Add them and we can start learning what works for you.`}
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href={`${base}/analytics`}>
                <Sparkles /> Add results
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* What the recommendations are actually standing on. Saying "learning from your results"
          before five posts exist would be a claim the product cannot support. */}
      <Card>
        <CardContent className="flex flex-col gap-1 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">Ideas are based on: {data.learning.label}</p>
            <p className="text-muted-foreground text-xs">{data.learning.description}</p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href={`${base}/analytics`}>See what worked</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
