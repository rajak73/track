import { listContent, authorizeBrand } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { CalendarView } from "./calendar-view";

export const metadata = { title: "Calendar" };

export default async function CalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<{ month?: string; view?: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const sp = await searchParams;
  const ctx = await authorizeBrand(user.id, brandId, "content:read");
  const items = await listContent(user.id, brandId);
  return (
    <div>
      <PageHeader
        title="Content calendar"
        description={`Times shown in ${ctx.brand.timezone}. Drag isn't needed — use reschedule from any card.`}
      />
      <CalendarView
        brandId={brandId}
        timezone={ctx.brand.timezone}
        month={sp.month}
        view={sp.view === "list" ? "list" : "month"}
        items={items.map((i) => ({
          id: i.id,
          title: i.currentVersion?.hook || i.title,
          status: i.status,
          format: i.format,
          language: i.currentVersion?.language ?? i.language,
          scheduledAt: i.scheduledAt?.toISOString() ?? null,
          createdAt: i.createdAt.toISOString(),
          publishedAt: i.publishedAt?.toISOString() ?? null,
          platforms: i.publications.map((p) => p.platform),
        }))}
      />
    </div>
  );
}
