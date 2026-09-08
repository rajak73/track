"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, KeyRound, RefreshCw, XCircle } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

/**
 * Issues a password reset link for a customer who cannot receive one (§35).
 *
 * With no email provider configured — the state a pilot starts in — a salon who forgets her
 * password has no way back into her own account. This is the operator's route, and it hands over
 * a link rather than a password: single-use, one hour, audited against the operator who issued it.
 */
export function IssueResetLink() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ resetUrl: string; expiresAt: string } | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="owner@salon.in"
          className="max-w-xs"
          data-testid="reset-link-email"
        />
        <Button
          variant="outline"
          loading={busy}
          disabled={!email.trim()}
          data-testid="issue-reset-link"
          onClick={async () => {
            setBusy(true);
            setLink(null);
            try {
              const res = await api<{ resetUrl: string; expiresAt: string }>(
                "/api/admin/password-reset",
                { method: "POST", json: { email: email.trim() } },
              );
              setLink(res);
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Could not issue a link");
            } finally {
              setBusy(false);
            }
          }}
        >
          <KeyRound /> Issue reset link
        </Button>
      </div>
      {link ? (
        <div className="space-y-2 rounded-lg border p-3" data-testid="reset-link-result">
          <p className="text-xs">
            Valid once, until {new Date(link.expiresAt).toLocaleString("en-IN")}. Send it on a
            channel you already trust — the WhatsApp number on her account — never by unverified
            email.
          </p>
          <code className="bg-muted block overflow-x-auto rounded p-2 text-xs">
            {link.resetUrl}
          </code>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              void navigator.clipboard.writeText(link.resetUrl);
              toast.success("Copied");
            }}
          >
            <Copy /> Copy
          </Button>
        </div>
      ) : null}
    </div>
  );
}
