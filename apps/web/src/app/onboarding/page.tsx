import { redirect } from "next/navigation";
import { requireUser, getWorkspaceContext } from "@/lib/session";
import { OnboardingWizard } from "./wizard";

export const metadata = { title: "Onboarding" };

export default async function OnboardingPage() {
  const user = await requireUser();
  const { orgs, brands } = await getWorkspaceContext(user.id);
  if (brands.length > 0) redirect(`/app/b/${brands[0]!.id}`);
  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <OnboardingWizard
        userName={user.name ?? ""}
        existingOrg={orgs[0] ? { id: orgs[0].id, name: orgs[0].name, type: orgs[0].type } : null}
      />
    </div>
  );
}
