"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RefreshCw, XCircle } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/fetcher";

export function FlagToggle({ flagKey, enabled }: { flagKey: string; enabled: boolean }) {
  const router = useRouter();
  return (
    <Switch
      checked={enabled}
      onCheckedChange={async (v) => {
        try {
          await api("/api/admin/flags", { method: "POST", json: { key: flagKey, enabled: v } });
          router.refresh();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Failed");
        }
      }}
    />
  );
}

export function JobActions({ jobId, status }: { jobId: string; status: string }) {
  const router = useRouter();
  if (status === "FAILED")
    return (
      <Button
        size="sm"
        variant="outline"
        onClick={async () => {
          try {
            await api(`/api/admin/jobs/${jobId}/retry`, { method: "POST" });
            toast.success("Retry queued");
            router.refresh();
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Failed");
          }
        }}
      >
        <RefreshCw /> Retry
      </Button>
    );
  if (status === "QUEUED" || status === "RETRYING")
    return (
      <Button
        size="sm"
        variant="ghost"
        onClick={async () => {
          try {
            await api(`/api/admin/jobs/${jobId}/cancel`, { method: "POST" });
            router.refresh();
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Failed");
          }
        }}
      >
        <XCircle /> Cancel
      </Button>
    );
  return null;
}
