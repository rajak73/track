import Link from "next/link";
import { findValidResetToken } from "@growthos/core";
import { ResetPasswordForm } from "./form";

export const metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const valid = token ? await findValidResetToken(token) : null;

  if (!valid) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">This link has expired</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Reset links work once and expire after an hour. Request a new one and it will be sent
          straight away.
        </p>
        <p className="mt-6 text-sm">
          <Link href="/forgot-password" className="text-primary hover:underline">
            Request a new link
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Setting a new password for <span className="font-medium">{valid.user.email}</span>.
      </p>
      <ResetPasswordForm token={token!} />
    </div>
  );
}
