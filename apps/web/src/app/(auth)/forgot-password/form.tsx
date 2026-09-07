"use client";
import { useActionState } from "react";
import { requestPasswordResetAction, type ResetRequestState } from "../actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<ResetRequestState, FormData>(
    requestPasswordResetAction,
    {},
  );

  if (state.done) {
    return (
      <div className="mt-6 space-y-3" data-testid="reset-requested">
        <div className="bg-muted rounded-lg border p-4 text-sm">
          <p className="font-medium">Check your email</p>
          <p className="text-muted-foreground mt-1">
            If that address has an account, a link to choose a new password is on its way. The link
            works once and expires in an hour.
          </p>
        </div>
        {/* No email provider is configured, so saying "check your email" would strand the owner. */}
        {state.undeliverable ? (
          <div className="border-warning/40 bg-warning/10 rounded-lg border p-4 text-sm">
            <p className="font-medium">Email delivery is not set up on this server</p>
            <p className="text-muted-foreground mt-1">
              Nothing was sent. Ask your GrowthOS contact to reset your password for you.
            </p>
          </div>
        ) : null}
        {state.devResetUrl ? (
          <div className="rounded-lg border border-dashed p-4 text-sm">
            <p className="font-medium">Development mode</p>
            <p className="text-muted-foreground mt-1 break-all">
              No email provider is configured, so the link is shown here instead:
            </p>
            <a
              href={state.devResetUrl}
              className="text-primary mt-2 block break-all underline"
              data-testid="dev-reset-link"
            >
              {state.devResetUrl}
            </a>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <form action={action} className="mt-6 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@yourbusiness.in"
          aria-describedby={state.error ? "reset-error" : undefined}
          aria-invalid={state.error ? true : undefined}
        />
      </div>
      {state.error ? (
        <p id="reset-error" role="alert" className="text-destructive text-sm">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" loading={pending} data-testid="request-reset">
        Send reset link
      </Button>
    </form>
  );
}
