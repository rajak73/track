import Link from "next/link";
import { Wand2 } from "lucide-react";
import { listContent, authorizeBrand, mediaUrl } from "@growthos/core";
import { prisma } from "@growthos/db";
import { CONTENT_STATUSES, type ContentStatus } from "@growthos/shared";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { labelize, formatDateTime, timeAgo } from "@/lib/format";
import { StudioFilters } from "./filters";

export const metadata = { title: "Content Studio" };

export default async function StudioPage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<{ status?: string; format?: string; language?: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const sp = await searchParams;
  const ctx = await authorizeBrand(user.id, brandId, "content:read");
  const status = CONTENT_STATUSES.includes(sp.status as ContentStatus)
    ? [sp.status as ContentStatus]
    : undefined;
  const items = await listContent(user.id, brandId, {
    status,
    format: sp.format,
    language: sp.language,
  });
  const previewIds = items.flatMap((i) => i.currentVersion?.previewAssetIds.slice(0, 1) ?? []);
  const assets = await prisma.mediaAsset.findMany({
    where: { id: { in: previewIds } },
    select: { id: true, storageKey: true },
  });
  const urlOf = (id?: string) => {
    const a = assets.find((x) => x.id === id);
    return a ? mediaUrl(a) : undefined;
  };
  return (
    <div>
      <PageHeader
        title="Content Studio"
        description="Every version is kept. Edit hooks, captions, scripts and CTAs; localize; regenerate parts; approve; schedule."
        actions={
          <Button asChild variant="outline">
            <Link href={`/app/b/${brandId}/opportunities`}>
              <Wand2 /> New from Blitz
            </Link>
          </Button>
        }
      />
      <StudioFilters brandId={brandId} current={sp} />
      {items.length === 0 ? (
        <EmptyState
          icon={<Wand2 />}
          title="No content yet"
          description="Approve an opportunity in Blitz to generate your first preview."
          action={
            <Button asChild>
              <Link href={`/app/b/${brandId}/opportunities`}>Go to Blitz</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((it) => {
            const thumb = urlOf(it.currentVersion?.previewAssetIds[0]);
            return (
              <Link key={it.id} href={`/app/b/${brandId}/studio/${it.id}`} className="group">
                <Card className="flex h-full overflow-hidden transition-shadow group-hover:shadow-md">
                  <div className="bg-muted w-24 shrink-0">
                    {thumb ? (
                      <img src={thumb} alt="" className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col p-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={it.status} />
                      <Badge variant="outline">{labelize(it.format)}</Badge>
                      <Badge variant="muted">
                        {labelize(it.currentVersion?.language ?? it.language)}
                      </Badge>
                    </div>
                    <div className="mt-2 line-clamp-2 text-sm font-medium leading-snug">
                      {it.currentVersion?.hook || it.title}
                    </div>
                    <div className="text-muted-foreground mt-auto pt-2 text-xs">
                      {it.scheduledAt
                        ? `Scheduled ${formatDateTime(it.scheduledAt, ctx.brand.timezone)}`
                        : `Updated ${timeAgo(it.updatedAt)}`}
                      {it.publications.length
                        ? ` · ${it.publications.map((p) => p.platform).join(", ")}`
                        : ""}
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
