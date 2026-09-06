import { prisma } from "@growthos/db";
import { requireUser, getWorkspaceContext } from "@/lib/session";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SettingsForm } from "./form";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const { orgs } = await getWorkspaceContext(user.id);
  const org = orgs[0];
  if (!org) redirect("/onboarding");
  const consents = await prisma.identityConsent.findMany({
    where: { brand: { organizationId: org.id } },
    include: { brand: { select: { name: true } } },
  });
  return (
    <div>
      <PageHeader
        title="Settings"
        description="Organization details, timezone and AI safety policies."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <SettingsForm
          org={{ id: org.id, name: org.name, timezone: org.timezone, type: org.type }}
          user={{ name: user.name ?? "", email: user.email }}
          canEdit={["OWNER", "ADMIN"].includes(org.role)}
        />
        <Card>
          <CardHeader>
            <CardTitle>Identity consent registry</CardTitle>
            <CardDescription>
              AI UGC (face/voice) formats are only routable for identities with recorded face, voice
              and commercial-use consent. No arbitrary impersonation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {consents.length === 0 ? (
              <p className="text-muted-foreground">No identities registered.</p>
            ) : (
              consents.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <div>
                    <div className="font-medium">{c.displayName}</div>
                    <div className="text-muted-foreground text-xs">
                      {c.brand.name} · {c.identityId}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Badge variant={c.faceConsent ? "success" : "muted"}>face</Badge>
                    <Badge variant={c.voiceConsent ? "success" : "muted"}>voice</Badge>
                    <Badge variant={c.commercialUseConsent ? "success" : "muted"}>commercial</Badge>
                    {c.revokedAt ? <Badge variant="destructive">revoked</Badge> : null}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
