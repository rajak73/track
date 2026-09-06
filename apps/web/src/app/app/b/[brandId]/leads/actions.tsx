"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { LEAD_STATUSES } from "@growthos/shared";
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
import { labelize } from "@/lib/format";

export function LeadActions({ brandId }: { brandId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    name: "",
    phone: "",
    email: "",
    source: "WHATSAPP",
    trackingCode: "",
    notes: "",
  });
  async function submit() {
    setBusy(true);
    try {
      await api(`/api/brands/${brandId}/leads`, {
        method: "POST",
        json: {
          ...f,
          phone: f.phone || undefined,
          email: f.email || undefined,
          trackingCode: f.trackingCode || undefined,
          notes: f.notes || undefined,
        },
      });
      toast.success("Lead added");
      setOpen(false);
      setF({ name: "", phone: "", email: "", source: "WHATSAPP", trackingCode: "", notes: "" });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="add-lead">
          <Plus /> Add lead
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a lead</DialogTitle>
          <DialogDescription>
            Paste the tracking code from the link the customer used (e.g. the 8-letter code after
            /r/) to attribute it to content.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Name</Label>
            <Input
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
              data-testid="lead-name"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Phone</Label>
            <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Source</Label>
            <Select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="INSTAGRAM_DM">Instagram DM</option>
              <option value="LEAD_FORM">Lead form</option>
              <option value="WALK_IN">Walk-in</option>
              <option value="CALL">Phone call</option>
              <option value="MANUAL">Other</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Tracking code</Label>
            <Input
              value={f.trackingCode}
              onChange={(e) => setF({ ...f, trackingCode: e.target.value })}
              placeholder="e.g. k3m9x2pq"
              data-testid="lead-tracking-code"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Notes</Label>
            <Textarea
              rows={2}
              value={f.notes}
              onChange={(e) => setF({ ...f, notes: e.target.value })}
            />
          </div>
        </div>
        <Button onClick={submit} loading={busy} disabled={!f.name} data-testid="lead-submit">
          Save lead
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function LeadStatusSelect({
  brandId,
  leadId,
  status,
}: {
  brandId: string;
  leadId: string;
  status: string;
}) {
  const router = useRouter();
  return (
    <Select
      className="h-8 w-32 text-xs"
      defaultValue={status}
      onChange={async (e) => {
        try {
          await api(`/api/brands/${brandId}/leads/${leadId}`, {
            method: "PATCH",
            json: { status: e.target.value },
          });
          router.refresh();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Failed");
        }
      }}
    >
      {LEAD_STATUSES.map((s) => (
        <option key={s} value={s}>
          {labelize(s)}
        </option>
      ))}
    </Select>
  );
}

export function LeadFilters({ brandId, current }: { brandId: string; current?: string }) {
  const router = useRouter();
  return (
    <div className="mb-4 flex gap-2">
      <Select
        value={current ?? ""}
        onChange={(e) =>
          router.push(`/app/b/${brandId}/leads${e.target.value ? `?status=${e.target.value}` : ""}`)
        }
        className="w-40"
      >
        <option value="">All statuses</option>
        {LEAD_STATUSES.map((s) => (
          <option key={s} value={s}>
            {labelize(s)}
          </option>
        ))}
      </Select>
    </div>
  );
}
