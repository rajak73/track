import {
  Camera as Instagram,
  Play as Youtube,
  MessageCircle,
  ShoppingBag,
  CreditCard,
  Webhook,
} from "lucide-react";
import { listSocialAccounts, authorizeBrand, aiStatus, withMediaUrls } from "@growthos/core";
import { getWhatsAppProvider, getBillingProvider } from "@growthos/integrations";
import { prisma } from "@growthos/db";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/app/status-badge";
import { ConnectAccount, DisconnectAccount, WhatsAppPanel, AssetUploader } from "./actions";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Integrations" };

export default async function IntegrationsPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "brand:read");
  const [accounts, messages, assets] = await Promise.all([
    listSocialAccounts(user.id, brandId),
    prisma.whatsAppMessage.findMany({
      where: { brandId },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.mediaAsset
      .findMany({
        where: { brandId, source: { in: ["UPLOAD", "SEED"] } },
        orderBy: { createdAt: "desc" },
        take: 12,
      })
      .then(withMediaUrls),
  ]);
  const canManage = ["OWNER", "ADMIN"].includes(ctx.role);
  const ai = aiStatus();
  const wa = getWhatsAppProvider().name;
  const billing = getBillingProvider().name;
  const meta = Boolean(process.env.META_APP_ID);
  const yt = Boolean(process.env.YOUTUBE_CLIENT_ID);
  return (
    <div>
      <PageHeader
        title="Integrations"
        description="Everything works in mock mode without credentials. Add keys in .env to switch a provider to live — same interface, same state machine."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Social accounts</CardTitle>
            <CardDescription>
              Instagram and YouTube publishing. Facebook and LinkedIn publishers are architected for
              V1.1.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {accounts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
              >
                <div className="flex items-center gap-3">
                  {a.platform === "INSTAGRAM" ? (
                    <Instagram className="size-5 text-pink-600" />
                  ) : (
                    <Youtube className="size-5 text-red-600" />
                  )}
                  <div>
                    <div className="font-medium">@{a.handle}</div>
                    <div className="text-muted-foreground text-xs">
                      {a.followers.toLocaleString("en-IN")} followers ·{" "}
                      {a.providerKind === "MOCK" ? "mock publisher" : "live"} · synced{" "}
                      {a.lastSyncAt ? formatDateTime(a.lastSyncAt) : "never"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={a.status} />
                  {canManage && a.status === "CONNECTED" ? (
                    <DisconnectAccount brandId={brandId} accountId={a.id} />
                  ) : null}
                </div>
              </div>
            ))}
            {canManage ? (
              <ConnectAccount brandId={brandId} metaLive={meta} youtubeLive={yt} />
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageCircle className="size-4 text-emerald-600" /> WhatsApp approvals{" "}
              <Badge variant={wa === "cloud" ? "success" : "warning"}>
                {wa === "cloud" ? "Cloud API" : "Mock"}
              </Badge>
            </CardTitle>
            <CardDescription>
              Daily digest of opportunities; owners reply "approve 1" or tap buttons. Inbound
              webhook: /api/webhooks/whatsapp
            </CardDescription>
          </CardHeader>
          <CardContent>
            <WhatsAppPanel
              brandId={brandId}
              number={ctx.brand.brain?.whatsappLink?.replace(/\D/g, "") ?? ""}
              messages={messages.map((m) => ({
                id: m.id,
                direction: m.direction,
                body: m.body,
                status: m.status,
                createdAt: m.createdAt.toISOString(),
              }))}
              canManage={canManage}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Brand assets</CardTitle>
            <CardDescription>
              Uploaded images and videos are used before any AI generation. PNG/JPG/WebP/MP4/MOV up
              to 25 MB; type is sniffed server-side.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {assets.map((a) => (
                <div key={a.id} className="bg-muted aspect-square overflow-hidden rounded-md">
                  {a.kind === "IMAGE" || a.kind === "LOGO" ? (
                    <img src={a.url} alt={a.label ?? ""} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[10px]">
                      {a.kind}
                    </div>
                  )}
                </div>
              ))}
            </div>
            {canManage ? <AssetUploader brandId={brandId} /> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Providers</CardTitle>
            <CardDescription>Adapter status from environment configuration.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
            {[
              ["LLM", ai.llm, ai.llm !== "mock"],
              ["Image generation", ai.image, ai.image !== "mock"],
              ["Video generation", ai.video, ai.video !== "mock"],
              ["Speech (TTS)", ai.speech, ai.speech !== "mock"],
              ["Translation", ai.translation, ai.translation !== "mock"],
              ["Instagram Graph", meta ? "meta" : "mock", meta],
              ["YouTube Data API", yt ? "google" : "mock", yt],
              ["WhatsApp", wa, wa === "cloud"],
              ["Billing", billing.toLowerCase(), billing === "RAZORPAY"],
              [
                "Storage",
                process.env.STORAGE_DRIVER === "s3" ? "s3/r2" : "local",
                process.env.STORAGE_DRIVER === "s3",
              ],
              ["Rendering", "sharp + ffmpeg", true],
            ].map(([label, name, live]) => (
              <div
                key={label as string}
                className="flex items-center justify-between rounded-md border px-3 py-2"
              >
                <span>{label as string}</span>
                <Badge variant={live ? "success" : "warning"}>{name as string}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Commerce & lead sources</CardTitle>
            <CardDescription>
              Adapters ready; connect when credentials are available. Webhooks work today.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [
                ShoppingBag,
                "Shopify",
                "Orders → revenue events (order.paid). Needs SHOPIFY_API_KEY.",
              ],
              [ShoppingBag, "WooCommerce", "Orders → revenue events. Needs WOOCOMMERCE_KEY."],
              [
                CreditCard,
                "Razorpay",
                "payment.captured → revenue + billing. Needs RAZORPAY keys.",
              ],
              [
                Webhook,
                "Custom webhook",
                "Signed JSON to /api/webhooks/leads and /revenue. Works now.",
              ],
            ].map(([Icon, name, desc]) => {
              const I = Icon as typeof ShoppingBag;
              return (
                <div key={name as string} className="rounded-lg border p-3">
                  <I className="text-primary size-4" />
                  <div className="mt-2 text-sm font-medium">{name as string}</div>
                  <p className="text-muted-foreground mt-1 text-xs">{desc as string}</p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
