import Link from "next/link";
import { IndianRupee } from "lucide-react";
import { getRevenueAttribution, listLeads, authorizeBrand } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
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
import { EmptyState } from "@/components/app/empty-state";
import { formatDateTime, formatInr, labelize } from "@/lib/format";
import { revenueClaim } from "@growthos/analytics";
import { ProvenanceBadge } from "@/components/app/provenance-badge";
import { RevenueActions } from "./actions";
import { Badge } from "@/components/ui/badge";
import { can } from "@growthos/shared";

export const metadata = { title: "Revenue attribution" };

export default async function RevenuePage({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "revenue:read");
  const [rev, leads] = await Promise.all([
    getRevenueAttribution(user.id, brandId),
    listLeads(user.id, brandId),
  ]);
  const canManage = can(ctx.role, "revenue:manage");
  return (
    <div>
      <PageHeader
        title="Revenue & attribution"
        description="Which content actually generated rupees. Last-touch by default; first-touch shown alongside. Multi-touch (linear) is architected for V1.1."
        actions={
          canManage ? (
            <RevenueActions
              brandId={brandId}
              leads={leads.map((l) => ({ id: l.id, name: l.name, status: l.status }))}
              webhookSecretHint={process.env.WEBHOOK_SHARED_SECRET ? "configured" : "unset"}
            />
          ) : null
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard
          label="Attributed revenue (90d)"
          value={formatInr(rev.total - rev.unattributed, { compact: true })}
          tone="success"
          hint={revenueClaim(formatInr(rev.total - rev.unattributed, { compact: true }), {
            sampleSize: rev.byContent.length,
            conversions: rev.events.length,
            model: "LAST_TOUCH",
          })}
        />
        <StatCard
          label="Unattributed"
          value={formatInr(rev.unattributed, { compact: true })}
          hint="Revenue with no content touch"
        />
        <StatCard label="Revenue events" value={rev.events.length} />
        <StatCard
          label="Sources"
          value={
            rev.bySource
              .map((s) => `${labelize(s.source)} ${formatInr(s.amount, { compact: true })}`)
              .join(" · ") || "—"
          }
          className="[&>div:nth-child(2)]:text-sm"
        />
      </div>
      {rev.events.length === 0 ? (
        <EmptyState
          icon={<IndianRupee />}
          title="No revenue yet"
          description="Record revenue manually, or send order.paid / payment.captured webhooks from Razorpay, Shopify or WooCommerce with the tracking code."
        />
      ) : (
        <div className="grid gap-6 *:min-w-0 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Revenue by content</CardTitle>
              <CardDescription>Last-touch attribution</CardDescription>
            </CardHeader>
            <CardContent>
              <Table layout="cards">
                <TableHeader>
                  <TableRow>
                    <TableHead>Content</TableHead>
                    <TableHead>Format</TableHead>
                    <TableHead className="text-right">Events</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                    <TableHead className="text-right">1st / last touch conv.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rev.byContent.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <Link
                          href={`/app/b/${brandId}/studio/${c.id}`}
                          className="font-medium hover:underline"
                        >
                          {c.title}
                        </Link>
                        <div className="text-muted-foreground text-xs">{labelize(c.language)}</div>
                      </TableCell>
                      <TableCell data-label="Format">{labelize(c.format)}</TableCell>
                      <TableCell data-label="Events" className="text-right">
                        {c.events}
                      </TableCell>
                      <TableCell
                        data-label="Revenue"
                        className="text-right font-semibold tabular-nums"
                      >
                        {formatInr(c.revenue)}
                      </TableCell>
                      <TableCell
                        data-label="1st / last touch"
                        className="text-right text-xs tabular-nums"
                      >
                        {rev.models.firstTouch.find((f) => f.contentItemId === c.id)?.conversions ??
                          0}{" "}
                        /{" "}
                        {rev.models.lastTouch.find((f) => f.contentItemId === c.id)?.conversions ??
                          0}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recent revenue events</CardTitle>
            </CardHeader>
            <CardContent>
              <Table layout="cards">
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Lead</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Content</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rev.events.slice(0, 20).map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="text-muted-foreground text-xs">
                        {formatDateTime(e.occurredAt, ctx.brand.timezone)}
                      </TableCell>
                      <TableCell>{e.lead?.name ?? "—"}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge variant="outline">{labelize(e.source)}</Badge>
                          <ProvenanceBadge
                            sourceClass={e.sourceClass}
                            verification={e.verificationStatus}
                            compact
                          />
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[160px] truncate text-xs">
                        {e.contentItem?.title ?? (
                          <span className="text-muted-foreground">unattributed</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatInr(Number(e.amount))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
