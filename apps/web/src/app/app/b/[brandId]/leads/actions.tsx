"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Eraser, Plus } from "lucide-react";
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

/**
 * Erasure request handling (production activation §46).
 *
 * Wording matters here: staff need to understand that the default keeps the booking and the
 * money while removing the person, and that the alternative changes their revenue history.
 */
export function LeadErasure({
  brandId,
  leadId,
  name,
}: {
  brandId: string;
  leadId: string;
  name: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(mode: "ANONYMIZE" | "DELETE") {
    setBusy(true);
    try {
      await api(`/api/brands/${brandId}/leads/${leadId}`, {
        method: "DELETE",
        json: { mode, reason, acknowledgeRevenueChange: mode === "DELETE" },
      });
      toast.success(
        mode === "ANONYMIZE"
          ? "Personal details removed. The booking and its revenue are unchanged."
          : "Lead and its bookings deleted. Revenue totals have changed.",
      );
      setOpen(false);
      setReason("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not complete the request");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Erasure request for ${name}`}>
          <Eraser className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Erasure request</DialogTitle>
          <DialogDescription>Recorded in the audit log with who asked and why.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            placeholder="Why is this being removed?"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            data-testid="erasure-reason"
          />
          <Button
            className="w-full"
            loading={busy}
            disabled={reason.trim().length < 3}
            onClick={() => run("ANONYMIZE")}
            data-testid="erasure-anonymize"
          >
            Remove personal details, keep the booking
          </Button>
          <Button
            variant="outline"
            className="w-full"
            loading={busy}
            disabled={reason.trim().length < 3}
            onClick={() => run("DELETE")}
            data-testid="erasure-delete"
          >
            Delete everything, including revenue history
          </Button>
          <p className="text-muted-foreground text-xs">
            The first option is almost always the right one: the salon&apos;s books stay correct and
            the customer is no longer identifiable.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
