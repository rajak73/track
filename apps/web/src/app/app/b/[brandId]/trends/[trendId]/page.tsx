import Link from "next/link";
import { ExternalLink, Sparkles } from "lucide-react";
import { getTrendForBrand } from "@growthos/core";
import { DEFAULT_TREND_WEIGHTS } from "@growthos/shared";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BarsChart } from "@/components/app/charts";
import { formatNumber, labelize, formatDateTime } from "@/lib/format";
import { Progress } from "@/components/ui/misc";
import {
  ConfidenceBadge,
  ProvenanceBadge,
  SimulatedDataNotice,
} from "@/components/app/provenance-badge";
import { PROVENANCE, isObservedFact } from "@growthos/shared";
import { CreateFromTrend } from "./create-button";

export const metadata = { title: "Trend" };

export default async function TrendDetail({
  params,
}: {
  params: Promise<{ brandId: string; trendId: string }>;
}) {
  const user = await requireUser();
  const { brandId, trendId } = await params;
  await requireBrand(user.id, brandId);
  const t = await getTrendForBrand(user.id, brandId, trendId);
  const breakdown = t.scoreBreakdown as Record<string, number>;
  const weights = DEFAULT_TREND_WEIGHTS as unknown as Record<string, number>;
  const rows = [
    ["Velocity", t.velocityScore, "velocity"],
    ["Freshness", t.freshnessScore, "freshness"],
    ["Engagement", Math.min(100, (t.engagementRate / 0.12) * 100), "engagement"],
    ["Niche relevance", t.nicheRelevanceScore, "nicheRelevance"],
    ["Regional relevance", t.regionalRelevanceScore, "regionalRelevance"],
    ["Commercial intent", t.commercialIntentScore, "commercialFit"],
    ["Adaptability", t.adaptabilityScore, "adaptability"],
    ["Brand safety", t.brandSafetyScore, "brandSafety"],
    ["Saturation (penalty)", t.saturationScore, "saturationPenalty"],
  ] as const;
  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href={`/app/b/${brandId}/trends`} className="hover:underline">
            ← Trends
          </Link>
        }
        title={t.title}
        description={
          <span>
            “{t.hook}” · by {t.sourceCreator ?? "unknown"} ({formatNumber(t.sourceCreatorFollowers)}{" "}
            followers)
          </span>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <a href={t.sourceUrl ?? "#"} target="_blank" rel="noreferrer">
                <ExternalLink /> Source
              </a>
            </Button>
            <CreateFromTrend brandId={brandId} trendId={t.id} />
          </>
        }
      />
      {!isObservedFact(t.sourceClass) ? (
        <SimulatedDataNotice className="mb-4">
          {PROVENANCE[t.sourceClass].description} Scores below are derived from this evidence and
          should be read as a hypothesis, not an observed platform metric.
        </SimulatedDataNotice>
      ) : null}
      <div className="mb-4 flex flex-wrap gap-1.5">
        <StatusBadge status={t.trendStatus} />
        <ProvenanceBadge
          sourceClass={t.sourceClass}
          verification={t.verificationStatus}
          fetchedAt={t.fetchedAt}
        />
        <ConfidenceBadge confidence={t.confidence} />
        <Badge variant="muted">{t.sourcePlatform}</Badge>
        <Badge variant="outline">{labelize(t.format)}</Badge>
        <Badge variant="outline">{labelize(t.category)}</Badge>
        <Badge variant="outline">{labelize(t.language)}</Badge>
        <Badge variant="outline">{t.city ?? t.region}</Badge>
        {t.audio ? <Badge variant="secondary">♪ {t.audio}</Badge> : null}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Score breakdown — {Math.round(t.overallTrendScore)}/100</CardTitle>
            <CardDescription>
              Deterministic weights from the central scoring config. Each row shows raw score ×
              weight = contribution.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {rows.map(([label, raw, key]) => (
              <div key={key}>
                <div className="mb-1 flex justify-between text-xs">
                  <span>{label}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {Math.round(raw)} × {weights[key]} ={" "}
                    <b
                      className={
                        key === "saturationPenalty" ? "text-destructive" : "text-foreground"
                      }
                    >
                      {breakdown[key] ?? 0}
                    </b>
                  </span>
                </div>
                <Progress
                  value={Math.round(raw)}
                  tone={key === "saturationPenalty" ? "bg-destructive/70" : undefined}
                />
              </div>
            ))}
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Fit for this brand</CardTitle>
            </CardHeader>
            <CardContent>
              {t.brandFit ? (
                <>
                  <div className="text-3xl font-semibold">
                    {Math.round(t.brandFit.overall)}
                    <span className="text-muted-foreground text-base">/100</span>
                  </div>
                  <div className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span>Niche</span>
                      <b>{Math.round(t.brandFit.nicheRelevance)}</b>
                    </div>
                    <div className="flex justify-between">
                      <span>Regional</span>
                      <b>{Math.round(t.brandFit.regionalRelevance)}</b>
                    </div>
                    <div className="flex justify-between">
                      <span>Commercial</span>
                      <b>{Math.round(t.brandFit.commercialFit)}</b>
                    </div>
                  </div>
                  <ul className="text-muted-foreground mt-3 list-disc space-y-1 pl-4 text-xs">
                    {t.brandFit.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-muted-foreground text-sm">Not scored yet.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Evidence</CardTitle>
              <CardDescription>Where this came from and how much to trust it.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Source</span>
                <b>{t.sourceProvider}</b>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Class</span>
                <ProvenanceBadge
                  sourceClass={t.sourceClass}
                  verification={t.verificationStatus}
                  fetchedAt={t.fetchedAt}
                />
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Detected</span>
                <b>{formatDateTime(t.detectedAt)}</b>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Last fetched</span>
                <b>{formatDateTime(t.fetchedAt)}</b>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Snapshots</span>
                <b>{t.snapshots.length}</b>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Confidence</span>
                <ConfidenceBadge confidence={t.confidence} />
              </div>
              <p className="text-muted-foreground pt-1 text-xs">
                {PROVENANCE[t.sourceClass].description}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Metrics</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <div className="text-muted-foreground text-xs">Views</div>
                <b>{formatNumber(t.views)}</b>
              </div>
              <div>
                <div className="text-muted-foreground text-xs">Velocity</div>
                <b>{formatNumber(t.viewVelocity)}/hr</b>
              </div>
              <div>
                <div className="text-muted-foreground text-xs">Likes</div>
                <b>{formatNumber(t.likes)}</b>
              </div>
              <div>
                <div className="text-muted-foreground text-xs">Comments</div>
                <b>{formatNumber(t.comments)}</b>
              </div>
              <div>
                <div className="text-muted-foreground text-xs">Shares</div>
                <b>{formatNumber(t.shares)}</b>
              </div>
              <div>
                <div className="text-muted-foreground text-xs">Saves</div>
                <b>{formatNumber(t.saves)}</b>
              </div>
              <div className="col-span-2">
                <div className="text-muted-foreground text-xs">Engagement rate (weighted)</div>
                <b>{(t.engagementRate * 100).toFixed(1)}%</b>
              </div>
              <div className="col-span-2">
                <div className="text-muted-foreground text-xs">Published</div>
                <b>{formatDateTime(t.publishedAt)}</b>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Snapshots</CardTitle>
            <CardDescription>
              Views per capture; velocity is derived from the two most recent.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BarsChart
              data={t.snapshots.map((s) => ({ t: formatDateTime(s.capturedAt), views: s.views }))}
              xKey="t"
              yKey="views"
              label="Views"
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Opportunities from this trend</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {t.opportunities.length === 0 ? (
              <p className="text-muted-foreground text-sm">None yet — create one above.</p>
            ) : (
              t.opportunities.map((o) => (
                <Link
                  key={o.id}
                  href={`/app/b/${brandId}/opportunities`}
                  className="hover:bg-accent flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm"
                >
                  <span className="truncate">
                    <Sparkles className="text-primary mr-1 inline size-3.5" />
                    {o.hook}
                  </span>
                  <StatusBadge status={o.status} />
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
      {t.description ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>About</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            {t.description}
            {t.hashtags.length ? <div className="mt-2 text-xs">{t.hashtags.join(" ")}</div> : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
