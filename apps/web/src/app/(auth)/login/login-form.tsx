"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { demoLoginAction, googleLoginAction, loginAction, type AuthState } from "../actions";

export function LoginForm({
  next,
  demo,
  google,
  highlightDemo,
}: {
  next?: string;
  demo: boolean;
  google: boolean;
  highlightDemo: boolean;
}) {
  const [state, action, pending] = useActionState<AuthState, FormData>(loginAction, {});
  return (
    <div className="mt-6 space-y-4">
      {demo ? (
        <form action={demoLoginAction}>
          <Button
            type="submit"
            variant={highlightDemo ? "default" : "outline"}
            className="w-full"
            data-testid="demo-login"
          >
            Explore the demo agency
          </Button>
          <p className="text-muted-foreground mt-2 text-center text-xs">
            Seeded agency with 4 brands, trends, content, leads and revenue.
          </p>
        </form>
      ) : null}
      {google ? (
        <form action={googleLoginAction}>
          <Button type="submit" variant="outline" className="w-full">
            Continue with Google
          </Button>
        </form>
      ) : null}
      {demo || google ? (
        <div className="text-muted-foreground flex items-center gap-3 text-xs">
          <span className="bg-border h-px flex-1" />
          or with email
          <span className="bg-border h-px flex-1" />
        </div>
      ) : null}
      <form action={action} className="space-y-3">
        <input type="hidden" name="next" value={next ?? ""} />
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@brand.in"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/forgot-password" className="text-muted-foreground text-xs hover:underline">
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        {state.error ? (
          <p className="text-destructive text-sm" role="alert">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" loading={pending}>
          Log in
        </Button>
      </form>
    </div>
  );
}
