import {
  getContentItem,
  listSocialAccounts,
  authorizeBrand,
  trackingUrl,
  isDemoMode,
} from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { ContentEditor } from "./editor";

export const metadata = { title: "Content" };

export default async function ContentPage({
  params,
}: {
  params: Promise<{ brandId: string; contentId: string }>;
}) {
  const user = await requireUser();
  const { brandId, contentId } = await params;
  await requireBrand(user.id, brandId);
  const ctx = await authorizeBrand(user.id, brandId, "content:read");
  const [item, accounts] = await Promise.all([
    getContentItem(user.id, brandId, contentId),
    listSocialAccounts(user.id, brandId),
  ]);
  const json = JSON.parse(JSON.stringify(item)) as Parameters<typeof ContentEditor>[0]["item"];
  return (
    <ContentEditor
      brandId={brandId}
      item={json}
      accounts={accounts
        .filter((a) => a.status === "CONNECTED")
        .map((a) => ({ id: a.id, platform: a.platform, handle: a.handle }))}
      role={ctx.role}
      timezone={ctx.brand.timezone}
      trackingBase={trackingUrl("")}
      languages={ctx.brand.brain?.languages ?? ["en"]}
      demoMode={isDemoMode()}
      mode={ctx.brand.mode}
    />
  );
}
