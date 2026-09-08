import Link from "next/link";
import { Flame } from "lucide-react";
import { listTrendsForBrand } from "@growthos/core";
import { TREND_STATUSES } from "@growthos/shared";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { TrendCard } from "./trend-card";
import { TrendToolbar } from "./toolbar";

export const metadata = { title: "Trends" };

export default async function TrendsPage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const sp = await searchParams;
  const status = TREND_STATUSES.find((s) => s === sp.status);
  const trends = await listTrendsForBrand(user.id, brandId, {
    status,
    platform: sp.platform === "INSTAGRAM" || sp.platform === "YOUTUBE" ? sp.platform : undefined,
    language: sp.language || undefined,
    search: sp.q || undefined,
    sort: (sp.sort as "score" | "fit" | "velocity" | "fresh" | undefined) ?? "fit",
  });
  return (
    <div>
      <PageHeader
        title="What's trending"
        description="Scored transparently: velocity, freshness, engagement, niche & regional relevance, commercial intent, adaptability, brand safety, minus saturation. Brand fit is computed per brand."
      />
      <TrendToolbar brandId={brandId} current={sp} />
      {trends.length === 0 ? (
        <EmptyState
          icon={<Flame />}
          title="No trends match"
          description="Refresh sources or loosen the filters."
        />
      ) : (
        <div className="grid gap-4 *:min-w-0 md:grid-cols-2 xl:grid-cols-3">
          {trends.map((t) => (
            <Link key={t.id} href={`/app/b/${brandId}/trends/${t.id}`} className="block">
              <TrendCard trend={t} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
