import { getToday } from "@growthos/core";
import { requireBrand, requireUser } from "@/lib/session";
import { Today } from "@/components/app/today";

export const metadata = { title: "Today" };

/**
 * Today (simplicity pass §3).
 *
 * One screen for both modes. The dashboard this replaces had a business branch and a creator
 * branch because it was showing each mode's metrics; Today shows each mode's *next action*, and
 * that has the same shape in both — an idea, a button, and a quiet line of outcomes.
 */
export default async function TodayPage({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);
  const data = await getToday(user.id, brandId);
  return <Today data={data} base={`/app/b/${brandId}`} />;
}
