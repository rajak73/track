"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, waitForJob } from "@/lib/fetcher";

export function CompetitorActions({ brandId }: { brandId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", handle: "", platform: "INSTAGRAM" });
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  async function add() {
    setBusy(true);
    try {
      await api(`/api/brands/${brandId}/competitors`, { method: "POST", json: form });
      toast.success("Competitor added and analysed");
      setOpen(false);
      setForm({ name: "", handle: "", platform: "INSTAGRAM" });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }
  async function sync() {
    setSyncing(true);
    try {
      const job = await api<{ id: string }>(`/api/brands/${brandId}/competitors/refresh`, {
        method: "POST",
      });
      await waitForJob(job.id);
      toast.success("Competitor data refreshed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSyncing(false);
    }
  }
  return (
    <>
      <Button variant="outline" onClick={sync} loading={syncing}>
        <RefreshCw /> Sync
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button data-testid="add-competitor">
            <Plus /> Track competitor
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Track a competitor</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Luxe Locks Studio"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Handle</Label>
              <Input
                value={form.handle}
                onChange={(e) => setForm({ ...form, handle: e.target.value })}
                placeholder="@luxelocks"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Platform</Label>
              <Select
                value={form.platform}
                onChange={(e) => setForm({ ...form, platform: e.target.value })}
              >
                <option value="INSTAGRAM">Instagram</option>
                <option value="YOUTUBE">YouTube</option>
              </Select>
            </div>
            <Button
              onClick={add}
              loading={busy}
              disabled={!form.name || !form.handle}
              className="w-full"
            >
              Add & analyse
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RemoveCompetitor({
  brandId,
  competitorId,
}: {
  brandId: string;
  competitorId: string;
}) {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Remove"
      onClick={async () => {
        try {
          await api(`/api/brands/${brandId}/competitors/${competitorId}`, { method: "DELETE" });
          router.refresh();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Failed");
        }
      }}
    >
      <Trash2 className="text-muted-foreground" />
    </Button>
  );
}
