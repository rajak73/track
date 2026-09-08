import Link from "next/link";
import { UsersRound } from "lucide-react";
import { getBusinessProfile, listLeads, authorizeBrand } from "@growthos/core";
import { LEAD_STATUSES, can, type LeadStatus } from "@growthos/shared";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { StatCard } from "@/components/app/stat-card";
import { EmptyState } from "@/components/app/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, formatInr, labelize } from "@/lib/format";
import { LeadActions, LeadStatusSelect, LeadFilters, LeadErasure } from "./actions";
import { ConversionFlow } from "./conversion-flow";
import { LeadNextAction } from "./lead-next-action";
import { verticalLabels } from "@/lib/vertical";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Customers" };

export default async function LeadsPage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const sp = await searchParams;
  const ctx = await authorizeBrand(user.id, brandId, "lead:read");
  const status = LEAD_STATUSES.includes(sp.status as LeadStatus)
    ? (sp.status as LeadStatus)
    : undefined;
  const leads = await listLeads(user.id, brandId, { status });
  const profile = await getBusinessProfile(brandId);
  const labels = verticalLabels(profile.vertical.key);
  const all = status ? await listLeads(user.id, brandId) : leads;
  const converted = all.filter((l) => l.status === "CONVERTED").length;
  const canManage = can(ctx.role, "lead:manage");
  return (
    <div>
      <PageHeader
        title="Customers"
        description="Every lead carries its attribution touches — first touch, last touch and the tracking link that brought it in."
        actions={
          canManage ? (
            <>
              <ConversionFlow
                brandId={brandId}
                offerings={profile.offerings.map((o) => ({
                  name: o.name,
                  priceMin: o.priceMin,
                  priceMax: o.priceMax,
                }))}
                labels={labels}
              />
              <LeadActions brandId={brandId} />
            </>
          ) : null
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard label="Total leads" value={all.length} />
        <StatCard
          label="Qualified"
          value={all.filter((l) => l.status === "QUALIFIED" || l.status === "CONVERTED").length}
        />
        <StatCard
          label="Converted"
          value={converted}
          hint={
            all.length ? `${Math.round((converted / all.length) * 100)}% conversion` : undefined
          }
          tone="success"
        />
        <StatCard
          label="Attributed to content"
          value={all.filter((l) => l.lastTouchContentId).length}
          hint="Leads with at least one content touch"
        />
      </div>
      <LeadFilters brandId={brandId} current={sp.status} />
      {leads.length === 0 ? (
        <EmptyState
          icon={<UsersRound />}
          title="No leads yet"
          description={`Leads arrive via tracking links, ${labels.destinationLabel} clicks, lead-form webhooks, or manual entry.`}
        />
      ) : (
        <Card>
          <CardContent className="pt-2">
            <Table layout="cards">
              <TableHeader>
                <TableRow>
                  <TableHead>Lead</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>First touch</TableHead>
                  <TableHead>Last touch</TableHead>
                  <TableHead>Next step</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="w-10" aria-label="Actions" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {leads.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <div className="font-medium">{l.name}</div>
                      <div className="text-muted-foreground text-xs">
                        {l.phone ?? l.email ?? "—"}
                      </div>
                    </TableCell>
                    <TableCell data-label="Source">
                      <Badge variant="outline">{labelize(l.source)}</Badge>
                    </TableCell>
                    <TableCell data-label="Status">
                      {canManage ? (
                        <LeadStatusSelect brandId={brandId} leadId={l.id} status={l.status} />
                      ) : (
                        labelize(l.status)
                      )}
                    </TableCell>
                    <TableCell
                      data-label="First touch"
                      className="text-xs md:max-w-[160px] md:truncate"
                    >
                      {l.firstTouchContent ? (
                        <Link
                          href={`/app/b/${brandId}/studio/${l.firstTouchContent.id}`}
                          className="hover:underline"
                        >
                          {l.firstTouchContent.title}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell
                      data-label="Last touch"
                      className="text-xs md:max-w-[160px] md:truncate"
                    >
                      {l.lastTouchContent ? (
                        <Link
                          href={`/app/b/${brandId}/studio/${l.lastTouchContent.id}`}
                          className="hover:underline"
                        >
                          {l.lastTouchContent.title}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell data-label="Next step">
                      <LeadNextAction
                        brandId={brandId}
                        leadId={l.id}
                        leadName={l.name ?? "this customer"}
                        conversionLabel={labels.conversionSingular}
                        canManage={canManage}
                        conversions={l.conversions.map((c) => ({
                          id: c.id,
                          occurredAt: c.occurredAt.toISOString(),
                          paidAmount:
                            l.revenueEvents
                              .filter((r) => r.conversionId === c.id)
                              .reduce((a, r) => a + Number(r.amount), 0) || null,
                        }))}
                      />
                    </TableCell>
                    <TableCell data-label="Revenue" className="text-right tabular-nums">
                      {formatInr(l.revenueEvents.reduce((a, r) => a + Number(r.amount), 0))}
                    </TableCell>
                    <TableCell data-label="Added" className="text-muted-foreground text-xs">
                      {formatDateTime(l.createdAt, ctx.brand.timezone)}
                    </TableCell>
                    <TableCell>
                      {canManage ? (
                        <LeadErasure brandId={brandId} leadId={l.id} name={l.name} />
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
