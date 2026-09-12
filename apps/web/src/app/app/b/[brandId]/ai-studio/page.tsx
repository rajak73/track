import { requireBrand, requireUser } from "@/lib/session";
import { AiStudioWorkspace } from "./workspace";

export const metadata = { title: "AI Studio" };

export default async function AiStudioPage({ params }: { params: Promise<{ brandId: string }> }) {
  const user = await requireUser();
  const { brandId } = await params;
  await requireBrand(user.id, brandId);

  return <AiStudioWorkspace />;
}
