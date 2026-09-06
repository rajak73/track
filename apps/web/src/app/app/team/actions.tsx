"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, UserPlus } from "lucide-react";
import { ORG_ROLES } from "@growthos/shared";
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

export function InviteMember({ orgId }: { orgId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ email: "", role: "EDITOR" });
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="invite-member">
          <UserPlus /> Invite
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a teammate</DialogTitle>
          <DialogDescription>
            Existing users are added instantly; others get an invitation that attaches on signup.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input
              type="email"
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
              {ORG_ROLES.filter((r) => r !== "OWNER").map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
          </div>
          <Button
            className="w-full"
            loading={busy}
            disabled={!f.email}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await api<{ joined: boolean }>(`/api/organizations/${orgId}/members`, {
                  method: "POST",
                  json: f,
                });
                toast.success(r.joined ? "Member added" : "Invitation created");
                setOpen(false);
                router.refresh();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Failed");
              } finally {
                setBusy(false);
              }
            }}
          >
            Send invite
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MemberRole({
  orgId,
  memberId,
  role,
}: {
  orgId: string;
  memberId: string;
  role: string;
}) {
  const router = useRouter();
  return (
    <Select
      className="h-8 w-32 text-xs"
      defaultValue={role}
      onChange={async (e) => {
        try {
          await api(`/api/organizations/${orgId}/members/${memberId}`, {
            method: "PATCH",
            json: { role: e.target.value },
          });
          toast.success("Role updated");
          router.refresh();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Failed");
        }
      }}
    >
      {ORG_ROLES.map((r) => (
        <option key={r}>{r}</option>
      ))}
    </Select>
  );
}

export function RemoveMember({ orgId, memberId }: { orgId: string; memberId: string }) {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={async () => {
        if (!confirm("Remove this member?")) return;
        try {
          await api(`/api/organizations/${orgId}/members/${memberId}`, { method: "DELETE" });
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
