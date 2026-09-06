import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: "default" | "primary" | "success" | "warning";
  className?: string;
}) {
  return (
    <Card className={cn("p-4", tone === "primary" && "border-primary/30 bg-primary/5", className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
          {label}
        </div>
        {icon ? <div className="text-muted-foreground [&_svg]:size-4">{icon}</div> : null}
      </div>
      <div
        className={cn(
          "mt-2 text-2xl font-semibold tabular-nums tracking-tight",
          tone === "success" && "text-emerald-600",
          tone === "warning" && "text-amber-600",
        )}
      >
        {value}
      </div>
      {hint ? <div className="text-muted-foreground mt-1 text-xs">{hint}</div> : null}
    </Card>
  );
}
