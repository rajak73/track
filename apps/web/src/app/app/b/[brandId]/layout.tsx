import { notFound } from "next/navigation";
import { authorizeBrand } from "@growthos/core";
import { AppError } from "@growthos/shared";
import { requireUser } from "@/lib/session";

export default async function BrandLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ brandId: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  try {
    await authorizeBrand(user.id, brandId, "brand:read");
  } catch (err) {
    if (err instanceof AppError) notFound();
    throw err;
  }
  return <>{children}</>;
}
