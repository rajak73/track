"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BadgeCheck, IndianRupee } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/fetcher";
import { PAYMENT_METHODS } from "@growthos/shared";

export interface LeadConversion {
  id: string;
  occurredAt: string;
  /** Set once money has actually been recorded against this conversion. */
  paidAmount: number | null;
}

/**
 * The one action this lead needs next (§23/§24/§25).
 *
 * The leads list used to offer nothing per row: to record a booking the owner scrolled to the top
 * of the page and retyped the name and phone of the customer whose row she was looking at, which
 * quietly created a second copy of that customer. And a booking saved without payment was a dead
 * end — `markConversionPaid` existed in the backend with no caller anywhere, so "mark it paid on
 * Saturday", the most ordinary thing a salon does, was impossible.
 */
export function LeadNextAction({
  brandId,
  leadId,
  leadName,
  conversions,
  conversionLabel,
  canManage,
}: {
  brandId: string;
  leadId: string;
  leadName: string;
  conversions: LeadConversion[];
  /** "Booking" for a salon, "Order" for a restaurant — from the vertical registry. */
  conversionLabel: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<string>("UPI");
  const [reference, setReference] = useState("");

  const unpaid = conversions.find((c) => c.paidAmount === null);
  const paidTotal = conversions.reduce((a, c) => a + (c.paidAmount ?? 0), 0);
  const hasPaid = conversions.some((c) => c.paidAmount !== null);

  // Money still owed outranks money already collected. A repeat customer normally has both, and
  // showing only the green "Paid" badge left her outstanding booking with no way to settle it.
  if (!unpaid)
    return hasPaid ? (
      <Badge variant="success" data-testid={`lead-paid-${leadId}`}>
        Paid ₹{paidTotal.toLocaleString("en-IN")}
      </Badge>
    ) : (
      // No conversion yet — nothing to chase on this row.
      <span className="text-muted-foreground text-xs" data-testid={`lead-no-conversion-${leadId}`}>
        <BadgeCheck className="mr-1 inline size-3" />
        No {conversionLabel.toLowerCase()} yet
      </span>
    );

  if (!canManage) return <Badge variant="warning">Payment pending</Badge>;

  // Booked but not yet paid: the whole point of this component.
  return (
    <>
      {hasPaid ? (
        <Badge variant="success" className="mr-2" data-testid={`lead-paid-${leadId}`}>
          Paid ₹{paidTotal.toLocaleString("en-IN")}
        </Badge>
      ) : null}
      <Button
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
        data-testid={`mark-paid-${leadId}`}
      >
        <IndianRupee /> Mark paid
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record payment from {leadName}</DialogTitle>
            <DialogDescription>
              This {conversionLabel.toLowerCase()} is saved but not yet paid. Record the money when
              you collect it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`amount-${leadId}`}>Amount collected (₹)</Label>
              <Input
                id={`amount-${leadId}`}
                // A phone keyboard should open on digits, not letters.
                inputMode="decimal"
                type="number"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="2500"
                data-testid="paid-amount"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`method-${leadId}`}>How did they pay?</Label>
              <Select
                id={`method-${leadId}`}
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                data-testid="paid-method"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m === "UPI" ? "UPI" : m.charAt(0) + m.slice(1).toLowerCase()}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`ref-${leadId}`}>Reference (optional)</Label>
              <Input
                id={`ref-${leadId}`}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="UPI reference or bill number"
              />
            </div>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={busy}
              disabled={!(Number(amount) > 0)}
              data-testid="confirm-paid"
              onClick={async () => {
                setBusy(true);
                try {
                  await api(`/api/brands/${brandId}/conversions/${unpaid.id}/paid`, {
                    method: "POST",
                    json: {
                      amount: Number(amount),
                      paymentMethod: method,
                      paymentReference: reference || undefined,
                    },
                  });
                  // Refresh before closing: closing first re-renders this subtree and the
                  // refresh can lose the race, leaving the row looking unpaid.
                  router.refresh();
                  setOpen(false);
                  toast.success(`Payment recorded for ${leadName}`);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Could not record the payment");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Record payment
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
