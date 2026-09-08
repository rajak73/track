import {
  getAdminOverview,
  aiStatus,
  getProviderHealth,
  summarizeProviders,
  evaluateAlerts,
  PROVIDER_STATE_LABELS,
} from "@growthos/core";
import { jobDriver } from "@growthos/jobs";
import { requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatInr, labelize, timeAgo } from "@/lib/format";
import { FlagToggle, IssueResetLink, JobActions } from "./actions";

export const metadata = { title: "Admin" };

export default async function AdminPage() {
  const user = await requireUser();
  const a = await getAdminOverview(user.id);
  const ai = aiStatus();
  const providers = getProviderHealth();
  const alerts = await evaluateAlerts();
  const providerSummary = summarizeProviders(providers);
  const stateVariant: Record<string, "success" | "warning" | "destructive" | "muted"> = {
    LIVE: "success",
    SANDBOX: "warning",
    MOCK: "muted",
    DEGRADED: "warning",
    ERROR: "destructive",
    BLOCKED_EXTERNAL: "destructive",
    NOT_CONFIGURED: "muted",
  };
  return (
    <div>
      <PageHeader
        eyebrow="Internal"
        title="Admin"
        description={`Job driver: ${jobDriver()} · AI mode: ${ai.mode} (${ai.llm}) · super-admin only.`}
      />
      {alerts.length ? (
        <Card className="mb-5 border-amber-300/60">
          <CardHeader>
            <CardTitle>Operational alerts</CardTitle>
            <CardDescription>
              Conditions worth acting on right now. Nothing here is inferred — each one is computed
              from stored rows.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {alerts.map((a) => (
              <div key={a.key} className="flex gap-3 rounded-lg border p-3 text-sm">
                <Badge variant={a.severity === "CRITICAL" ? "destructive" : "warning"}>
                  {a.severity}
                </Badge>
                <div>
                  <div className="font-medium">{a.title}</div>
                  <div className="text-muted-foreground text-xs">{a.detail}</div>
                  <div className="mt-1 text-xs">
                    <span className="font-medium">Do:</span> {a.action}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
      <Card className="mb-5">
        <CardHeader>
          <CardTitle>Provider health</CardTitle>
          <CardDescription>
            {providerSummary.live} live · {providerSummary.sandbox} sandbox · {providerSummary.mock}{" "}
            mock · {providerSummary.blocked} blocked externally.
            {providerSummary.allAiMocked
              ? " Every AI capability is mocked, so AI cost is ₹0 by construction."
              : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Capability</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Serving</TableHead>
                <TableHead>What it means</TableHead>
                <TableHead>Unblocked by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {providers.map((p) => (
                <TableRow key={p.key}>
                  <TableCell className="font-medium">{p.label}</TableCell>
                  <TableCell>
                    <Badge
                      variant={stateVariant[p.state] ?? "muted"}
                      data-testid={`provider-${p.key}`}
                    >
                      {PROVIDER_STATE_LABELS[p.state]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">{p.activeProvider}</TableCell>
                  <TableCell className="text-muted-foreground max-w-[380px] text-xs">
                    {p.detail}
                  </TableCell>
                  <TableCell className="text-muted-foreground font-mono text-[11px]">
                    {p.needsExternalApproval ? "external approval" : p.requires.join(", ") || "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Organizations"
          value={a.totals.organizations}
          hint={`${a.totals.users} users · ${a.totals.brands} brands`}
        />
        <StatCard label="Active trends" value={a.totals.trends} />
        <StatCard
          label="AI generations (30d)"
          value={a.totals.generations}
          hint={`${a.totals.creditsConsumed} credits`}
        />
        <StatCard
          label="AI cost (30d)"
          value={`$${a.totals.aiCostUsd}`}
          hint={`≈ ${formatInr(a.totals.aiCostInr)}`}
        />
        <StatCard
          label="Revenue (30d)"
          value={formatInr(a.totals.revenueInr, { compact: true })}
          tone="success"
          hint={`Gross margin ≈ ${formatInr(a.totals.grossMarginInr, { compact: true })}`}
        />
        <StatCard
          label="Failed jobs"
          value={a.totals.failedJobs}
          tone={a.totals.failedJobs ? "warning" : "default"}
        />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Organizations</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Org</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Brands</TableHead>
                  <TableHead>Members</TableHead>
                  <TableHead className="text-right">Credits</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {a.organizations.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <div className="font-medium">{o.name}</div>
                      <div className="text-muted-foreground text-xs">
                        {o.type}
                        {o.isDemo ? " · demo" : ""}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{o.subscription?.plan ?? "FREE"}</Badge>
                    </TableCell>
                    <TableCell>{o._count.brands}</TableCell>
                    <TableCell>{o._count.members}</TableCell>
                    <TableCell className="text-right tabular-nums">{o.balance}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Cost by provider / model (30d)</CardTitle>
            <CardDescription>Provider usage feeds gross-margin tracking.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Provider</TableHead>
                  <TableHead className="text-right">Calls</TableHead>
                  <TableHead className="text-right">Credits</TableHead>
                  <TableHead className="text-right">USD</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {a.costByProvider.map((p) => (
                  <TableRow key={p.provider}>
                    <TableCell>{p.provider}</TableCell>
                    <TableCell className="text-right">{p._count}</TableCell>
                    <TableCell className="text-right">{p._sum.credits ?? 0}</TableCell>
                    <TableCell className="text-right">
                      ${(p._sum.costUsd ?? 0).toFixed(4)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Model</TableHead>
                  <TableHead>Kind</TableHead>
                  <TableHead className="text-right">Calls</TableHead>
                  <TableHead className="text-right">Avg ms</TableHead>
                  <TableHead className="text-right">USD</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {a.costByModel.map((m) => (
                  <TableRow key={`${m.model}-${m.kind}`}>
                    <TableCell className="text-xs">{m.model}</TableCell>
                    <TableCell className="text-xs">{m.kind}</TableCell>
                    <TableCell className="text-right">{m._count}</TableCell>
                    <TableCell className="text-right">
                      {Math.round(m._avg.latencyMs ?? 0)}
                    </TableCell>
                    <TableCell className="text-right">
                      ${(m._sum.costUsd ?? 0).toFixed(4)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Cost by brand (30d)</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Brand</TableHead>
                  <TableHead className="text-right">Generations</TableHead>
                  <TableHead className="text-right">Credits</TableHead>
                  <TableHead className="text-right">USD</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {a.costByBrand.map((b) => (
                  <TableRow key={b.brandId}>
                    <TableCell>
                      {b.brand?.name ?? b.brandId}
                      <div className="text-muted-foreground text-xs">
                        {b.brand?.organization.name}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">{b._count}</TableCell>
                    <TableCell className="text-right">{b._sum.credits ?? 0}</TableCell>
                    <TableCell className="text-right">
                      ${(b._sum.costUsd ?? 0).toFixed(4)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Trend ingestion & publishing</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {a.publications.map((p) => (
                <Badge key={p.status} variant="outline">
                  {labelize(p.status)}: {p._count}
                </Badge>
              ))}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Provider</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Found / new</TableHead>
                  <TableHead>When</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {a.ingestion.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{r.provider}</TableCell>
                    <TableCell>
                      <StatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      {r.itemsFound} / {r.itemsNew}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {timeAgo(r.startedAt)}
                      {r.error ? <div className="text-destructive">{r.error}</div> : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Jobs</CardTitle>
            <CardDescription>
              Generation, publishing, ingestion and analytics jobs with attempts and errors.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Brand</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Attempts</TableHead>
                  <TableHead>Driver</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {a.jobs.map((j) => (
                  <TableRow key={j.id}>
                    <TableCell className="text-xs font-medium">{labelize(j.type)}</TableCell>
                    <TableCell className="text-xs">{j.brand?.name ?? "—"}</TableCell>
                    <TableCell>
                      <StatusBadge status={j.status} />
                    </TableCell>
                    <TableCell className="text-xs">
                      {j.attempts}/{j.maxAttempts}
                    </TableCell>
                    <TableCell className="text-xs">{j.driver}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {formatDateTime(j.createdAt)}
                    </TableCell>
                    <TableCell
                      className="text-destructive max-w-[240px] truncate text-xs"
                      title={j.error ?? ""}
                    >
                      {j.error}
                    </TableCell>
                    <TableCell>
                      <JobActions jobId={j.id} status={j.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Customer account recovery</CardTitle>
            <CardDescription>
              For a customer who cannot receive a reset email. Issues a single-use link valid for
              one hour, recorded against you in the audit log. It hands over a link, never a
              password — you should not know hers.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <IssueResetLink />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Feature flags</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {a.featureFlags.map((f) => (
              <div key={f.key} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <div className="text-sm font-medium">{f.key}</div>
                  <div className="text-muted-foreground text-xs">{f.description}</div>
                </div>
                <FlagToggle flagKey={f.key} enabled={f.enabled} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
