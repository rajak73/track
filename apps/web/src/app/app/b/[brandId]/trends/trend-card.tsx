import { Eye, Gauge, MapPin, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ConfidenceBadge, ProvenanceBadge } from "@/components/app/provenance-badge";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { formatNumber, labelize, timeAgo } from "@/lib/format";

export interface TrendRow {
  id: string;
  sourceClass: "REAL" | "CURATED" | "USER_SUPPLIED" | "SYNTHETIC" | "MOCK";
  verificationStatus: "UNVERIFIED" | "CURATED" | "VERIFIED";
  fetchedAt: Date;
  confidence: number;
  title: string;
  hook: string;
  sourcePlatform: string;
  sourceCreator: string | null;
  sourceCreatorFollowers: number;
  format: string;
  category: string;
  language: string;
  region: string;
  city: string | null;
  views: number;
  viewVelocity: number;
  overallTrendScore: number;
  trendStatus: string;
  publishedAt: Date;
  hashtags: string[];
  brandFit: { overall: number; reasons: string[] } | null;
}

export function TrendCard({ trend: t }: { trend: TrendRow }) {
  return (
    <Card className="flex h-full flex-col p-4 transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={t.trendStatus} />
          <Badge variant="muted">{t.sourcePlatform}</Badge>
          <Badge variant="outline">{labelize(t.format)}</Badge>
          <ProvenanceBadge
            sourceClass={t.sourceClass}
            verification={t.verificationStatus}
            fetchedAt={t.fetchedAt}
          />
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold tabular-nums leading-none">
            {Math.round(t.overallTrendScore)}
          </div>
          <div className="text-muted-foreground text-[10px] uppercase tracking-wide">score</div>
        </div>
      </div>
      <h3 className="mt-3 line-clamp-2 font-semibold leading-snug">{t.title}</h3>
      <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">“{t.hook}”</p>
      <div className="text-muted-foreground mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <span className="flex items-center gap-1">
          <Eye className="size-3" /> {formatNumber(t.views)}
        </span>
        <span className="flex items-center gap-1">
          <TrendingUp className="size-3" /> {formatNumber(t.viewVelocity)}/hr
        </span>
        <span className="flex items-center gap-1">
          <MapPin className="size-3" /> {t.city ?? t.region}
        </span>
        <span>{labelize(t.language)}</span>
        <span>{timeAgo(t.publishedAt)}</span>
        <ConfidenceBadge confidence={t.confidence} />
      </div>
      <div className="mt-auto pt-3">
        {t.brandFit ? (
          <div className="bg-muted flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs">
            <span className="flex items-center gap-1 font-medium">
              <Gauge className="text-primary size-3.5" /> Brand fit {Math.round(t.brandFit.overall)}
            </span>
            <span className="text-muted-foreground truncate">{t.brandFit.reasons[0] ?? ""}</span>
          </div>
        ) : (
          <div className="bg-muted text-muted-foreground rounded-lg px-2.5 py-1.5 text-xs">
            Not yet scored for this brand
          </div>
        )}
      </div>
    </Card>
  );
}
