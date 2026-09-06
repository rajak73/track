import { z } from "zod";
import { listContent } from "@growthos/core";
import { CONTENT_STATUSES } from "@growthos/shared";
import { ok, parseQuery, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const q = parseQuery(
    req,
    z.object({
      status: z.enum(CONTENT_STATUSES).optional(),
      format: z.string().optional(),
      language: z.string().optional(),
    }),
  );
  return ok(
    await listContent(user.id, params.brandId, {
      status: q.status ? [q.status] : undefined,
      format: q.format,
      language: q.language,
    }),
  );
});
