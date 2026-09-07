import Link from "next/link";
import { ForgotPasswordForm } from "./form";

export const metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold">Reset your password</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Enter the email address you signed up with and we&apos;ll send you a link to choose a new
        password.
      </p>
      <ForgotPasswordForm />
      <p className="text-muted-foreground mt-6 text-center text-sm">
        <Link href="/login" className="hover:underline">
          Back to log in
        </Link>
      </p>
    </div>
  );
}
