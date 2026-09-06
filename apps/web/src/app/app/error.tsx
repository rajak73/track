"use client";
import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="border-destructive/30 bg-destructive/5 rounded-xl border p-6 text-sm">
      <div className="text-destructive flex items-center gap-2 font-semibold">
        <AlertTriangle className="size-4" /> Something went wrong
      </div>
      <p className="text-muted-foreground mt-1">{error.message}</p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="outline" onClick={reset}>
          Try again
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <Link href="/app">Back to app</Link>
        </Button>
      </div>
    </div>
  );
}
