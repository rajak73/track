import Link from "next/link";
import { AlertTriangle, Download, Users } from "lucide-react";
import {
  computePilotKpis,
  computeSupportIntensity,
  computeCreativeQuality,
  getPilotCockpit,
  getPilotActivationReadiness,
  listPilotCohorts,
  getRealCustomerModeStatus,
  FUNNEL_STAGES,
} from "@growthos/core";
import { aiStatus } from "@growthos/core";
import {
  SUPPORT_INTENSITY_LABELS,
  CREATIVE_VERDICT_LABELS,
  type SupportIntensity,
  type CreativeVerdict,
} from "@growthos/shared";
import { requireUser } from "@/lib/session";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/empty-state";
import { SimulatedDataNotice } from "@/components/app/provenance-badge";
import { formatDate, formatInr, labelize } from "@/lib/format";
import { KpiGrid, HealthBadge } from "./widgets";
import { CohortActions } from "./actions";

export const metadata = { title: "Pilot operations" };

export default async function PilotOpsPage({
  searchParams,
}: {
  searchParams: Promise<{ cohort?: string }>;
}) {
  const user = await requireUser();
  if (!user.isSuperAdmin) redirect("/app");
  const sp = await searchParams;
  const cohorts = await listPilotCohorts(user.id);
  const cohortId = sp.cohort ?? cohorts[0]?.id;
  const [rows, kpis, support, quality, realMode] = await Promise.all([
    getPilotCockpit(user.id, cohortId),
    computePilotKpis({ cohortId }),
    computeSupportIntensity(cohortId ? {} : {}),
    computeCreativeQuality({}),
    getRealCustomerModeStatus(),
  ]);
  const ai = aiStatus();
  // §40. One deterministic answer per salon, derived from stored state, so activation stops being
  // a judgement call assembled from four screens.
  const activation = await Promise.all(
    rows.map(async (r) => ({ row: r, readiness: await getPilotActivationReadiness(r.brandId) })),
  );

  return (
    <div>
      <PageHeader
        eyebrow="Internal"
        title="Pilot operations"
        description="Operator cockpit for the salon pilot cohort. Every number is computed from stored rows — nothing is estimated."
        actions={
          <>
            <Button asChild variant="outline">
              <a
                href={`/api/admin/pilot/export?format=csv${cohortId ? `&cohortId=${cohortId}` : ""}`}
              >
                <Download /> Export CSV
              </a>
            </Button>
            <CohortActions
              cohorts={cohorts.map((c) => ({ id: c.id, name: c.name, city: c.city }))}
              activeCohortId={cohortId ?? null}
            />
          </>
        }
      />

      {ai.mode === "mock" ? (
        <SimulatedDataNotice className="mb-4">
          All AI providers are mocks in this environment, so generation cost reads ₹0 and premium
          footage is not real generated video. Pilot outcome data (clicks, leads, bookings, revenue)
          is real wherever it was actually recorded.
        </SimulatedDataNotice>
      ) : null}
      {!realMode.enabled ? (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-sky-300/60 bg-sky-50/70 p-3 text-xs text-sky-900 dark:bg-sky-900/10 dark:text-sky-100">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            Real customer mode is <b>off</b>. Non-demo organizations cannot record real customer
            personal data yet.{" "}
            <Link href="/admin/real-customer-mode" className="underline">
              Complete the data-handling acknowledgements
            </Link>{" "}
            before onboarding a live salon.
          </div>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="No pilot salons enrolled"
          description="Create a cohort and enroll a brand to start tracking the pilot. Metrics stay blank until there is real activity."
        />
      ) : (
        <>
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Can this salon go live?</CardTitle>
              <CardDescription>
                Derived from stored state, not from anyone&apos;s judgement. A blocker means a real
                customer must not be switched on yet; items marked &ldquo;by hand&rdquo; can never
                pass automatically because nothing in the database can prove a human did them.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {activation.map(({ row, readiness }) => (
                <div key={row.brandId} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{row.brandName}</span>
                    <Badge variant={readiness.ready ? "success" : "warning"}>
                      {readiness.ready
                        ? "Ready to activate"
                        : `${readiness.blockers.length} blocker(s)`}
                    </Badge>
                    {readiness.warnings.length > 0 ? (
                      <span className="text-muted-foreground text-xs">
                        {readiness.warnings.length} warning(s)
                      </span>
                    ) : null}
                  </div>
                  <ul className="mt-2 space-y-1 text-xs">
                    {readiness.items.map((i) => (
                      <li key={i.key} className="flex gap-2">
                        <span className={i.done ? "text-emerald-600" : "text-muted-foreground"}>
                          {i.done ? "✓" : i.severity === "BLOCKER" ? "✗" : "!"}
                        </span>
                        <span>
                          <span className={i.done ? "text-muted-foreground" : "font-medium"}>
                            {i.label}
                          </span>
                          {i.manual ? (
                            <span className="text-muted-foreground"> · by hand</span>
                          ) : null}
                          <span className="text-muted-foreground"> — {i.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Pilot cockpit</CardTitle>
              <CardDescription>
                {rows.length} salon(s) · {rows.filter((r) => r.health === "AT_RISK").length} at risk
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Salon</TableHead>
                    <TableHead>Onboarding</TableHead>
                    <TableHead>Ready</TableHead>
                    <TableHead className="text-right">Approved</TableHead>
                    <TableHead className="text-right">Published</TableHead>
                    <TableHead className="text-right">Clicks</TableHead>
                    <TableHead className="text-right">Leads</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                    <TableHead className="text-right">Premium s</TableHead>
                    <TableHead className="text-right">COGS</TableHead>
                    <TableHead>Health</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.brandId}>
                      <TableCell>
                        <Link href={`/app/b/${r.brandId}`} className="font-medium hover:underline">
                          {r.brandName}
                        </Link>
                        <div className="text-muted-foreground text-xs">
                          {r.city} · joined {formatDate(r.joinedAt)} · {formatInr(r.priceInr)}/mo
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            r.onboardingState === "PILOT_ACTIVE"
                              ? "success"
                              : r.onboardingState === "NOT_READY"
                                ? "destructive"
                                : "warning"
                          }
                        >
                          {labelize(r.onboardingState)}
                        </Badge>
                        <div className="text-muted-foreground mt-0.5 text-xs">
                          {r.onboardingCompleted}/{r.onboardingRequiredTotal}
                          {r.manualOnboardingSteps > 0
                            ? ` · ${r.manualOnboardingSteps} manual`
                            : ""}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div
                          className={r.whatsappConfigured ? "text-emerald-600" : "text-destructive"}
                        >
                          WhatsApp
                        </div>
                        <div
                          className={r.assetsReady ? "text-emerald-600" : "text-muted-foreground"}
                        >
                          Assets
                        </div>
                        <div
                          className={r.trendsReady ? "text-emerald-600" : "text-muted-foreground"}
                        >
                          Trends
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{r.contentApproved}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.contentPublished}
                        {r.contentExported > 0 ? (
                          <div className="text-muted-foreground text-xs">
                            {r.contentExported} export
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{r.trackedClicks}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.leads}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.paidBookings}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInr(r.attributedRevenueInr, { compact: true })}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.premiumSecondsUsed}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInr(r.cogsInr)}
                      </TableCell>
                      <TableCell>
                        <HealthBadge health={r.health} reason={r.healthReason} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Pilot success hypotheses</CardTitle>
              <CardDescription>
                BRD §14 targets. A blank value means the measurement window has not closed yet.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <KpiGrid items={kpis.hypotheses} />
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            {FUNNEL_STAGES.map((stage) => (
              <Card key={stage.key}>
                <CardHeader>
                  <CardTitle className="text-sm">{stage.label}</CardTitle>
                </CardHeader>
                <CardContent>
                  <KpiGrid items={kpis.funnel[stage.key]} compact />
                </CardContent>
              </Card>
            ))}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Economics</CardTitle>
                <CardDescription>
                  Operator labour is not modelled — see support intensity.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <KpiGrid items={kpis.economics} compact />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Retention</CardTitle>
              </CardHeader>
              <CardContent>
                <KpiGrid items={kpis.retention} compact />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Operator effort</CardTitle>
                <CardDescription>
                  If most content needs an operator, the SaaS is not scalable yet.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {support.total === 0 ? (
                  <p className="text-muted-foreground">No content produced yet.</p>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span>Operator-touched share</span>
                      <b>
                        {support.operatorTouchedRate === null
                          ? "—"
                          : `${Math.round(support.operatorTouchedRate * 100)}%`}
                      </b>
                    </div>
                    {support.breakdown.map((b) => (
                      <div key={b.level} className="flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          {SUPPORT_INTENSITY_LABELS[b.level as SupportIntensity]}
                        </span>
                        <span>
                          {b.count} ({Math.round(b.share * 100)}%)
                        </span>
                      </div>
                    ))}
                  </>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Creative quality</CardTitle>
                <CardDescription>Owner verdicts on finished creatives.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {quality.rated === 0 ? (
                  <p className="text-muted-foreground">No creatives rated yet.</p>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span>Use as is</span>
                      <b>
                        {quality.useAsIsRate === null
                          ? "—"
                          : `${Math.round(quality.useAsIsRate * 100)}%`}
                      </b>
                    </div>
                    {quality.breakdown.map((b) => (
                      <div key={b.verdict} className="flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          {CREATIVE_VERDICT_LABELS[b.verdict as CreativeVerdict]}
                        </span>
                        <span>{b.count}</span>
                      </div>
                    ))}
                    {quality.topReasons.length ? (
                      <div className="text-muted-foreground pt-1 text-xs">
                        Top reasons:{" "}
                        {quality.topReasons
                          .slice(0, 3)
                          .map((r) => labelize(r.reason))
                          .join(", ")}
                      </div>
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
