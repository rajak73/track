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
