import {
  Camera as Instagram,
  Play as Youtube,
  MessageCircle,
  ShoppingBag,
  CreditCard,
  Webhook,
} from "lucide-react";
import {
  listSocialAccounts,
  authorizeBrand,
  getOwnerFacingProviders,
  withMediaUrls,
} from "@growthos/core";
import { getWhatsAppProvider } from "@growthos/integrations";
import { prisma } from "@growthos/db";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/app/status-badge";
import { ProviderStateBadge } from "@/components/app/provider-state";
import { ConnectAccount, DisconnectAccount, WhatsAppPanel, AssetUploader } from "./actions";
import { formatDateTime } from "@/lib/format";
import { can } from "@growthos/shared";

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
  const canManage = can(ctx.role, "integration:manage");
  // One source of truth for provider reality — the same function the doctor script and the
  // operator console read, rather than a second hand-maintained list that drifts from it.
  const ownerProviders = getOwnerFacingProviders();
  const wa = getWhatsAppProvider().name;
  const meta = Boolean(process.env.META_APP_ID);
  const yt = Boolean(process.env.YOUTUBE_CLIENT_ID);
  return (
    <div>
      <PageHeader
        title="Connections"
        description="Link the accounts your customers already use. Anything not connected yet still works — GrowthOS prepares the post and you publish it yourself."
      />
      <div className="grid gap-6 *:min-w-0 lg:grid-cols-2">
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
                {/* min-w-0 on the growing side, shrink-0 on the fixed side — the pair the
                    provider rows below already use. Without it a flex item refuses to shrink
                    below its content, and this row ran 5px past a 390px screen on CI's font
                    metrics while fitting with 4px to spare on a Mac. A layout that depends on
                    which machine rendered it is a layout that is not doing its job. */}
                <div className="flex min-w-0 items-center gap-3">
                  {a.platform === "INSTAGRAM" ? (
                    <Instagram className="size-5 shrink-0 text-pink-600" />
                  ) : (
                    <Youtube className="size-5 shrink-0 text-red-600" />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-medium">@{a.handle}</div>
                    {/* §51. This read "1,200 followers · mock publisher". Neither the number nor
                        the phrase meant anything true to her: a demo connection has never spoken
                        to Instagram, so it knows nothing about her audience. */}
                    <div className="text-muted-foreground text-xs">
                      {a.providerKind === "MOCK"
                        ? "Demo connection — nothing is posted to the real account"
                        : `${a.followers.toLocaleString("en-IN")} followers · synced ${
                            a.lastSyncAt ? formatDateTime(a.lastSyncAt) : "never"
                          }`}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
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
              <MessageCircle className="size-4 text-emerald-600" /> Approve ideas on WhatsApp{" "}
              <Badge variant={wa === "cloud" ? "success" : "warning"}>
                {wa === "cloud" ? "Connected" : "Not connected"}
              </Badge>
            </CardTitle>
            <CardDescription>
              {wa === "cloud"
                ? 'We send you a message each day with the ideas waiting for you. Reply "approve 1" and we start making it.'
                : 'Once connected, we will send you a message each day with the ideas waiting for you, and you reply "approve 1". Until then, approve them here in Blitz.'}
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
              Your own photos and videos are always used before anything is generated — they are
              what make a reel look like your salon. JPG, PNG, WebP, MP4 or MOV, up to 25 MB each.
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
            <CardTitle>What GrowthOS can do for you right now</CardTitle>
            <CardDescription>
              Each line says what the feature does for your business and whether it is actually
              switched on. Nothing here is guessed — it reflects what the app is really using.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            {/* §51. The owner-facing wording, not the operator's. `detail` names environment
                variables — useful to whoever can fix it, and to her it is only plumbing. */}
            {ownerProviders.map((p) => (
              <div
                key={p.key}
                className="flex items-start justify-between gap-3 rounded-md border px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="font-medium">{p.label}</div>
                  <div className="text-muted-foreground text-xs">{p.what}</div>
                  <div className="text-muted-foreground mt-1 text-xs">{p.meaning}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <ProviderStateBadge state={p.state} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Where your sales can come from</CardTitle>
            <CardDescription>
              If you already sell through one of these, we can count those sales as revenue against
              the content that brought the customer in — without you typing them.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 *:min-w-0 sm:grid-cols-2 lg:grid-cols-4">
            {/* §51. This said "Needs SHOPIFY_API_KEY" and "payment.captured → revenue". Both are
                true and neither is a sentence a salon owner can do anything with. */}
            {[
              [
                ShoppingBag,
                "Shopify",
                "Your Shopify orders become revenue against the reel that earned them. Not connected yet.",
              ],
              [ShoppingBag, "WooCommerce", "Same for a WooCommerce store. Not connected yet."],
              [
                CreditCard,
                "Razorpay",
                "Payments confirm themselves instead of you recording them by hand. Not connected yet.",
              ],
              [
                Webhook,
                "Your own system",
                "If you already have software that knows about your bookings, it can send them to us. Ask us to set this up.",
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
