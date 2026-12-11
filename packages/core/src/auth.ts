import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@growthos/db";
import { ConflictError, UnauthorizedError } from "@growthos/shared";
import { acceptPendingInvitations, createOrganization } from "./tenancy";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string | null | undefined,
): Promise<boolean> {
  if (!hash) return false;
  return bcrypt.compare(password, hash);
}

export async function signupWithPassword(input: { name: string; email: string; password: string }) {
  const email = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new ConflictError("An account with this email already exists");
  const user = await prisma.user.create({
    data: { name: input.name, email, passwordHash: await hashPassword(input.password) },
  });
  const joined = await acceptPendingInvitations(user.id, email);
  return { user, joinedOrganizations: joined };
}

export async function authenticateWithPassword(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || !(await verifyPassword(password, user.passwordHash)))
    throw new UnauthorizedError("Invalid email or password");
  return user;
}

/**
 * A short, one-way marker of the user's current password, carried in the session token.
 *
 * Sessions are stateless JWTs, so nothing server-side "ends" them. Comparing this marker with the
 * stored hash on every request means a password reset (which writes a new hash) logs out every
 * session that was opened with the old password, without a schema change. Accounts with no
 * password (Google only) share one fixed marker, so they are unaffected until a password is set.
 */
export function passwordFingerprint(passwordHash: string | null | undefined): string {
  return createHash("sha256")
    .update(`growthos:pwd:${passwordHash ?? ""}`)
    .digest("hex")
    .slice(0, 24);
}

/** True when a session's marker still matches the account's current password. */
export function sessionMatchesPassword(
  claim: unknown,
  passwordHash: string | null | undefined,
): boolean {
  return typeof claim === "string" && claim === passwordFingerprint(passwordHash);
}

/** Idempotent onboarding step: ensures the user has at least one org. */
export async function ensureOrganizationForUser(
  userId: string,
  name: string,
  type: "AGENCY" | "BRAND" = "BRAND",
) {
  const membership = await prisma.organizationMember.findFirst({
    where: { userId },
    include: { organization: true },
  });
  if (membership) return membership.organization;
  const { org } = await createOrganization({ userId, name, type });
  return org;
}
