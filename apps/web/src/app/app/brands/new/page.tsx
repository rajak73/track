import { requireUser, getWorkspaceContext } from "@/lib/session";
import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/app/onboarding/wizard";

export const metadata = { title: "Add brand" };

export default async function NewBrandPage() {
  const user = await requireUser();
  const { orgs } = await getWorkspaceContext(user.id);
  const org = orgs[0];
  if (!org) redirect("/onboarding");
  return (
    <div className="mx-auto max-w-2xl">
      <OnboardingWizard
        userName={user.name ?? ""}
        existingOrg={{ id: org.id, name: org.name, type: org.type }}
      />
    </div>
  );
}
