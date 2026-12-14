import { CredentialsSignin } from "next-auth";
import {
  acceptPendingInvitations,
  authenticateWithPassword,
  isDemoMode,
  passwordFingerprint,
} from "@growthos/core";
import { loginSchema } from "@growthos/shared";
import { authAttemptAllowed } from "./auth-rate-limit";

/** Surfaces as `?error=CredentialsSignin&code=rate_limited`; says nothing about the account. */
export class TooManyLoginAttempts extends CredentialsSignin {
  override code = "rate_limited";
}

function isDemoAccount(email: string): boolean {
  return isDemoMode() && email.toLowerCase() === (process.env.DEMO_EMAIL ?? "demo@growthos.in");
}

/**
 * The Credentials provider's `authorize`.
 *
 * The rate limit lives here, not only in the login server action: `/api/auth/callback/credentials`
 * is a public endpoint in its own right, and a limit that the action applies can be skipped by
 * posting to it directly. The demo account is exempt in demo mode only, where its sign-in is a
 * public one-click button anyway.
 */
export async function authorizeCredentials(raw: unknown, request?: Request) {
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { email, password } = parsed.data;
  if (
    !isDemoAccount(email) &&
    !(await authAttemptAllowed("login", email, request?.headers ?? new Headers()))
  )
    throw new TooManyLoginAttempts();
  try {
    const user = await authenticateWithPassword(email, password);
    await acceptPendingInvitations(user.id, user.email);
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
      isSuperAdmin: user.isSuperAdmin,
      pwf: passwordFingerprint(user.passwordHash),
    };
  } catch {
    return null;
  }
}
