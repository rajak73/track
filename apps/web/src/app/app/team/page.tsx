import { prisma } from "@growthos/db";
import { ROLE_PERMISSIONS, PLANS } from "@growthos/shared";
import { requireUser, getWorkspaceContext } from "@/lib/session";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { InviteMember, MemberRole, RemoveMember } from "./actions";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const user = await requireUser();
  const { orgs } = await getWorkspaceContext(user.id);
  const org = orgs[0];
  if (!org) redirect("/onboarding");
  const [members, invites] = await Promise.all([
    prisma.organizationMember.findMany({
      where: { organizationId: org.id },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.invitation.findMany({
      where: { organizationId: org.id, acceptedAt: null },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const canManage = ["OWNER", "ADMIN"].includes(org.role);
  const plan = PLANS[org.subscription?.plan ?? "FREE"];
  return (
    <div>
      <PageHeader
        title="Team & roles"
        description={`${members.length}/${plan.maxMembers} seats on the ${plan.name} plan. Permissions are defined centrally per role.`}
        actions={canManage ? <InviteMember orgId={org.id} /> : null}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardContent className="pt-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar name={m.user.name ?? m.user.email} src={m.user.image} />
                        <div>
                          <div className="font-medium">
                            {m.user.name}
                            {m.userId === user.id ? " (you)" : ""}
                          </div>
                          <div className="text-muted-foreground text-xs">{m.user.email}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {canManage && m.userId !== user.id ? (
                        <MemberRole orgId={org.id} memberId={m.id} role={m.role} />
                      ) : (
                        <Badge variant="secondary">{m.role}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {formatDateTime(m.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage && m.userId !== user.id && m.role !== "OWNER" ? (
                        <RemoveMember orgId={org.id} memberId={m.id} />
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
                {invites.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>
                      <div className="font-medium">{i.email}</div>
                      <div className="text-muted-foreground text-xs">Invitation pending</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="warning">{i.role}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      expires {formatDateTime(i.expiresAt)}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Role permissions</CardTitle>
            <CardDescription>Single source of truth in packages/shared.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {(Object.keys(ROLE_PERMISSIONS) as (keyof typeof ROLE_PERMISSIONS)[]).map((r) => (
              <div key={r}>
                <div className="font-semibold">
                  {r}{" "}
                  <span className="text-muted-foreground font-normal">
                    ({ROLE_PERMISSIONS[r].size})
                  </span>
                </div>
                <div className="text-muted-foreground">
                  {[...ROLE_PERMISSIONS[r]].slice(0, 8).join(", ")}
                  {ROLE_PERMISSIONS[r].size > 8 ? "…" : ""}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
