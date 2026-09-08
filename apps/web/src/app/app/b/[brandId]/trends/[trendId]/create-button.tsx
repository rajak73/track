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
      const res = await api<{
        id: string;
        created: number;
        reason: "AT_LIMIT" | "NO_FIT" | null;
      }>(`/api/brands/${brandId}/opportunities/generate`, {
        method: "POST",
        json: { limit: 2, trendId },
      });
      // The ideas are already made by the time this returns; the job only rescores the feed.
      await waitForJob(res.id);
      if (res.created > 0) {
        toast.success(
          `${res.created} idea${res.created > 1 ? "s" : ""} created — review ${res.created > 1 ? "them" : "it"} in Blitz`,
        );
        router.push(`/app/b/${brandId}/opportunities`);
        return;
      }
      // Nothing was created. Say which, and never send her to an unchanged queue (§30).
      toast.warning(
        res.reason === "AT_LIMIT"
          ? "You already have the maximum number of ideas waiting. Approve or reject some in Blitz and try this trend again."
          : "This trend is not a close enough fit for your business to build an idea from. Try one with a higher brand fit.",
      );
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
