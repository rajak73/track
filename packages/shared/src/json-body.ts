import { AppError } from "./errors";

/**
 * Parses a raw request body that was read as text (webhooks read text so they can verify the
 * signature over the exact bytes). Malformed JSON is the sender's mistake, so it is a 400 with a
 * stable code, never an unhandled SyntaxError that surfaces as a 500 and invites retries.
 */
export function parseJsonBody(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError("Request body is not valid JSON", { status: 400, code: "INVALID_JSON" });
  }
}
