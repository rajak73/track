"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { BarChart3, Eye, Heart, UserPlus } from "lucide-react";
import {
  CREATOR_METRICS,
  CREATOR_METRIC_SOURCE_LABEL,
  MANUAL_METRIC_FIELDS,
  type CreatorMetricKey,
} from "@growthos/shared";
import type { CreatorPerformanceSummary, CreatorPostResult } from "@growthos/core";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/app/stat-card";
import { ProvenanceBadge } from "@/components/app/provenance-badge";
import { EmptyState } from "@/components/app/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/fetcher";
import { formatDateTime, formatNumber, percent } from "@/lib/format";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Creator performance (§24, §25) and manual entry (§22).
 *
 * Audience first: followers, views, engagement, consistency. No rupee figure anywhere, because
 * nothing in Creator Mode produces one and a zero in a revenue tile would read as a result
 * rather than as an absence.
 */
export function CreatorPerformance({
  brandId,
  summary,
  results,
  canRecord,
  timezone,
}: {
  brandId: string;
  summary: CreatorPerformanceSummary;
  results: CreatorPostResult[];
  canRecord: boolean;
  timezone: string;
}) {
  const [open, setOpen] = useState<CreatorPostResult | null>(null);
  const measured = summary.postsWithMetrics > 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="creator-metric-tiles">
        <StatCard
          label="Followers gained"
          value={measured ? formatNumber(summary.followersGained + summary.subscribersGained) : "—"}
          icon={<UserPlus />}
          tone={measured ? "success" : undefined}
          hint="Followers and subscribers across posts with numbers"
        />
        <StatCard
          label="Views"
          value={measured ? formatNumber(summary.views) : "—"}
          icon={<Eye />}
          hint={measured ? undefined : "Add results from a post to see this"}
        />
        <StatCard
          label="Engagement"
          value={summary.engagementRate === null ? "—" : percent(summary.engagementRate)}
          icon={<Heart />}
          hint="Likes, comments, shares and saves per view"
        />
        <StatCard
          label="Posts in 28 days"
          value={`${summary.consistency.postsLast28Days} / ${summary.consistency.targetLast28Days}`}
          icon={<BarChart3 />}
          tone={summary.consistency.onTrack ? "success" : undefined}
          hint={summary.consistency.onTrack ? "On your rhythm" : "Below the rhythm you set"}
        />
      </div>

      {measured ? (
        <div
          className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs"
          data-testid="creator-summary-provenance"
        >
          <span>Where these came from:</span>
          {summary.sources.map((s) => (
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
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Every post</CardTitle>
          <CardDescription>
            What each one did. Numbers you enter are marked as yours — GrowthOS never presents them
            as something Instagram or YouTube reported.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {results.length === 0 ? (
            <EmptyState
              icon={<BarChart3 />}
              title="Nothing published yet"
              description="Once you post something and mark it published, it appears here and you can add its numbers."
            />
          ) : (
            <Table layout="cards">
              <TableHeader>
                <TableRow>
                  <TableHead>Post</TableHead>
                  <TableHead>Pillar</TableHead>
                  <TableHead className="text-right">Views</TableHead>
                  <TableHead className="text-right">Engagement</TableHead>
                  <TableHead className="text-right">Followers</TableHead>
                  <TableHead>Numbers from</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((r) => (
                  <TableRow key={r.publicationId} data-testid={`creator-result-${r.publicationId}`}>
                    <TableCell className="max-w-[220px]">
                      <Link
                        href={`/app/b/${brandId}/studio/${r.contentItemId}`}
                        className="block truncate font-medium hover:underline"
                      >
                        {r.title}
                      </Link>
                      <span className="text-muted-foreground text-xs">
                        {formatDateTime(r.publishedAt, timezone)} · {r.platform}
                      </span>
                    </TableCell>
                    <TableCell>
                      {r.contentPillar ? (
                        <Badge variant="outline">{r.contentPillar}</Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                    {/* An empty state per row, not a row of zeroes: "0 views" is a claim that the
                        post failed, and we do not know that. */}
                    {r.awaitingMetrics ? (
                      <TableCell colSpan={3} className="text-muted-foreground text-sm">
                        No numbers yet
                      </TableCell>
                    ) : (
                      <>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(r.views)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.engagementRate === null ? "—" : percent(r.engagementRate)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(r.followersGained + r.subscribersGained)}
                        </TableCell>
                      </>
                    )}
                    <TableCell>
                      {r.awaitingMetrics ? (
                        <span className="text-muted-foreground text-xs">—</span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs">
                          <ProvenanceBadge
                            sourceClass={
                              r.source === "PLATFORM_REPORTED"
                                ? "REAL"
                                : r.source === "USER_SUPPLIED"
                                  ? "USER_SUPPLIED"
                                  : "SYNTHETIC"
                            }
                            compact
                          />
                          {r.sourceLabel}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {canRecord ? (
                        <Button
                          size="sm"
                          variant="outline"
                          data-testid={`add-metrics-${r.publicationId}`}
                          onClick={() => setOpen(r)}
                        >
                          {r.awaitingMetrics ? "Add results" : "Update"}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {open ? (
        <ManualMetricsDialog brandId={brandId} post={open} onClose={() => setOpen(null)} />
      ) : null}
    </div>
  );
}

function ManualMetricsDialog({
  brandId,
  post,
  onClose,
}: {
  brandId: string;
  post: CreatorPostResult;
  onClose: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [postUrl, setPostUrl] = useState("");
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(MANUAL_METRIC_FIELDS.map((k) => [k, ""])),
  );

  async function save() {
    setBusy(true);
    try {
      await api(`/api/brands/${brandId}/creator-metrics`, {
        method: "POST",
        json: {
          publicationId: post.publicationId,
          postUrl,
          ...Object.fromEntries(MANUAL_METRIC_FIELDS.map((k) => [k, Number(values[k] || 0)])),
        },
      });
      toast.success("Saved as your numbers");
      onClose();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save those numbers");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => (!v ? onClose() : undefined)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add your results</DialogTitle>
          <DialogDescription>
            Open the post in your app and copy the numbers across. They are saved as entered by you
            — GrowthOS will never show them as platform-measured.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4" data-testid="manual-metrics-form">
          <div className="space-y-1.5">
            <Label htmlFor="postUrl">Link to the post (optional)</Label>
            <Input
              id="postUrl"
              data-testid="metric-postUrl"
              value={postUrl}
              onChange={(e) => setPostUrl(e.target.value)}
              placeholder="https://instagram.com/reel/..."
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {MANUAL_METRIC_FIELDS.map((k: CreatorMetricKey) => (
              <div key={k} className="space-y-1.5">
                <Label htmlFor={`metric-${k}`}>{CREATOR_METRICS[k].label}</Label>
                <Input
                  id={`metric-${k}`}
                  data-testid={`metric-${k}`}
                  inputMode="numeric"
                  value={values[k] ?? ""}
                  onChange={(e) =>
                    setValues({ ...values, [k]: e.target.value.replace(/[^0-9]/g, "") })
                  }
                  placeholder="0"
                />
                {CREATOR_METRICS[k].hint ? (
                  <p className="text-muted-foreground text-xs">{CREATOR_METRICS[k].hint}</p>
                ) : null}
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Button onClick={save} loading={busy} data-testid="metric-save">
              Save results
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
