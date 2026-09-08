import { prisma } from "@growthos/db";
import { requireUser, getWorkspaceContext } from "@/lib/session";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SettingsForm } from "./form";
import { Badge } from "@/components/ui/badge";
import { Download } from "lucide-react";
import { can } from "@growthos/shared";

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
          canEdit={can(org.role, "org:update")}
        />
        {can(org.role, "org:update") ? (
          <Card>
            <CardHeader>
              <CardTitle>Your data</CardTitle>
              <CardDescription>
                Take your business data with you at any time: brands, brand brain, offerings,
                content history, publications, leads, conversions, revenue and performance records.
                Provider credentials and other organizations are never included.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <a
                href={`/api/organizations/${org.id}/export`}
                className="border-input hover:bg-accent inline-flex h-10 items-center gap-2 rounded-lg border px-4 font-medium"
                data-testid="export-organization-data"
              >
                <Download className="size-4" /> Download export (JSON)
              </a>
              <p className="text-muted-foreground text-xs">
                Retention periods are still a legal decision (see docs/OPEN_DECISIONS.md). To remove
                a specific customer&apos;s personal data, use the erasure action on that lead — it
                keeps the booking and its revenue while removing the person.
              </p>
            </CardContent>
          </Card>
        ) : null}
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
