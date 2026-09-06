"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/lib/auth";
import { signupWithPassword, isDemoMode } from "@growthos/core";
import { signupSchema, loginSchema, isSafeRedirect } from "@growthos/shared";

export interface AuthState {
  error?: string;
}

function safeNext(next: unknown): string {
  return typeof next === "string" && isSafeRedirect(next) ? next : "/app";
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Enter a valid email and password" };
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
