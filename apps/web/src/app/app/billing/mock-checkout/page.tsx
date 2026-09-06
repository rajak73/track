import { redirect } from "next/navigation";
import { prisma } from "@growthos/db";
import { requireUser } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { formatInr, labelize } from "@/lib/format";
import { MockPayButton } from "./pay";

export const metadata = { title: "Mock checkout" };

export default async function MockCheckout({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  await requireUser();
  const { order } = await searchParams;
  const po = order
    ? await prisma.paymentOrder.findFirst({ where: { OR: [{ externalId: order }, { id: order }] } })
    : null;
  if (!po) redirect("/app/billing");
  return (
    <div className="mx-auto max-w-md">
      <Card className="p-6">
        <div className="text-xs font-semibold uppercase tracking-wider text-amber-600">
          Mock checkout · no real payment
        </div>
        <h1 className="mt-2 text-xl font-semibold">
          {labelize(po.kind)}: {po.itemKey}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Amount {formatInr(po.amountInr)}. With Razorpay keys configured this page is replaced by
          Razorpay Checkout and fulfilment happens via signed webhook.
        </p>
        <div className="mt-5">
          {po.status === "PAID" ? (
            <p className="text-sm text-emerald-600">Already paid.</p>
          ) : (
            <MockPayButton orderId={po.id} />
          )}
        </div>
      </Card>
    </div>
  );
}
