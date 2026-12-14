import crypto from "node:crypto";
import { prisma } from "@growthos/db";
import {
  AppError,
  NotFoundError,
  ValidationError,
  createLogger,
  isProductionLike,
} from "@growthos/shared";
import { emailSendingAvailable, getEmailProvider, type EmailMessage } from "@growthos/integrations";
import { hashPassword } from "./auth";

const logger = createLogger("auth");

/** Long enough that guessing is hopeless, short enough to paste from an email. */
const TOKEN_BYTES = 32;
/** A reset link is a bearer credential; an hour is plenty for someone who just asked for it. */
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
/** Matches the signup policy in `passwordSchema`. */
const MIN_PASSWORD_LENGTH = 8;

/** Tokens are stored hashed so a database leak cannot be redeemed. */
function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export type ResetDelivery =
  /** A transactional email provider is configured and the link was handed to it. */
  | { channel: "email"; sent: true }
  /**
   * No provider configured. In development the link is logged so the flow is testable; in
   * production nothing is sent and the caller is told, because telling an owner "check your
   * email" when no email can be sent is how someone loses their account permanently.
   */
  | { channel: "log"; sent: false; resetUrl: string }
  | { channel: "none"; sent: false };

/**
 * True when a message sent right now would actually leave the building.
 *
 * Asked of the provider factory rather than re-derived from env names (§20). Checking for an API
 * key alone was not enough: with a key but no sender address, every provider rejects the message,
 * and this function used to answer "configured" and let the screen say "check your email".
 */
export function emailDeliveryConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return emailSendingAvailable(env);
}

export interface RequestResetResult {
  /**
   * Always true. Whether the address belongs to an account is deliberately not revealed —
   * otherwise this endpoint becomes a way to enumerate every customer we have.
   */
  accepted: true;
  delivery: ResetDelivery;
}

/**
 * Starts a password reset (production activation §3).
 *
 * Returns the same shape whether or not the email exists. Any per-account work happens only
 * behind that constant response.
 */
export async function requestPasswordReset(
  email: string,
  opts: { appUrl: string; ip?: string; env?: NodeJS.ProcessEnv } = { appUrl: "" },
): Promise<RequestResetResult> {
  const env = opts.env ?? process.env;
  const normalized = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalized } });

  if (!user || !user.passwordHash) {
    // No account, or an OAuth-only account with no password to reset. Say nothing either way.
    return { accepted: true, delivery: deliveryForMissingAccount(env) };
  }

  // Any earlier link stops working the moment a new one is issued.
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  const token = crypto.randomBytes(TOKEN_BYTES).toString("base64url");
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      requestedIp: opts.ip,
    },
  });
  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: "auth.password_reset_requested",
      entity: "User",
      entityId: user.id,
      // Deliberately no token, and no full IP.
      metadata: { emailDomain: normalized.split("@")[1] ?? null },
    },
  });

  const resetUrl = `${opts.appUrl.replace(/\/$/, "")}/reset-password?token=${token}`;

  const provider = getEmailProvider(env);
  if (provider.isAvailable()) {
    const result = await provider.send(resetEmail(normalized, resetUrl, user.name));
    if (result.sent) {
      logger.info("password reset email sent", { userId: user.id, provider: result.provider });
      return { accepted: true, delivery: { channel: "email", sent: true } };
    }
    // The provider rejected it. Saying "check your email" now would leave her waiting for a
    // message that is never coming, so the caller is told the truth instead (§20).
    logger.error("password reset email rejected by provider", {
      userId: user.id,
      provider: result.provider,
      error: result.error,
    });
    return { accepted: true, delivery: { channel: "none", sent: false } };
  }

  // A reset link on screen is a bearer credential handed to whoever typed the address. It is a
  // development convenience and nothing else, so the test is `isProductionLike()` — not a raw
  // `APP_ENV === "production"`. That raw comparison was the only environment check in the repo
  // bypassing the environment model, and with APP_ENV unset but NODE_ENV=production — an
  // entirely ordinary deployment — every other guard read production while this one printed a
  // working reset link for any address an attacker could guess.
  if (isProductionLike(env)) {
    logger.error("password reset requested but no email provider is configured", {
      userId: user.id,
    });
    return { accepted: true, delivery: { channel: "none", sent: false } };
  }

  // Development and test only: surface the link so the flow can actually be used and tested.
  logger.warn("no email provider configured — password reset link issued locally", {
    userId: user.id,
    resetUrl,
  });
  return { accepted: true, delivery: { channel: "log", sent: false, resetUrl } };
}

/**
 * The operator's recovery route, for when email cannot deliver one (§35).
 *
 * Provider health has been telling operators that "an operator must reset the password" since
 * before any such capability existed — the only route was a database client and a hand-made
 * bcrypt hash. With no email provider configured, which is the state a pilot starts in, a salon
 * who forgets her password was locked out of her own account permanently.
 *
 * This issues a link rather than setting a password, deliberately: the operator never chooses or
 * learns her password, the token is single-use and expires in an hour like any other, and the
 * audit log records which operator issued it for whom. Hand it over on a channel you already
 * trust — the WhatsApp number on her account — never over email you cannot verify.
 */
export async function issueResetLinkForOperator(
  operatorId: string,
  email: string,
  opts: { appUrl: string },
): Promise<{ resetUrl: string; expiresAt: Date; userEmail: string }> {
  const { requireSuperAdmin } = await import("./admin");
  await requireSuperAdmin(operatorId);

  const normalized = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalized } });
  // An operator is already trusted with the customer list, so unlike the public endpoint this one
  // says plainly whether the account exists — guessing wastes support time.
  if (!user) throw new NotFoundError(`No account for ${normalized}`);
  if (!user.passwordHash)
    throw new ValidationError(
      `${normalized} signs in with Google, so there is no password to reset.`,
    );

  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  const token = crypto.randomBytes(TOKEN_BYTES).toString("base64url");
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
  await prisma.passwordResetToken.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
  });
  await prisma.auditLog.create({
    data: {
      userId: operatorId,
      action: "auth.password_reset_issued_by_operator",
      entity: "User",
      entityId: user.id,
      // The token itself is never stored or logged.
      metadata: { forEmailDomain: normalized.split("@")[1] ?? null },
    },
  });
  logger.warn("operator issued a password reset link", { operatorId, userId: user.id });

  return {
    resetUrl: `${opts.appUrl.replace(/\/$/, "")}/reset-password?token=${token}`,
    expiresAt,
    userEmail: normalized,
  };
}

/** A token that is real, unexpired and unused. */
export async function findValidResetToken(token: string) {
  if (!token) return null;
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) return null;
  return row;
}

/**
 * Completes a reset. The token is consumed in the same transaction as the password change, so a
 * replayed link cannot set a second password.
 */
export async function completePasswordReset(token: string, newPassword: string) {
  if (newPassword.length < MIN_PASSWORD_LENGTH)
    throw new ValidationError(`Choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`);

  const row = await findValidResetToken(token);
  if (!row)
    throw new AppError("This reset link has expired or has already been used.", {
      status: 400,
      code: "RESET_TOKEN_INVALID",
    });

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    // Claim the token conditionally. Two submissions of the same link can both pass the check
    // above; only one of them may get past this line, so the link sets exactly one password.
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1)
      throw new AppError("This reset link has expired or has already been used.", {
        status: 400,
        code: "RESET_TOKEN_INVALID",
      });
    // A new hash also ends every session opened with the old password (see passwordFingerprint).
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
    // Any other outstanding link for this account dies with it.
    await tx.passwordResetToken.updateMany({
      where: { userId: row.userId, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        userId: row.userId,
        action: "auth.password_reset_completed",
        entity: "User",
        entityId: row.userId,
        metadata: {},
      },
    });
  });
  return { userId: row.userId, email: row.user.email };
}

/** The message itself. Plain, short, and it never says who asked. */
function resetEmail(to: string, resetUrl: string, name: string | null): EmailMessage {
  const hello = name?.trim() ? `Hi ${name.trim().split(" ")[0]},` : "Hi,";
  const text = [
    hello,
    "",
    "Someone asked to reset the password on your GrowthOS account. Open this link to choose a new one:",
    resetUrl,
    "",
    "The link works once and expires in an hour.",
    "If this was not you, you can ignore this email — nothing has changed.",
  ].join("\n");
  return { to, subject: "Reset your GrowthOS password", text };
}

function deliveryForMissingAccount(env: NodeJS.ProcessEnv): ResetDelivery {
  if (emailDeliveryConfigured(env)) return { channel: "email", sent: true };
  // Must mirror the real path's environment test exactly, or the shape of the response tells an
  // attacker whether the address belongs to an account.
  if (isProductionLike(env)) return { channel: "none", sent: false };
  // Same shape as the real path, with no link — the caller cannot tell the difference.
  return { channel: "log", sent: false, resetUrl: "" };
}
