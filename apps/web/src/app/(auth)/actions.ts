"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/lib/auth";
import { signupWithPassword, isDemoMode } from "@growthos/core";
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
