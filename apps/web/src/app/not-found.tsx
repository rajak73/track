import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="text-muted-foreground/40 text-6xl font-semibold">404</div>
      <h1 className="mt-2 text-xl font-semibold">This page doesn't exist</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        Or you don't have access to it in this organization.
      </p>
      <Button asChild className="mt-4">
        <Link href="/app">Back to app</Link>
      </Button>
    </div>
  );
}
