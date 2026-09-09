import { redirect } from "next/navigation";
import { requireUser, getWorkspaceContext } from "@/lib/session";
import { AppShell } from "@/components/app/shell";
import { aiStatus } from "@growthos/core";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { orgs, brands } = await getWorkspaceContext(user.id);
  if (orgs.length === 0 && !user.isSuperAdmin) redirect("/onboarding");
  return (
    <AppShell
      user={user}
      orgs={orgs.map((o) => ({
        id: o.id,
        name: o.name,
        role: o.role,
        plan: o.subscription?.plan ?? "FREE",
        type: o.type,
      }))}
      brands={brands.map((b) => ({
        id: b.id,
        name: b.name,
        industry: b.industry,
        vertical: b.vertical,
        mode: b.mode,
        city: b.city,
        organizationId: b.organizationId,
        completeness: b.brain?.completeness ?? 0,
      }))}
      ai={aiStatus()}
    >
      {children}
    </AppShell>
  );
}
