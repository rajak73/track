"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/lib/auth";
import {
  signupWithPassword,
  isDemoMode,
  requestPasswordReset,
  completePasswordReset,
  appUrl,
} from "@growthos/core";
import { signupSchema, loginSchema, isSafeRedirect } from "@growthos/shared";
import { checkRateLimit } from "@growthos/jobs";
import { headers } from "next/headers";

export interface AuthState {
  error?: string;
}

function safeNext(next: unknown): string {
  return typeof next === "string" && isSafeRedirect(next) ? next : "/app";
}

/**
 * Credential endpoints are the ones worth brute-forcing, so they are limited per client and
 * per account (§30). The limit is shared across instances when Redis is configured.
 */
async function authRateLimit(action: string, identifier: string): Promise<boolean> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "local";
  const [byIp, byAccount] = await Promise.all([
    checkRateLimit(`auth:${action}:ip:${ip}`, 20, 10 * 60_000),
    checkRateLimit(`auth:${action}:id:${identifier.toLowerCase()}`, 10, 10 * 60_000),
  ]);
  return byIp.allowed && byAccount.allowed;
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Enter a valid email and password" };
  if (!(await authRateLimit("login", parsed.data.email)))
    return { error: "Too many attempts. Wait a few minutes and try again." };
  try {
    await signIn("credentials", { ...parsed.data, redirectTo: safeNext(formData.get("next")) });
  } catch (err) {
    if (err instanceof AuthError) return { error: "Invalid email or password" };
    throw err;
  }
  return {};
}

export async function signupAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = signupSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your details" };
  if (!(await authRateLimit("signup", parsed.data.email)))
    return { error: "Too many attempts. Wait a few minutes and try again." };
  try {
    await signupWithPassword(parsed.data);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not create account" };
  }
  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/onboarding",
    });
  } catch (err) {
    if (err instanceof AuthError)
      return { error: "Account created but login failed. Try logging in." };
    throw err;
  }
  return {};
}

/** Demo login uses server-side credentials so the demo password never reaches the browser. */
export async function demoLoginAction(): Promise<void> {
  if (!isDemoMode()) redirect("/login");
  await signIn("credentials", {
    email: process.env.DEMO_EMAIL ?? "demo@growthos.in",
    password: process.env.DEMO_PASSWORD ?? "demo1234",
    redirectTo: "/app",
  });
}

export async function googleLoginAction(): Promise<void> {
  await signIn("google", { redirectTo: "/app" });
}

export interface ResetRequestState {
  /** Shown whether or not the address has an account — the response must not differ. */
  done?: boolean;
  /** Development only: no email provider, so the link is surfaced here instead of being lost. */
  devResetUrl?: string;
  /** Production with no provider configured: say so rather than claim an email was sent. */
  undeliverable?: boolean;
  error?: string;
}

/**
 * Starts a password reset. The response is identical for a known and an unknown address, so this
 * cannot be used to find out who has an account.
 */
export async function requestPasswordResetAction(
  _prev: ResetRequestState,
  formData: FormData,
): Promise<ResetRequestState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email || !email.includes("@"))
    return { error: "Enter the email address you signed up with." };
  if (!(await authRateLimit("reset", email)))
    return { error: "Too many requests. Wait a few minutes and try again." };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? undefined;
  const { delivery } = await requestPasswordReset(email, { appUrl: appUrl(), ip });

  if (delivery.channel === "none") return { done: true, undeliverable: true };
  if (delivery.channel === "log" && delivery.resetUrl)
    return { done: true, devResetUrl: delivery.resetUrl };
  return { done: true };
}

export interface ResetCompleteState {
  error?: string;
}

export async function completePasswordResetAction(
  _prev: ResetCompleteState,
  formData: FormData,
): Promise<ResetCompleteState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password !== confirm) return { error: "The two passwords do not match." };
  try {
    await completePasswordReset(token, password);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not reset your password." };
  }
  redirect("/login?reset=1");
}
