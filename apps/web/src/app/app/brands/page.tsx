import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { requireUser, getWorkspaceContext } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/app/empty-state";
import { Progress } from "@/components/ui/misc";
import { labelize } from "@/lib/format";

export const metadata = { title: "Brands" };

export default async function BrandsPage() {
  const user = await requireUser();
  const { brands } = await getWorkspaceContext(user.id);
  return (
    <div>
      <PageHeader
        title="Brands"
        description="Every client or business you manage gets its own Brand Brain, trend scores, content and attribution."
        actions={
          <Button asChild>
            <Link href="/app/brands/new">
              <Plus /> Add brand
            </Link>
          </Button>
        }
      />
      {brands.length === 0 ? (
        <EmptyState
          icon={<Building2 />}
          title="No brands yet"
          description="Add your first brand to start receiving trends and content opportunities."
          action={
            <Button asChild>
              <Link href="/app/brands/new">Add a brand</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {brands.map((b) => (
            <Link key={b.id} href={`/app/b/${b.id}`} className="group">
              <Card className="h-full p-5 transition-shadow group-hover:shadow-md">
                <div className="flex items-start justify-between">
                  <span className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-lg text-base font-bold">
                    {b.name.slice(0, 1)}
                  </span>
                  <span className="text-muted-foreground text-xs">{b.workspace.name}</span>
                </div>
                <h3 className="mt-3 font-semibold">{b.name}</h3>
                <p className="text-muted-foreground text-sm">
                  {labelize(b.industry)} · {b.city ?? "India"}
                </p>
                <div className="mt-4">
                  <div className="text-muted-foreground mb-1 flex justify-between text-xs">
                    <span>Brand Brain</span>
                    <span>{b.brain?.completeness ?? 0}%</span>
                  </div>
                  <Progress value={b.brain?.completeness ?? 0} />
                </div>
                <div className="text-muted-foreground mt-3 flex gap-4 text-xs">
                  <span>{b._count.contentItems} content</span>
                  <span>{b._count.leads} leads</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
