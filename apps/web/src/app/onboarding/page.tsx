import { redirect } from "next/navigation";
import { requireUser, getWorkspaceContext } from "@/lib/session";
import { OnboardingWizard } from "./wizard";

export const metadata = { title: "Set up your business" };

export default async function OnboardingPage() {
  const user = await requireUser();
  const { brands } = await getWorkspaceContext(user.id);
  // Already has a workspace: nothing to set up.
  if (brands.length > 0) redirect(`/app/b/${brands[0]!.id}`);
  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6 sm:py-12">
      <OnboardingWizard userName={user.name ?? ""} />
    </div>
  );
}
