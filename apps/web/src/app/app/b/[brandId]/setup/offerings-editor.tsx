"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Save, Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/fetcher";
import type { VerticalLabels } from "@/lib/vertical";

interface Row {
  name: string;
  description?: string;
  category?: string;
  priceMin: number | null;
  priceMax: number | null;
  durationMin?: number | null;
  popular?: boolean;
}

interface Readiness {
  ready: boolean;
  missing: string[];
}

/**
 * The generic catalogue editor every non-salon vertical uses. It writes to the shared
 * Offering table, so trend scoring, creative briefs, conversions and revenue all read the
 * same rows regardless of what the vertical calls them.
 */
export function OfferingsEditor({
  brandId,
  labels,
  initial,
  categories,
  examples,
  readiness,
  canEdit,
}: {
  brandId: string;
  labels: VerticalLabels;
  initial: Row[];
  categories: string[];
  examples: { name: string; category: string; priceMin?: number; priceMax?: number }[];
  readiness: Readiness;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(initial);
  const [busy, setBusy] = useState(false);
  const single = labels.offeringSingular.toLowerCase();

  function update(i: number, patch: Partial<Row>) {
    setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  function add(seed?: Row) {
    setRows([
      ...rows,
      seed ?? { name: "", category: categories[0], priceMin: null, priceMax: null },
    ]);
  }

  function loadExamples() {
    setRows([
      ...rows,
      ...examples
        .filter((e) => !rows.some((r) => r.name.toLowerCase() === e.name.toLowerCase()))
        .map((e) => ({
          name: e.name,
          category: e.category,
          priceMin: e.priceMin ?? null,
          priceMax: e.priceMax ?? null,
        })),
    ]);
  }

  async function save() {
    setBusy(true);
    try {
      await api(`/api/brands/${brandId}/offerings`, {
        method: "PUT",
        json: {
          offerings: rows
            .filter((r) => r.name.trim())
            .map((r) => ({
              name: r.name.trim(),
              description: r.description || undefined,
              category: r.category || undefined,
              priceMin: r.priceMin,
              priceMax: r.priceMax,
              durationMin: r.durationMin ?? undefined,
              popular: r.popular ?? false,
            })),
        },
      });
      toast.success(`${labels.offerings} saved`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="offerings-editor">
      {!readiness.ready ? (
        <Card>
          <CardContent className="pt-5 text-sm">
            <div className="mb-1 font-medium">Not ready to publish yet</div>
            <ul className="text-muted-foreground list-disc space-y-0.5 pl-5 text-xs">
              {readiness.missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>
            {labels.offerings}{" "}
            <Badge variant="outline" className="ml-1">
              {rows.length}
            </Badge>
          </CardTitle>
          {canEdit ? (
            <div className="flex gap-2">
              {examples.length ? (
                <Button variant="ghost" size="sm" onClick={loadExamples}>
                  <Wand2 /> Examples
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={() => add()} data-testid="add-offering">
                <Plus /> Add {single}
              </Button>
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3">
          {rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Add at least three {labels.offerings.toLowerCase()} with real prices. Prices are what
              make attributed revenue meaningful.
            </p>
          ) : null}
          {rows.map((r, i) => (
            <div key={i} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-12">
              <div className="space-y-1.5 sm:col-span-4">
                <Label>Name</Label>
                <Input
                  value={r.name}
                  disabled={!canEdit}
                  onChange={(e) => update(i, { name: e.target.value })}
                  data-testid={`offering-name-${i}`}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-3">
                <Label>Category</Label>
                <Select
                  value={r.category ?? ""}
                  disabled={!canEdit}
                  onChange={(e) => update(i, { category: e.target.value })}
                >
                  <option value="">—</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c.toLowerCase().replace(/_/g, " ")}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Price from (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={r.priceMin ?? ""}
                  disabled={!canEdit}
                  onChange={(e) =>
                    update(i, { priceMin: e.target.value === "" ? null : Number(e.target.value) })
                  }
                  data-testid={`offering-price-${i}`}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Price to (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={r.priceMax ?? ""}
                  disabled={!canEdit}
                  onChange={(e) =>
                    update(i, { priceMax: e.target.value === "" ? null : Number(e.target.value) })
                  }
                />
              </div>
              <div className="flex items-end sm:col-span-1">
                {canEdit ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setRows(rows.filter((_, idx) => idx !== i))}
                    aria-label={`Remove ${r.name || single}`}
                  >
                    <Trash2 />
                  </Button>
                ) : null}
              </div>
              <div className="space-y-1.5 sm:col-span-12">
                <Label>What a customer gets (optional)</Label>
                <Textarea
                  rows={2}
                  value={r.description ?? ""}
                  disabled={!canEdit}
                  onChange={(e) => update(i, { description: e.target.value })}
                />
              </div>
            </div>
          ))}
          {canEdit ? (
            <Button onClick={save} loading={busy} data-testid="save-offerings">
              <Save /> Save {labels.offerings.toLowerCase()}
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <p className="text-muted-foreground text-xs">
        Deactivating a {single} keeps historical {labels.conversions.toLowerCase()} attached to it,
        so past revenue never changes when you edit this list.
      </p>
    </div>
  );
}
