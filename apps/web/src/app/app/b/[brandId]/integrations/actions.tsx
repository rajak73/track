"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Send, Upload, Unplug } from "lucide-react";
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
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ConnectAccount({
  brandId,
  metaLive,
  youtubeLive,
}: {
  brandId: string;
  metaLive: boolean;
  youtubeLive: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ platform: "INSTAGRAM", handle: "" });
  const [busy, setBusy] = useState(false);
  async function connect() {
    setBusy(true);
    try {
      await api(`/api/brands/${brandId}/social-accounts`, { method: "POST", json: f });
      toast.success("Account connected (mock publisher)");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }
  const live = f.platform === "INSTAGRAM" ? metaLive : youtubeLive;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" data-testid="connect-account">
          <Plus /> Connect account
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect a social account</DialogTitle>
          <DialogDescription>
            {live
              ? "OAuth flow available for this platform."
              : "No platform credentials configured — a mock-backed account will be created so publishing, retries and metrics can be exercised end to end."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Platform</Label>
            <Select value={f.platform} onChange={(e) => setF({ ...f, platform: e.target.value })}>
              <option value="INSTAGRAM">Instagram (Business)</option>
              <option value="YOUTUBE">YouTube (Shorts)</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Handle</Label>
            <Input
              value={f.handle}
              onChange={(e) => setF({ ...f, handle: e.target.value })}
              placeholder="@yourbrand"
            />
          </div>
          <Button className="w-full" onClick={connect} loading={busy} disabled={!f.handle}>
            {live ? "Continue with OAuth" : "Connect (mock)"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DisconnectAccount({ brandId, accountId }: { brandId: string; accountId: string }) {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      title="Disconnect"
      onClick={async () => {
        try {
          await api(`/api/brands/${brandId}/social-accounts/${accountId}`, { method: "DELETE" });
          router.refresh();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Failed");
        }
      }}
    >
      <Unplug className="text-muted-foreground" />
    </Button>
  );
}

export function WhatsAppPanel({
  brandId,
  number,
  messages,
  canManage,
}: {
  brandId: string;
  number: string;
  messages: { id: string; direction: string; body: string; status: string; createdAt: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [reply, setReply] = useState("approve 1");
  async function digest() {
    setBusy("digest");
    try {
      const r = await api<{ sent: boolean }>(`/api/brands/${brandId}/whatsapp/digest`, {
        method: "POST",
        json: { toNumber: number || undefined },
      });
      toast[r.sent ? "success" : "warning"](
        r.sent ? "Digest sent" : "No proposed ideas to send — generate some in Blitz first",
      );
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }
  async function simulate() {
    setBusy("sim");
    try {
      await api(`/api/brands/${brandId}/whatsapp/simulate-inbound`, {
        method: "POST",
        json: { text: reply },
      });
      toast.success("Inbound reply processed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="space-y-3">
      <div className="bg-muted/50 max-h-64 space-y-2 overflow-y-auto rounded-lg p-3">
        {messages.length === 0 ? (
          <p className="text-muted-foreground text-xs">No messages yet.</p>
        ) : (
          [...messages].reverse().map((m) => (
            <div
              key={m.id}
              className={cn(
                "max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-xs",
                m.direction === "OUTBOUND"
                  ? "ml-auto bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100"
                  : "bg-card",
              )}
            >
              {m.body}
              <div className="mt-1 text-[10px] opacity-60">
                {m.status} · {formatDateTime(m.createdAt)}
              </div>
            </div>
          ))
        )}
      </div>
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={digest}
            loading={busy === "digest"}
            disabled={!number}
            data-testid="wa-digest"
          >
            <Send /> Send today's digest
            {number ? ` to ${number}` : " (set WhatsApp number in Brand Brain)"}
          </Button>
          <div className="flex gap-1">
            <Input
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              className="h-8 w-44 text-xs"
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={simulate}
              loading={busy === "sim"}
              disabled={!number}
            >
              Simulate reply
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AssetUploader({ brandId }: { brandId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <label
      className={cn(
        "text-muted-foreground hover:bg-accent flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-sm",
        busy && "opacity-50",
      )}
    >
      <Upload className="size-4" /> {busy ? "Uploading…" : "Upload images or videos"}
      <input
        type="file"
        className="hidden"
        multiple
        accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime"
        disabled={busy}
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          if (!files.length) return;
          setBusy(true);
          try {
            for (const f of files) {
              const fd = new FormData();
              fd.append("file", f);
              await api(`/api/brands/${brandId}/assets`, { method: "POST", body: fd });
            }
            toast.success(`${files.length} file(s) uploaded`);
            router.refresh();
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Upload failed");
          } finally {
            setBusy(false);
          }
        }}
      />
    </label>
  );
}
