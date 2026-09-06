import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getRealCustomerModeStatus } from "@growthos/core";
import { requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { RealCustomerControls } from "./controls";

export const metadata = { title: "Real customer data gate" };

export default async function RealCustomerModePage() {
  const user = await requireUser();
  if (!user.isSuperAdmin) redirect("/app");
  const status = await getRealCustomerModeStatus();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Internal"
        title="Real customer data gate"
        description="An operational safety gate before real salon and customer personal data enters GrowthOS. This is not legal approval."
      />
      <Card className="mb-6 border-amber-300/60 bg-amber-50/60 dark:bg-amber-900/10">
        <CardContent className="flex gap-3 p-4 text-sm">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <div>
            <div className="font-medium">This gate does not certify compliance</div>
            <p className="text-muted-foreground mt-1 text-xs">
              A qualified review of DPDP obligations, vendor terms and consent language is still
              required. See <code>docs/LEGAL_REVIEW_CHECKLIST.md</code> and{" "}
              <code>docs/DATA_PROCESSING_INVENTORY.md</code>. Turning this on only records that an
              operator confirmed the surrounding work is done.
            </p>
          </div>
        </CardContent>
      </Card>
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Legal artefacts</CardTitle>
          <CardDescription>
            Drafts written by the engineering team. The gate stays closed until every one is marked
            approved by named counsel — an operator&apos;s own review is not enough.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Artefact</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Draft</TableHead>
                <TableHead>Last change</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {status.legalArtifacts.map((a) => (
                <TableRow key={a.key}>
                  <TableCell className="font-medium">{a.label}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        a.approved ? "success" : a.state === "UNDER_REVIEW" ? "warning" : "muted"
                      }
                      data-testid={`legal-${a.key}`}
                    >
                      {a.state.toLowerCase().replace(/_/g, " ")}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-[11px]">{a.draft}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {a.updatedAt
                      ? `${formatDateTime(a.updatedAt)}${a.updatedBy ? ` · ${a.updatedBy}` : ""}`
                      : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!status.allLegalApproved ? (
            <p className="text-muted-foreground mt-3 text-xs">
              Every draft is marked &quot;DRAFT — REQUIRES LEGAL REVIEW&quot;. Nothing here is legal
              advice, and GrowthOS cannot approve its own documents.
            </p>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Status</CardTitle>
          <CardDescription>
            Environment allows real customers:{" "}
            <b>{status.envAllows ? "yes" : "no (REAL_CUSTOMER_MODE is false)"}</b> · Gate is{" "}
            <b>{status.enabled ? "ON" : "OFF"}</b> · Legal artefacts approved by counsel:{" "}
            <b>
              {status.legalArtifacts.filter((a) => a.approved).length}/
              {status.legalArtifacts.length}
            </b>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RealCustomerControls status={status} />
        </CardContent>
      </Card>
    </div>
  );
}
