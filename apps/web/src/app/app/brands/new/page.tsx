import { requireUser, getWorkspaceContext } from "@/lib/session";
import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/app/onboarding/wizard";

export const metadata = { title: "Add a business" };

export default async function NewBrandPage() {
  const user = await requireUser();
  const { orgs } = await getWorkspaceContext(user.id);
  if (!orgs[0]) redirect("/onboarding");
  return (
    <div className="mx-auto max-w-2xl px-5 sm:px-0">
      <OnboardingWizard userName={user.name ?? ""} additional />
    </div>
  );
}
