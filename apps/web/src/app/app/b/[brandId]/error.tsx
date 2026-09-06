"use client";
import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function BrandError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const notFound = /not found|forbidden|missing permission/i.test(error.message);
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <h1 className="text-xl font-semibold">
        {notFound ? "Brand not found or no access" : "Something went wrong"}
      </h1>
      <p className="text-muted-foreground mt-1 max-w-md text-sm">
        {notFound
          ? "This brand doesn't exist in your organization, or your role can't view this page."
          : error.message}
      </p>
      <div className="mt-4 flex gap-2">
        <Button asChild variant="outline">
          <Link href="/app">Back to app</Link>
        </Button>
        {!notFound ? <Button onClick={reset}>Try again</Button> : null}
      </div>
    </div>
  );
}
