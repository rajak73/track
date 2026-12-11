import { z } from "zod";
import {
  authorizeBrand,
  getRouter,
  listBrandsForUser,
  listUserOrganizations,
} from "@growthos/core";
import { AppError, ForbiddenError } from "@growthos/shared";
import { ok, parseBody, rateLimit, withAuth } from "@/lib/api";

const chatBody = z.object({
  message: z.string().trim().min(1, "Message is required").max(2000),
  /** The brand the user is looking at, if any. Checked against the user's memberships. */
  brandId: z.string().min(1).max(64).optional(),
});

/** Per user: generous for a conversation, far below what would run up a real LLM bill. */
const CHAT_LIMIT = { requests: 20, windowMs: 60_000 };
const MAX_LISTED = 20;

/**
 * In-app assistant.
 *
 * Requires a signed-in user, and every fact in the prompt and every id the usage is billed to
 * comes from the server: the organisation from the user's own membership (or from the brand,
 * once `authorizeBrand` has confirmed the user may read it), never from the request body.
 */
export const POST = withAuth(async ({ req, user }) => {
  if (!(await rateLimit(`chat:user:${user.id}`, CHAT_LIMIT.requests, CHAT_LIMIT.windowMs)))
    throw new AppError("Too many messages. Wait a minute and try again.", {
      status: 429,
      code: "RATE_LIMITED",
    });
  const body = await parseBody(req, chatBody);

  const [orgs, brands] = await Promise.all([
    listUserOrganizations(user.id),
    listBrandsForUser(user.id),
  ]);

  let organizationId: string;
  let brandId: string | undefined;
  if (body.brandId) {
    const ctx = await authorizeBrand(user.id, body.brandId, "brand:read");
    organizationId = ctx.brand.organizationId;
    brandId = ctx.brandId;
  } else {
    const first = orgs[0];
    if (!first) throw new ForbiddenError("Create or join an organization to use the assistant");
    organizationId = first.id;
  }

  const names = (rows: { name: string }[]) =>
    JSON.stringify(rows.slice(0, MAX_LISTED).map((r) => r.name));
  const system = `You are a helpful assistant for GrowthOS. You have access to the following context about the user:
User Name: ${user.name || "Unknown"}
Email: ${user.email}
Organizations: ${names(orgs)}
Brands: ${names(brands)}

Answer the user's questions concisely and contextually based on this information.
Important: Always reply with a valid JSON object matching this schema: { "message": "your response" }.`;

  const res = await getRouter().runLLM({
    task: "chat",
    input: { message: body.message },
    system,
    prompt: body.message,
    schema: z.object({ message: z.string() }),
    tier: "cheap",
    ctx: { organizationId, brandId },
  });

  return ok({ message: res.data.message });
});
