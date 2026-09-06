import { NextResponse } from "next/server";
import { z } from "zod";
import { exportPilotResults, toCsv } from "@growthos/core";
import { ok, parseQuery, withAuth } from "@/lib/api";

/** Non-PII pilot export (BRD §28). Lead names, phones and emails are never included. */
export const GET = withAuth(async ({ req, user }) => {
  const q = parseQuery(
    req,
    z.object({ cohortId: z.string().optional(), format: z.enum(["json", "csv"]).default("json") }),
  );
  const rows = await exportPilotResults(user.id, q.cohortId);
  if (q.format === "csv") {
    return new NextResponse(toCsv(rows), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="growthos-pilot-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  }
  return ok(rows);
});
