import { getBillingOverview, getCreditLedger } from "@growthos/core";
import { requireUser, getWorkspaceContext } from "@/lib/session";
import { redirect } from "next/navigation";
import Script from "next/script";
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
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatInr, labelize } from "@/lib/format";
import { PlanCard, PackButton } from "./actions";
import { can } from "@growthos/shared";

export const metadata = { title: "Billing & credits" };

export default async function BillingPage() {
  const user = await requireUser();
  const { orgs } = await getWorkspaceContext(user.id);
  const org = orgs[0];
  if (!org) redirect("/onboarding");
  const [b, ledger] = await Promise.all([
    getBillingOverview(user.id, org.id),
    getCreditLedger(org.id, 40),
  ]);
  const canBill = can(org.role, "org:billing");
  const canPay = canBill && b.provider !== "UNCONFIGURED";
  return (
    <div>
      {b.provider === "RAZORPAY" ? (
        <Script src="https://checkout.razorpay.com/v1/checkout.js" />
      ) : null}
      <PageHeader
        title="Billing & credits"
        description={`Platform subscription + generation credits. 1 credit ≈ ₹5. Provider: ${b.provider === "RAZORPAY" ? "Razorpay" : b.provider === "UNCONFIGURED" ? "not configured, so paid checkout is unavailable" : "Mock checkout (Razorpay keys not set)"}.`}
      />
      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard
          label="Current plan"
          value={b.plan.name}
          hint={`${formatInr(b.plan.priceInrMonthly)}/month · ${b.plan.priceInrMonthly ? "paid until" : "renews"} ${formatDateTime(b.subscription?.currentPeriodEnd)}`}
        />
        <StatCard
          label="Credit balance"
          value={b.balance.toLocaleString("en-IN")}
          tone="primary"
          hint={`${b.plan.creditsPerMonth} granted monthly`}
        />
        <StatCard
          label="Consumed (30d)"
          value={b.consumedLast30Days}
          hint={`≈ ${formatInr(b.consumedLast30Days * 5)}`}
        />
        <StatCard
          label="Premium footage"
          value={`${b.premiumBudget.remainingSeconds}s left`}
          hint={`${b.premiumBudget.usedSeconds}s used of ${b.premiumBudget.planSeconds + b.premiumBudget.purchasedSeconds}s this period · a 30s Reel normally uses 3–7s`}
          tone={b.premiumBudget.remainingSeconds <= 0 ? "warning" : "default"}
        />
      </div>
      <h2 className="mb-3 mt-8 text-lg font-semibold">Plans</h2>
      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
        {b.plans.map((p) => (
          <PlanCard
            key={p.key}
            plan={p}
            current={p.key === b.plan.key}
            orgId={org.id}
            canBill={p.priceInrMonthly === 0 ? canBill : canPay}
          />
        ))}
      </div>
      <h2 className="mb-3 mt-8 text-lg font-semibold">Credit packs</h2>
      <div className="flex flex-wrap gap-3">
        {b.packs.map((p) => (
          <PackButton key={p.key} pack={p} orgId={org.id} canBill={canPay} />
        ))}
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Credit ledger</CardTitle>
            <CardDescription>
              Every grant, purchase, consumption, refund and adjustment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Δ</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledger.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-muted-foreground text-xs">
                      {formatDateTime(e.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={e.delta < 0 ? "muted" : "success"}>
                        {labelize(e.reason)}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate text-xs">
                      {e.description}
                    </TableCell>
                    <TableCell
                      className={`text-right tabular-nums ${e.delta < 0 ? "text-destructive" : "text-emerald-600"}`}
                    >
                      {e.delta > 0 ? "+" : ""}
                      {e.delta}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{e.balanceAfter}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Orders</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {b.orders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-muted-foreground text-center">
                      No orders
                    </TableCell>
                  </TableRow>
                ) : (
                  b.orders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="text-xs">
                        {formatDateTime(o.createdAt)}
                        <div className="text-muted-foreground">{o.provider}</div>
                      </TableCell>
                      <TableCell>
                        {labelize(o.kind)} · {o.itemKey}
                      </TableCell>
                      <TableCell>
                        <Badge variant={o.status === "PAID" ? "success" : "warning"}>
                          {o.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">{formatInr(o.amountInr)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
