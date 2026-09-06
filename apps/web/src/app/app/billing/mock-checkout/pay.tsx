"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/fetcher";

export function MockPayButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      className="w-full"
      loading={busy}
      data-testid="mock-pay"
      onClick={async () => {
        setBusy(true);
        try {
          await api("/api/billing/mock-complete", { method: "POST", json: { orderId } });
          toast.success("Payment simulated — credits granted");
          router.push("/app/billing");
          router.refresh();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Failed");
          setBusy(false);
        }
      }}
    >
      Simulate successful payment
    </Button>
  );
}
