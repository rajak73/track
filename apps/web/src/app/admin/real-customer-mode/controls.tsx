"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/fetcher";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Status {
  enabled: boolean;
  envAllows: boolean;
  allAcknowledged: boolean;
  acknowledgements: {
    key: string;
    label: string;
    detail: string;
    acknowledged: boolean;
    acknowledgedAt?: Date | string | null;
  }[];
}

export function RealCustomerControls({ status }: { status: Status }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function send(json: Record<string, unknown>, key: string) {
    setBusy(key);
    try {
      await api("/api/admin/real-customer-mode", { method: "POST", json });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {status.acknowledgements.map((a) => (
          <li key={a.key} className="flex items-start gap-3 rounded-lg border p-3">
            {a.acknowledged ? (
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            ) : (
              <Circle className="text-muted-foreground mt-0.5 size-4 shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <div className={cn("text-sm font-medium", a.acknowledged && "text-muted-foreground")}>
                {a.label}
              </div>
              <p className="text-muted-foreground text-xs">{a.detail}</p>
              {a.acknowledgedAt ? (
                <p className="text-muted-foreground mt-0.5 text-[11px]">
                  Acknowledged {formatDateTime(a.acknowledgedAt)}
                </p>
              ) : null}
            </div>
            {!a.acknowledged ? (
              <Button
                size="sm"
                variant="outline"
                loading={busy === a.key}
                onClick={() => send({ acknowledge: a.key }, a.key)}
                data-testid={`ack-${a.key}`}
              >
                Acknowledge
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between rounded-lg border p-4">
        <div>
          <div className="text-sm font-medium">Real customer mode</div>
          <p className="text-muted-foreground text-xs">
            {status.envAllows
              ? status.allAcknowledged
                ? "All acknowledgements complete. You can enable real customer data."
                : "Acknowledge every item above first."
              : "Set REAL_CUSTOMER_MODE=true on the deployment before this can be enabled."}
          </p>
        </div>
        <Switch
          checked={status.enabled}
          disabled={
            !status.envAllows || (!status.allAcknowledged && !status.enabled) || busy !== null
          }
          onCheckedChange={(v) => send({ enabled: v }, "toggle")}
          data-testid="real-customer-toggle"
        />
      </div>
    </div>
  );
}
