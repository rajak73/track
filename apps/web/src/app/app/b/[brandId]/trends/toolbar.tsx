"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Link2, RefreshCw, Search } from "lucide-react";
import { TREND_STATUSES } from "@growthos/shared";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { api, waitForJob } from "@/lib/fetcher";

export function TrendToolbar({
  brandId,
  current,
}: {
  brandId: string;
  current: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function update(next: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...current, ...next })) if (v) params.set(k, v);
    router.push(`/app/b/${brandId}/trends?${params.toString()}`);
  }

  async function refresh() {
    setRefreshing(true);
    try {
      const job = await api<{ id: string }>(`/api/brands/${brandId}/trends/refresh`, {
        method: "POST",
      });
      const done = await waitForJob(job.id);
      if (done.status === "SUCCESS") toast.success("Trends refreshed and re-scored");
      else toast.error(done.error ?? "Refresh failed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Refresh failed");
    } finally {
      setRefreshing(false);
    }
  }

  async function submitUrl() {
    setSubmitting(true);
    try {
      const t = await api<{ id: string }>(`/api/brands/${brandId}/trends/submit`, {
        method: "POST",
        json: { url, note: note || undefined },
      });
      toast.success("Added to your private trend feed");
      setOpen(false);
      router.push(`/app/b/${brandId}/trends/${t.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add URL");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: (new FormData(e.currentTarget).get("q") as string) || undefined });
        }}
      >
        <Search className="text-muted-foreground pointer-events-none absolute left-2.5 top-2.5 size-4" />
        <Input
          name="q"
          defaultValue={current.q}
          placeholder="Search trends"
          className="w-56 pl-8"
        />
      </form>
      <Select
        value={current.status ?? ""}
        onChange={(e) => update({ status: e.target.value || undefined })}
        className="w-36"
      >
        <option value="">All statuses</option>
        {TREND_STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </Select>
      <Select
        value={current.platform ?? ""}
        onChange={(e) => update({ platform: e.target.value || undefined })}
        className="w-36"
      >
        <option value="">All platforms</option>
        <option value="INSTAGRAM">Instagram</option>
        <option value="YOUTUBE">YouTube</option>
      </Select>
      <Select
        value={current.language ?? ""}
        onChange={(e) => update({ language: e.target.value || undefined })}
        className="w-32"
      >
        <option value="">All languages</option>
        <option value="en">English</option>
        <option value="hi">Hindi</option>
        <option value="hinglish">Hinglish</option>
        <option value="ta">Tamil</option>
      </Select>
      <Select
        value={current.sort ?? "fit"}
        onChange={(e) => update({ sort: e.target.value })}
        className="w-40"
      >
        <option value="fit">Sort: brand fit</option>
        <option value="score">Sort: trend score</option>
        <option value="velocity">Sort: velocity</option>
        <option value="fresh">Sort: newest</option>
      </Select>
      <div className="ml-auto flex gap-2">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline">
              <Link2 /> Add URL
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Submit a trend URL</DialogTitle>
              <DialogDescription>
                Paste an Instagram Reel or YouTube Short. It becomes a private trend for your
                organization and gets scored.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>URL</Label>
                <Input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://www.instagram.com/reel/…"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Why is it interesting? (optional)</Label>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Transition format we could use for bridal packages"
                />
              </div>
              <Button
                onClick={submitUrl}
                loading={submitting}
                disabled={!/^https?:\/\//.test(url)}
                className="w-full"
              >
                Add & score
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        <Button variant="outline" onClick={refresh} loading={refreshing}>
          <RefreshCw /> Refresh sources
        </Button>
      </div>
    </div>
  );
}
