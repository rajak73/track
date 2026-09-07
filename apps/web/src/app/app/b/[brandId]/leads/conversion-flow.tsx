"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarCheck, IndianRupee, Search, Sparkles } from "lucide-react";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@growthos/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/fetcher";
import { cn } from "@/lib/utils";
import type { VerticalLabels } from "@/lib/vertical";

interface ClickMatch {
  reference: string;
  contentItemId: string | null;
  contentTitle: string | null;
  occurredAt: string;
}

export interface FlowOffering {
  name: string;
  priceMin: number | null;
  priceMax: number | null;
}

function priceRange(o: FlowOffering): string {
  const fmt = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  if (o.priceMin === null) return "—";
  return o.priceMax && o.priceMax > o.priceMin
    ? `${fmt(o.priceMin)} – ${fmt(o.priceMax)}`
    : fmt(o.priceMin);
}

/**
 * Mark converted → mark paid (BRD §13). Designed for a phone at the counter: large targets,
 * one column, and the reference lookup up front so the outcome attaches to the post that
 * actually brought the customer.
 *
 * Every label comes from the vertical, so a salon marks a booking and a restaurant an order
 * through exactly this component.
 */
export function ConversionFlow({
  brandId,
  offerings,
  labels,
}: {
  brandId: string;
  offerings: FlowOffering[];
  labels: VerticalLabels;
}) {
  const markLabel = labels.markLabel;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"BOOK" | "PAY">("BOOK");
  const [busy, setBusy] = useState(false);
  const [match, setMatch] = useState<ClickMatch | null>(null);
  const [looking, setLooking] = useState(false);
  const [f, setF] = useState({
    reference: "",
    customerName: "",
    phone: "",
    offeringName: offerings[0]?.name ?? "",
    scheduledFor: new Date().toISOString().slice(0, 10),
    amount: offerings[0]?.priceMin ? String(offerings[0].priceMin) : "",
    notes: "",
    paymentCollected: false,
    paymentMethod: "UPI",
    paymentReference: "",
  });

  function reset() {
    setStep("BOOK");
    setMatch(null);
    setF({
      ...f,
      reference: "",
      customerName: "",
      phone: "",
      notes: "",
      paymentReference: "",
      paymentCollected: false,
    });
  }

  async function lookup() {
    if (!f.reference.trim()) return;
    setLooking(true);
    try {
      const r = await api<{ found: boolean; click: ClickMatch | null }>(
        `/api/brands/${brandId}/bookings/lookup?reference=${encodeURIComponent(f.reference)}`,
      );
      setMatch(r.click);
      toast[r.found ? "success" : "warning"](
        r.found
          ? `Found the click from ${r.click?.contentTitle ?? "a tracked post"}`
          : `No click found for that reference — you can still save the ${labels.conversionSingular.toLowerCase()}`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Lookup failed");
    } finally {
      setLooking(false);
    }
  }

  function pickOffering(name: string) {
    const o = offerings.find((x) => x.name === name);
    setF((prev) => ({
      ...prev,
      offeringName: name,
      amount: o?.priceMin ? String(o.priceMin) : prev.amount,
    }));
  }

  async function save(withPayment: boolean) {
    setBusy(true);
    try {
      const r = await api<{ attributedContentId: string | null; revenueEventId: string | null }>(
        `/api/brands/${brandId}/bookings`,
        {
          method: "POST",
          json: {
            customerName: f.customerName,
            phone: f.phone || undefined,
            reference: f.reference || undefined,
            offeringName: f.offeringName,
            scheduledFor: new Date(f.scheduledFor).toISOString(),
            amount: Number(f.amount),
            paymentCollected: withPayment,
            paymentMethod: withPayment ? f.paymentMethod : undefined,
            paymentReference: withPayment && f.paymentReference ? f.paymentReference : undefined,
            note: f.notes || undefined,
          },
        },
      );
      toast.success(
        r.attributedContentId
          ? withPayment
            ? "Payment recorded and attributed to the post that brought this customer"
            : `${labels.conversionSingular} recorded and attributed. Mark it paid once money is collected.`
          : "Saved. No tracked click matched, so this stays unattributed.",
      );
      // Refresh before tearing the dialog down. Closing first re-renders this subtree, and the
      // refresh that follows can lose the race — leaving the owner looking at a list without the
      // booking she just saved, whose obvious next move is to record it a second time.
      router.refresh();
      setOpen(false);
      reset();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  const canSave = f.customerName.trim().length > 0 && f.offeringName && Number(f.amount) >= 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button size="lg" className="w-full sm:w-auto" data-testid="record-booking">
          <CalendarCheck /> {markLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{step === "BOOK" ? markLabel : "Mark paid"}</DialogTitle>
          <DialogDescription>
            {step === "BOOK"
              ? `Enter the reference the customer sent so this ${labels.conversionSingular.toLowerCase()} attaches to the right post.`
              : "Record what was actually collected. This is what turns into attributed revenue."}
          </DialogDescription>
        </DialogHeader>

        {step === "BOOK" ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cf-reference">{labels.conversionSingular} reference</Label>
              <div className="flex gap-2">
                <Input
                  id="cf-reference"
                  value={f.reference}
                  onChange={(e) => setF({ ...f, reference: e.target.value })}
                  placeholder="GOS-7K4M"
                  className="h-11 font-mono uppercase"
                  inputMode="text"
                  autoCapitalize="characters"
                  data-testid="booking-reference"
                />
                <Button
                  variant="outline"
                  className="h-11 shrink-0"
                  onClick={lookup}
                  loading={looking}
                  disabled={!f.reference.trim()}
                  data-testid="lookup-reference"
                >
                  <Search /> Find
                </Button>
              </div>
              {match ? (
                <p className="flex items-center gap-1 text-xs text-emerald-600">
                  <Sparkles className="size-3" /> Matched {match.contentTitle ?? "a tracked post"}
                </p>
              ) : (
                <p className="text-muted-foreground text-xs">
                  Ask the customer for the code in their {labels.destinationLabel} message. You can
                  skip this.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cf-customer-name">Customer name</Label>
              <Input
                id="cf-customer-name"
                value={f.customerName}
                onChange={(e) => setF({ ...f, customerName: e.target.value })}
                className="h-11"
                data-testid="booking-name"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cf-phone">Phone</Label>
                <Input
                  id="cf-phone"
                  value={f.phone}
                  onChange={(e) => setF({ ...f, phone: e.target.value })}
                  className="h-11"
                  inputMode="tel"
                  placeholder="98765 43210"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-date">{labels.conversionSingular} date</Label>
                <Input
                  id="cf-date"
                  type="date"
                  value={f.scheduledFor}
                  onChange={(e) => setF({ ...f, scheduledFor: e.target.value })}
                  className="h-11"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-offering">{labels.offeringSingular}</Label>
              {offerings.length ? (
                <Select
                  id="cf-offering"
                  value={f.offeringName}
                  onChange={(e) => pickOffering(e.target.value)}
                  className="h-11"
                  data-testid="offering-select"
                >
                  {offerings.map((o) => (
                    <option key={o.name} value={o.name}>
                      {o.name} · {priceRange(o)}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  // Shares the label's id with the Select above: only one of the two ever renders.
                  id="cf-offering"
                  value={f.offeringName}
                  onChange={(e) => setF({ ...f, offeringName: e.target.value })}
                  className="h-11"
                  placeholder={labels.offeringSingular}
                  data-testid="offering-name"
                />
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-amount">Expected value (₹)</Label>
              <Input
                id="cf-amount"
                type="number"
                min={0}
                inputMode="numeric"
                value={f.amount}
                onChange={(e) => setF({ ...f, amount: e.target.value })}
                className="h-11"
                data-testid="booking-amount"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-notes">Notes</Label>
              <Textarea
                id="cf-notes"
                rows={2}
                value={f.notes}
                onChange={(e) => setF({ ...f, notes: e.target.value })}
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                className="h-11 flex-1"
                onClick={() => save(false)}
                loading={busy}
                disabled={!canSave}
                data-testid="save-booking-only"
              >
                Save {labels.conversionSingular.toLowerCase()}
              </Button>
              <Button
                className="h-11 flex-1"
                onClick={() => setStep("PAY")}
                disabled={!canSave}
                data-testid="continue-to-payment"
              >
                <IndianRupee /> Already paid
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-muted rounded-lg p-3 text-sm">
              <div className="font-medium">{f.customerName}</div>
              <div className="text-muted-foreground text-xs">
                {f.offeringName} · ₹{Number(f.amount).toLocaleString("en-IN")}
                {match ? ` · ${match.reference}` : ""}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-paid-amount">Amount collected (₹)</Label>
              <Input
                id="cf-paid-amount"
                type="number"
                min={0}
                inputMode="numeric"
                value={f.amount}
                onChange={(e) => setF({ ...f, amount: e.target.value })}
                className="h-11 text-lg"
                data-testid="payment-amount"
              />
            </div>
            <div className="space-y-1.5">
              {/* A group of buttons, so it needs radio semantics: without aria-checked the only
                  signal that a method is selected is its colour, which a screen reader cannot
                  read and a colour-blind user may not see. */}
              <span id="cf-method-label" className="text-sm font-medium">
                Payment method
              </span>
              <div
                role="radiogroup"
                aria-labelledby="cf-method-label"
                className="grid grid-cols-3 gap-2"
              >
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={f.paymentMethod === m}
                    onClick={() => setF({ ...f, paymentMethod: m })}
                    className={cn(
                      "h-11 rounded-lg border text-sm font-medium",
                      f.paymentMethod === m
                        ? "border-primary bg-primary/10 text-primary"
                        : "hover:bg-accent",
                    )}
                    data-testid={`payment-method-${m}`}
                  >
                    {PAYMENT_METHOD_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-payment-ref">Payment reference (optional)</Label>
              <Input
                id="cf-payment-ref"
                value={f.paymentReference}
                onChange={(e) => setF({ ...f, paymentReference: e.target.value })}
                className="h-11"
                placeholder="UPI txn id"
              />
            </div>
            <p className="text-muted-foreground text-xs">
              Recorded as supplied by your team, with who entered it and when. It is never shown as
              verified payment-gateway data.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="ghost" className="h-11" onClick={() => setStep("BOOK")}>
                Back
              </Button>
              <Button
                className="h-11 flex-1"
                onClick={() => save(true)}
                loading={busy}
                disabled={!Number(f.amount)}
                data-testid="save-payment"
              >
                <IndianRupee /> Mark paid ₹{Number(f.amount || 0).toLocaleString("en-IN")}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
