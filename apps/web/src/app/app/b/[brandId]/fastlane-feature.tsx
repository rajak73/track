import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function FastlaneFeaturePage({
  brandId,
  eyebrow,
  title,
  description,
  primaryAction,
  secondaryAction,
  stats,
  modelStack,
  workflow,
  panels,
}: {
  brandId: string;
  eyebrow: string;
  title: string;
  description: string;
  primaryAction: { label: string; href: string; icon: LucideIcon };
  secondaryAction?: { label: string; href: string };
  stats: { label: string; value: string; detail: string }[];
  modelStack?: {
    title: string;
    description: string;
    items: { label: string; model: string; detail: string; icon: LucideIcon }[];
  };
  workflow: { title: string; body: string }[];
  panels: { title: string; body: string; href: string; cta: string; icon: LucideIcon }[];
}) {
  const base = `/app/b/${brandId}`;
  const PrimaryIcon = primaryAction.icon;

  return (
    <div>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        actions={
          <>
            {secondaryAction ? (
              <Button asChild variant="outline">
                <Link href={`${base}/${secondaryAction.href}`}>{secondaryAction.label}</Link>
              </Button>
            ) : null}
            <Button asChild>
              <Link href={`${base}/${primaryAction.href}`}>
                <PrimaryIcon /> {primaryAction.label}
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <div className="text-2xl font-semibold tabular-nums">{stat.value}</div>
              <div className="mt-1 text-sm font-medium">{stat.label}</div>
              <div className="text-muted-foreground mt-1 text-xs">{stat.detail}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {modelStack ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>{modelStack.title}</CardTitle>
            <CardDescription>{modelStack.description}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {modelStack.items.map((item) => {
              const ItemIcon = item.icon;
              return (
                <div key={item.label} className="bg-muted/40 rounded-lg border p-4">
                  <div className="flex items-start gap-3">
                    <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                      <ItemIcon className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-muted-foreground text-xs font-semibold uppercase tracking-wide">
                        {item.label}
                      </div>
                      <div className="mt-1 text-lg font-semibold">{item.model}</div>
                      <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <CardTitle>How it works</CardTitle>
            <CardDescription>The workflow this screen is designed around.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 sm:grid-cols-2">
              {workflow.map((item, index) => (
                <li key={item.title} className="rounded-lg border p-4">
                  <div className="text-primary text-xs font-semibold tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </div>
                  <div className="mt-2 font-semibold">{item.title}</div>
                  <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{item.body}</p>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Expected controls</CardTitle>
            <CardDescription>Fast actions a creator or operator needs often.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {panels.map((panel) => {
              const PanelIcon = panel.icon;
              return (
                <Link
                  key={panel.title}
                  href={`${base}/${panel.href}`}
                  className="hover:bg-accent block rounded-lg border p-3 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
                      <PanelIcon className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{panel.title}</div>
                      <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
                        {panel.body}
                      </p>
                      <div className="text-primary mt-2 inline-flex items-center gap-1 text-xs font-medium">
                        {panel.cta} <ArrowRight className="size-3" />
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
          <CheckCircle2 className="size-5 text-emerald-600" />
          <div className="flex-1">
            <div className="font-semibold">Built on the live GrowthOS engine</div>
            <p className="text-muted-foreground text-sm">
              These feature surfaces keep the Fastlane-style product model while linking into the
              real approval, studio, scheduling, integration, and analytics routes already in the
              app.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
