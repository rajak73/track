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
      <h1 className="text-2xl font-semibold tracking-tight">Set up your business</h1>
      {/*
        This promised "1 brand, the trend feed and 30 credits a month" — a plan that has not been
        decided, in words an owner does not use. Say what actually happens instead.
      */}
      <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
        A few minutes to tell us about your business, and GrowthOS will start suggesting what to
        post. Nothing is published without you.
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
