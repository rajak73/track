"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check } from "lucide-react";
import type { PlanDefinition } from "@growthos/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/fetcher";
import { formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";

declare global {
  interface Window {
    /** Razorpay Checkout, loaded by the billing page when Razorpay is the provider. */
    Razorpay?: new (options: object) => { open(): void };
  }
}

async function checkout(
  orgId: string,
  kind: "PLAN" | "CREDIT_PACK",
  itemKey: string,
  router: ReturnType<typeof useRouter>,
) {
  const r = await api<{
    free: boolean;
    checkoutUrl: string | null;
    keyId?: string | null;
    externalOrderId?: string;
    order: { amountInr: number };
  }>(`/api/organizations/${orgId}/billing/checkout`, { method: "POST", json: { kind, itemKey } });
  if (r.free) {
    toast.success("Plan updated");
    router.refresh();
    return;
  }
  if (r.checkoutUrl) return router.push(r.checkoutUrl);
  if (!r.keyId || !window.Razorpay)
    throw new Error("Payment could not start. Refresh the page and try again.");
  new window.Razorpay({
    key: r.keyId,
    order_id: r.externalOrderId,
    amount: r.order.amountInr * 100,
    currency: "INR",
    name: "GrowthOS",
    handler: (payment: object) =>
      api("/api/billing/confirm", { method: "POST", json: payment })
        .then(() => toast.success("Payment received"))
        // The signed webhook fulfils the order anyway; only the instant update is lost.
        .catch(() =>
          toast.success("Payment received", { description: "Your plan updates shortly." }),
        )
        .finally(() => router.refresh()),
  }).open();
}

export function PlanCard({
  plan,
  current,
  orgId,
  canBill,
}: {
  plan: PlanDefinition;
  current: boolean;
  orgId: string;
  canBill: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Card className={cn("flex flex-col p-4", current && "border-primary ring-primary/30 ring-1")}>
      <div className="text-sm font-semibold">{plan.name}</div>
      <div className="mt-1 text-2xl font-semibold">
        {plan.priceInrMonthly === 0 ? "Free" : formatInr(plan.priceInrMonthly)}
        <span className="text-muted-foreground text-xs font-normal">/mo</span>
      </div>
      <div className="text-muted-foreground text-xs">
        {plan.creditsPerMonth} credits · {plan.maxBrands} brand{plan.maxBrands > 1 ? "s" : ""}
      </div>
      <ul className="mt-3 space-y-1 text-xs">
        {plan.features.map((f) => (
          <li key={f} className="flex gap-1.5">
            <Check className="mt-0.5 size-3 shrink-0 text-emerald-600" />
            {f}
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-4">
        {current ? (
          <Button variant="outline" className="w-full" disabled>
            Current plan
          </Button>
        ) : (
          <Button
            className="w-full"
            disabled={!canBill}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await checkout(orgId, "PLAN", plan.key, router);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Failed");
              } finally {
                setBusy(false);
              }
            }}
            data-testid={`plan-${plan.key}`}
          >
            Choose {plan.name}
          </Button>
        )}
      </div>
    </Card>
  );
}

export function PackButton({
  pack,
  orgId,
  canBill,
}: {
  pack: { key: string; credits: number; premiumSeconds: number; priceInr: number };
  orgId: string;
  canBill: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="outline"
      disabled={!canBill}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await checkout(orgId, "CREDIT_PACK", pack.key, router);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Failed");
        } finally {
          setBusy(false);
        }
      }}
      data-testid={`pack-${pack.key}`}
    >
      {pack.credits} credits + {pack.premiumSeconds}s premium · {formatInr(pack.priceInr)}
    </Button>
  );
}
