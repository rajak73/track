import { redirect } from "next/navigation";
import { requireUser, getWorkspaceContext } from "@/lib/session";

export default async function AppIndex() {
  const user = await requireUser();
  const { brands } = await getWorkspaceContext(user.id);
  if (brands.length === 0) redirect(user.isSuperAdmin ? "/admin" : "/onboarding");
  redirect(`/app/b/${brands[0]!.id}`);
}
