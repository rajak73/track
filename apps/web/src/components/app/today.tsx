import Link from "next/link";
import { ArrowRight, CircleAlert, Sparkles } from "lucide-react";
import type { Today as TodayData } from "@growthos/core";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/**
 * Today (simplicity pass §3).
 *
 * One question, answered once: what should I post. The idea occupies the middle of the screen
 * with a single primary button, and everything else on the page is deliberately quieter than it
 * — the outcome numbers are a sentence, not a grid, because an owner opening this between
 * clients is deciding what to do, not auditing the month.
 */
export function Today({ data, base }: { data: TodayData; base: string }) {
  const firstName = data.greetingName.split(" ")[0] ?? data.greetingName;

  return (
    <div className="mx-auto max-w-2xl space-y-6" data-testid="today">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {greeting()}, {firstName}.
        </h1>
        <p className="text-muted-foreground mt-1">
          {data.idea ? "Here's what I'd post today." : "Nothing new to post right now."}
        </p>
      </div>

      {/* A blocker is the only thing allowed to come before the idea, and only because the
          product genuinely cannot do its job until it is dealt with. */}
      {data.blocker ? (
        <Card className="border-amber-400/50 bg-amber-50/60 dark:bg-amber-900/10">
          <CardContent
            className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            data-testid="today-blocker"
          >
            <div className="flex min-w-0 gap-2.5">
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <div className="min-w-0">
                <p className="font-medium">{data.blocker.title}</p>
                {data.blocker.detail ? (
                  <p className="text-muted-foreground mt-0.5 text-sm">{data.blocker.detail}</p>
                ) : null}
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link href={data.blocker.href}>{data.blocker.cta}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {data.idea ? (
        <Card className="border-primary/25 shadow-sm" data-testid="today-idea">
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{data.idea.format}</Badge>
              {data.idea.pillar ? <Badge variant="outline">{data.idea.pillar}</Badge> : null}
              <span className="text-muted-foreground text-xs">{data.idea.reason}</span>
            </div>

            <p className="text-lg font-semibold leading-snug sm:text-xl">{data.idea.title}</p>

            {/* The hook is the only part of the plan shown by default. It is the line that
                decides whether anyone watches, and it is the one thing worth reading before
                saying yes. */}
            <div className="bg-muted/60 rounded-lg p-3">
              <p className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wider">
                Opens with
              </p>
              <p className="mt-1 text-sm">{data.idea.hook}</p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild size="lg" className="sm:flex-1" data-testid="today-create">
                <Link href={`${base}/opportunities?focus=${data.idea.id}`}>
                  <Sparkles /> Create this
                </Link>
              </Button>
              <Button asChild variant="ghost" size="lg" data-testid="today-more-ideas">
                <Link href={`${base}/opportunities`}>
                  {data.moreIdeas > 0 ? `${data.moreIdeas} more ideas` : "See all ideas"}
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card data-testid="today-no-idea">
          <CardContent className="space-y-3 p-5">
            <p className="text-muted-foreground text-sm">
              You have decided on everything we suggested. New ideas arrive as trends move.
            </p>
            <Button asChild variant="outline">
              <Link href={`${base}/opportunities`}>
                Look at ideas <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {data.waiting.length ? (
        <div className="flex flex-wrap gap-2" data-testid="today-waiting">
          {data.waiting.map((w) => (
            <Button key={w.href} asChild variant="outline" size="sm">
              <Link href={w.href}>{w.label}</Link>
            </Button>
          ))}
        </div>
      ) : null}

      {/* Reassurance, not analysis. Four numbers in one line, and a way through to the rest. */}
      <div
        className="flex flex-wrap items-baseline gap-x-5 gap-y-1 pt-2"
        data-testid="today-summary"
      >
        <span className="text-muted-foreground text-xs">Last {data.summaryDays} days</span>
        {data.summary.map((s) => (
          <span key={s.label} className="text-sm">
            <span className="font-semibold tabular-nums">{s.value}</span>{" "}
            <span className="text-muted-foreground">{s.label}</span>
          </span>
        ))}
        <Link
          href={`${base}/analytics`}
          className="text-primary text-sm font-medium hover:underline"
          data-testid="today-see-results"
        >
          See results
        </Link>
      </div>
    </div>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
