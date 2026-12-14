"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Webhook } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/fetcher";

export function RevenueActions({
  brandId,
  leads,
  webhookSecretHint,
}: {
  brandId: string;
  leads: { id: string; name: string; status: string }[];
  webhookSecretHint: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [hook, setHook] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    amount: "",
    leadId: leads[0]?.id ?? "",
    description: "",
    markConverted: true,
  });
  async function submit() {
    setBusy(true);
    try {
      let conversionId: string | undefined;
      if (f.markConverted && f.leadId) {
        const conv = await api<{ id: string }>(`/api/brands/${brandId}/conversions`, {
          method: "POST",
          json: { leadId: f.leadId, value: Number(f.amount) },
        });
        conversionId = conv.id;
      }
      await api(`/api/brands/${brandId}/revenue`, {
        method: "POST",
        json: {
          amount: Number(f.amount),
          leadId: f.leadId || undefined,
          conversionId,
          description: f.description || undefined,
          source: "MANUAL",
        },
      });
      toast.success("Revenue recorded and attributed");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return (
    <>
      <Dialog open={hook} onOpenChange={setHook}>
        <DialogTrigger asChild>
          <Button variant="outline">
            <Webhook /> Webhooks
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Revenue & lead webhooks</DialogTitle>
            <DialogDescription>
              This page is for whoever looks after your website or booking software — hand it to
              them. You do not need any of it to use GrowthOS.
              <br />
              <br />
              Each brand has its own signing secret ({webhookSecretHint}); ask your GrowthOS
              operator for this brand&apos;s. Send <code>X-Webhook-Timestamp</code> (unix seconds)
              and <code>X-Webhook-Signature: sha256=…</code>, the HMAC-SHA256 of{" "}
              <code>timestamp.rawBody</code>. Requests more than five minutes old are refused.
              Razorpay uses its own signature header on <code>/api/webhooks/razorpay</code>.
            </DialogDescription>
          </DialogHeader>
          <pre className="bg-muted overflow-x-auto rounded-lg p-3 text-xs">{`POST ${origin}/api/webhooks/revenue/${brandId}
{ "event": "order.paid", "amount": 1499, "currency": "INR",
  "externalId": "order_ABC123", "trackingCode": "k3m9x2pq",
  "leadPhone": "9876543210" }

POST ${origin}/api/webhooks/leads/${brandId}
{ "name": "Priya", "phone": "9876543210",
  "trackingCode": "k3m9x2pq", "source": "LEAD_FORM" }`}</pre>
          <p className="text-muted-foreground text-xs">
            Shopify, WooCommerce and Razorpay adapters map their payloads onto these events.
            Duplicate externalIds are ignored (idempotent).
          </p>
        </DialogContent>
      </Dialog>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button data-testid="add-revenue">
            <Plus /> Record revenue
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record revenue</DialogTitle>
            <DialogDescription>
              Attribution follows the lead's last content touch.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                min={1}
                value={f.amount}
                onChange={(e) => setF({ ...f, amount: e.target.value })}
                data-testid="revenue-amount"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Lead</Label>
              <Select value={f.leadId} onChange={(e) => setF({ ...f, leadId: e.target.value })}>
                <option value="">— none —</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.status})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input
                value={f.description}
                onChange={(e) => setF({ ...f, description: e.target.value })}
                placeholder="Keratin booking"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={f.markConverted}
                onChange={(e) => setF({ ...f, markConverted: e.target.checked })}
              />{" "}
              Also record a conversion for this lead
            </label>
            <Button
              className="w-full"
              onClick={submit}
              loading={busy}
              disabled={!f.amount}
              data-testid="revenue-submit"
            >
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
