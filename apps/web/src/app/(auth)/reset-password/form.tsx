"use client";
import { useActionState } from "react";
import { completePasswordResetAction, type ResetCompleteState } from "../actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<ResetCompleteState, FormData>(
    completePasswordResetAction,
    {},
  );
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <div className="space-y-1.5">
        <Label htmlFor="password">New password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          aria-describedby="password-help"
        />
        <p id="password-help" className="text-muted-foreground text-xs">
          At least 8 characters.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm">Confirm new password</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          aria-describedby={state.error ? "reset-complete-error" : undefined}
          aria-invalid={state.error ? true : undefined}
        />
      </div>
      {state.error ? (
        <p id="reset-complete-error" role="alert" className="text-destructive text-sm">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" loading={pending} data-testid="set-new-password">
        Save new password
      </Button>
    </form>
  );
}
