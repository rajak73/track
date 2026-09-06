"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/fetcher";

export function SettingsForm({
  org,
  user,
  canEdit,
}: {
  org: { id: string; name: string; timezone: string; type: string };
  user: { name: string; email: string };
  canEdit: boolean;
}) {
  const router = useRouter();
  const [f, setF] = useState({ name: org.name, timezone: org.timezone });
  const [u, setU] = useState({ name: user.name });
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Organization</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
              disabled={!canEdit}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Default timezone</Label>
            <Select
              value={f.timezone}
              onChange={(e) => setF({ ...f, timezone: e.target.value })}
              disabled={!canEdit}
            >
              {[
                "Asia/Kolkata",
                "Asia/Dubai",
                "Asia/Singapore",
                "Europe/London",
                "America/New_York",
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </div>
          <div className="text-muted-foreground text-xs">Type: {org.type}</div>
          {canEdit ? (
            <Button
              loading={busy === "org"}
              onClick={async () => {
                setBusy("org");
                try {
                  await api(`/api/organizations/${org.id}`, { method: "PATCH", json: f });
                  toast.success("Saved");
                  router.refresh();
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Failed");
                } finally {
                  setBusy(null);
                }
              }}
            >
              Save
            </Button>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input value={u.name} onChange={(e) => setU({ name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input value={user.email} disabled />
          </div>
          <Button
            variant="outline"
            loading={busy === "me"}
            onClick={async () => {
              setBusy("me");
              try {
                await api("/api/me", { method: "PATCH", json: u });
                toast.success("Profile updated");
                router.refresh();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Failed");
              } finally {
                setBusy(null);
              }
            }}
          >
            Update profile
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
