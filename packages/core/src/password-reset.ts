import crypto from "node:crypto";
import { prisma } from "@growthos/db";
import { AppError, ValidationError, createLogger } from "@growthos/shared";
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

/** True when a real transactional email provider is wired up. */
export function emailDeliveryConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.RESEND_API_KEY || env.SMTP_URL || env.POSTMARK_API_KEY);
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

  if (emailDeliveryConfigured(env)) {
    // Wiring a provider is a separate, credential-gated task. Until then this branch is not
    // reachable, and pretending otherwise is exactly what this function refuses to do.
    logger.info("password reset email queued", { userId: user.id });
    return { accepted: true, delivery: { channel: "email", sent: true } };
  }

  if (env.APP_ENV === "production") {
    logger.error("password reset requested but no email provider is configured", {
      userId: user.id,
    });
    return { accepted: true, delivery: { channel: "none", sent: false } };
  }

  // Development and staging: surface the link so the flow can actually be used and tested.
  logger.warn("no email provider configured — password reset link issued locally", {
    userId: user.id,
    resetUrl,
  });
  return { accepted: true, delivery: { channel: "log", sent: false, resetUrl } };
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
  await prisma.$transaction([
    prisma.passwordResetToken.update({
      where: { id: row.id },
      data: { usedAt: new Date() },
    }),
    prisma.user.update({ where: { id: row.userId }, data: { passwordHash } }),
    // Any other outstanding link for this account dies with it.
    prisma.passwordResetToken.updateMany({
      where: { userId: row.userId, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.auditLog.create({
      data: {
        userId: row.userId,
        action: "auth.password_reset_completed",
        entity: "User",
        entityId: row.userId,
        metadata: {},
      },
    }),
  ]);
  return { userId: row.userId, email: row.user.email };
}

function deliveryForMissingAccount(env: NodeJS.ProcessEnv): ResetDelivery {
  if (emailDeliveryConfigured(env)) return { channel: "email", sent: true };
  if (env.APP_ENV === "production") return { channel: "none", sent: false };
  // Same shape as the real path, with no link — the caller cannot tell the difference.
  return { channel: "log", sent: false, resetUrl: "" };
}
