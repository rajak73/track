import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { SignupForm } from "./signup-form";

export const metadata = { title: "Sign up" };

export default async function SignupPage() {
  const user = await getSessionUser();
  if (user) redirect("/app");
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        Free plan includes 1 brand, the trend feed and 30 credits a month.
      </p>
      <SignupForm />
      <p className="text-muted-foreground mt-6 text-center text-sm">
        Already have an account?{" "}
        <Link href="/login" className="text-primary font-medium hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
