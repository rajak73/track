import { redirect } from "next/navigation";
import { requireUser, getWorkspaceContext } from "@/lib/session";
import { AppShell } from "@/components/app/shell";
import { aiStatus, getCreditBalance } from "@growthos/core";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.isSuperAdmin) redirect("/app");
  const { orgs, brands } = await getWorkspaceContext(user.id);
  const balance = orgs[0] ? await getCreditBalance(orgs[0].id) : 0;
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
      credits={balance}
      ai={aiStatus()}
    >
      {children}
    </AppShell>
  );
}
