import Link from "next/link";
import { ArrowLeft, IndianRupee, MousePointerClick, UsersRound } from "lucide-react";
import { getContentResults } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { SimulatedDataNotice } from "@/components/app/provenance-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatInr, formatNumber, labelize } from "@/lib/format";

export const metadata = { title: "What this earned" };

/**
 * Per-content ROI (§22–§24).
 *
 * The dashboard named a top performer and then sent the owner to a script editor. The question she
 * had — "did this actually earn anything?" — had no screen. This is it, and it keeps the product's
 * one rule about numbers: reach is reported only where a platform measured it, while clicks,
 * enquiries, bookings and rupees are counted by us and are real for every post.
 */
export default async function ContentResultsPage({
  params,
}: {
  params: Promise<{ brandId: string; contentId: string }>;
}) {
  const user = await requireUser();
  const { brandId, contentId } = await params;
  await requireBrand(user.id, brandId);
  const r = await getContentResults(user.id, brandId, contentId);
  const base = `/app/b/${brandId}`;

  return (
    <div data-testid="content-results">
      <PageHeader
        eyebrow={
          <Link href={`${base}/studio/${contentId}`} className="hover:underline">
            <ArrowLeft className="mr-1 inline size-3" /> Back to the editor
          </Link>
        }
        title={r.title}
        description={`${labelize(r.format)} · ${
          r.publishedAt
            ? `published ${r.publishedAt.toLocaleDateString("en-IN", { dateStyle: "medium" })}`
            : "not published yet"
        }`}
      />

      <div className="grid gap-3 *:min-w-0 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Revenue from this post"
          value={formatInr(r.revenueInr)}
          hint={
            r.conversionsUnpaid > 0
              ? `${r.conversionsUnpaid} booking(s) still unpaid`
              : `${r.conversions} booking(s) attributed`
          }
          icon={<IndianRupee />}
          tone="primary"
        />
        <StatCard
          label="What it cost to make"
          value={formatInr(r.cogs.totalCogsInr)}
          hint={`${r.cogs.creditsCharged} credits${r.cogs.aiProvidersMocked ? " · mock providers, so ₹0 by construction" : ""}`}
        />
        <StatCard
          label="Net"
          value={formatInr(r.netInr)}
          hint={r.roi == null ? "nothing spent yet" : `${Math.round(r.roi * 100)}% return`}
        />
        <StatCard
          label="Enquiries"
          value={formatNumber(r.leads)}
          hint={r.costPerLeadInr == null ? "—" : `${formatInr(r.costPerLeadInr)} per enquiry`}
          icon={<UsersRound />}
        />
      </div>

      <div className="mt-6 grid gap-6 *:min-w-0 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MousePointerClick className="size-4" /> What we counted ourselves
            </CardTitle>
            <CardDescription>
              Every tracked tap is recorded by GrowthOS before the customer reaches the platform, so
              these are real whoever published the post.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <Figure label="WhatsApp taps" value={formatNumber(r.whatsappClicks)} />
            <Figure label="Link clicks" value={formatNumber(r.linkClicks)} />
            <Figure label="Enquiries" value={formatNumber(r.leads)} />
            <Figure label="Bookings" value={formatNumber(r.conversions)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Reach on the platform</CardTitle>
            <CardDescription>
              Only what a platform reported. Nothing here is estimated.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {r.unmeasuredPublications > 0 ? (
              <SimulatedDataNotice data-testid="results-unmeasured">
                {r.measuredPublications === 0
                  ? "Nobody measured this post's reach: it went out through a demo connection or you published it by hand. Everything on the left is still real."
                  : `${r.unmeasuredPublications} of this post's publications were not measured, so the figures below cover only the ${r.measuredPublications} that were.`}
              </SimulatedDataNotice>
            ) : null}
            {r.reachMeasured ? (
              <div className="grid grid-cols-3 gap-3 text-sm sm:grid-cols-5">
                <Figure label="Views" value={formatNumber(r.views)} />
                <Figure label="Likes" value={formatNumber(r.likes)} />
                <Figure label="Comments" value={formatNumber(r.comments)} />
                <Figure label="Shares" value={formatNumber(r.shares)} />
                <Figure label="Saves" value={formatNumber(r.saves)} />
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Where the cost went</CardTitle>
          <CardDescription>
            Rupee cost of every generation this post needed, by kind.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
          <Figure label="Premium video" value={formatInr(r.cogs.premiumVideoInr)} />
          <Figure label="Writing" value={formatInr(r.cogs.llmInr)} />
          <Figure label="Images" value={formatInr(r.cogs.imageInr)} />
          <Figure label="Voice" value={formatInr(r.cogs.ttsInr)} />
          <Figure label="Render" value={formatInr(r.cogs.renderInr)} />
          <Figure label="Translation" value={formatInr(r.cogs.translationInr)} />
        </CardContent>
      </Card>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-muted rounded-lg p-2.5">
      <div className="font-semibold">{value}</div>
      <div className="text-muted-foreground text-xs">{label}</div>
    </div>
  );
}
