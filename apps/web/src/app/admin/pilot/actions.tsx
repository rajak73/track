"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { DEFAULT_PILOT_CITY, PILOT_PRICE_OPTIONS } from "@growthos/shared";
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

export function CohortActions({
  cohorts,
  activeCohortId,
}: {
  cohorts: { id: string; name: string; city: string }[];
  activeCohortId: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    name: "",
    city: DEFAULT_PILOT_CITY,
    startDate: new Date().toISOString().slice(0, 10),
    foundingPriceInr: String(PILOT_PRICE_OPTIONS[0]),
  });

  return (
    <>
      {cohorts.length > 1 ? (
        <Select
          value={activeCohortId ?? ""}
          onChange={(e) => router.push(`/admin/pilot?cohort=${e.target.value}`)}
          className="w-52"
        >
          {cohorts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.city}
            </option>
          ))}
        </Select>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button data-testid="new-cohort">
            <Plus /> New cohort
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New pilot cohort</DialogTitle>
            <DialogDescription>
              One city, one founding price, a fixed 2–3 month window.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
                placeholder="Hyderabad Q4 pilot"
                data-testid="cohort-name"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>City</Label>
                <Input
                  value={f.city}
                  onChange={(e) => setF({ ...f, city: e.target.value })}
                  data-testid="cohort-city"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Start date</Label>
                <Input
                  type="date"
                  value={f.startDate}
                  onChange={(e) => setF({ ...f, startDate: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Founding price (₹/month)</Label>
              <Select
                value={f.foundingPriceInr}
                onChange={(e) => setF({ ...f, foundingPriceInr: e.target.value })}
              >
                {PILOT_PRICE_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    ₹{p.toLocaleString("en-IN")}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              className="w-full"
              loading={busy}
              disabled={!f.name.trim()}
              data-testid="create-cohort"
              onClick={async () => {
                setBusy(true);
                try {
                  await api("/api/admin/pilot/cohorts", {
                    method: "POST",
                    json: {
                      name: f.name,
                      city: f.city,
                      startDate: new Date(f.startDate).toISOString(),
                      foundingPriceInr: Number(f.foundingPriceInr),
                    },
                  });
                  toast.success("Cohort created");
                  setOpen(false);
                  router.refresh();
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Failed");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Create cohort
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
