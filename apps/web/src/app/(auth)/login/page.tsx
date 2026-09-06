import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { googleEnabled } from "@/lib/auth";
import { isDemoMode } from "@growthos/core";
import { LoginForm } from "./login-form";

export const metadata = { title: "Log in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; demo?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect("/app");
  const sp = await searchParams;
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="text-muted-foreground mt-1 text-sm">Log in to your GrowthOS workspace.</p>
      <LoginForm
        next={sp.next}
        demo={isDemoMode()}
        google={googleEnabled}
        highlightDemo={sp.demo === "1"}
      />
      <p className="text-muted-foreground mt-6 text-center text-sm">
        New here?{" "}
        <Link href="/signup" className="text-primary font-medium hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
