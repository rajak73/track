"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, waitForJob } from "@/lib/fetcher";

export function CreateFromTrend({ brandId, trendId }: { brandId: string; trendId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const job = await api<{ id: string }>(`/api/brands/${brandId}/opportunities/generate`, {
        method: "POST",
        json: { limit: 2, trendId },
      });
      const done = await waitForJob(job.id);
      if (done.status === "SUCCESS") {
        toast.success("Opportunity created — review it in Blitz");
        router.push(`/app/b/${brandId}/opportunities`);
      } else toast.error(done.error ?? "Failed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button onClick={run} loading={busy}>
      <Sparkles /> Create opportunity
    </Button>
  );
}
