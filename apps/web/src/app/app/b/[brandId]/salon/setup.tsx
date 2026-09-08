"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Circle, Plus, Save, Trash2 } from "lucide-react";
import {
  SALON_SERVICE_CATEGORIES,
  SALON_SERVICE_CATEGORY_LABELS,
  SALON_SERVICE_TEMPLATES,
  normalizeWhatsappNumber,
  priceLabel,
  type SalonProfile,
  type SalonService,
} from "@growthos/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/fetcher";
import { cn } from "@/lib/utils";

interface Readiness {
  ready: boolean;
  score: number;
  items: { key: string; label: string; done: boolean; required: boolean; hint: string }[];
}

const EMPTY_SERVICE: SalonService = { name: "", category: "HAIR", priceMin: 0, popular: false };

export function SalonSetup({
  brandId,
  initial,
  readiness,
  canEdit,
  canEditDestination,
}: {
  brandId: string;
  initial: SalonProfile;
  readiness: Readiness;
  /** Keeping the menu current — an editor's job. */
  canEdit: boolean;
  /** Moving the number every tracked customer is sent to — an owner's or admin's. */
  canEditDestination: boolean;
}) {
  const router = useRouter();
  const [p, setP] = useState<SalonProfile>(initial);
  const [saving, setSaving] = useState(false);
  const waValid = !p.bookingWhatsapp || Boolean(normalizeWhatsappNumber(p.bookingWhatsapp));

  async function save() {
    setSaving(true);
    try {
      await api(`/api/brands/${brandId}/salon-profile`, { method: "PATCH", json: p });
      toast.success("Salon setup saved");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  const setService = (i: number, patch: Partial<SalonService>) =>
    setP({ ...p, services: p.services.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Service menu</CardTitle>
            <CardDescription>
              Real services with real prices. Content names these directly, and manual bookings are
              checked against them.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {p.services.length === 0 ? (
              <div className="rounded-lg border border-dashed p-4 text-sm">
                <p className="text-muted-foreground">
                  No services yet. Start from a typical salon menu and edit the prices.
                </p>
                {canEdit ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => setP({ ...p, services: [...SALON_SERVICE_TEMPLATES] })}
                    data-testid="salon-use-template"
                  >
                    Use starter menu
                  </Button>
                ) : null}
              </div>
            ) : null}
            {p.services.map((s, i) => (
              <div
                key={i}
                className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_150px_110px_110px_auto]"
              >
                <Input
                  value={s.name}
                  placeholder="Service name"
                  disabled={!canEdit}
                  onChange={(e) => setService(i, { name: e.target.value })}
                  data-testid={`service-name-${i}`}
                />
                <Select
                  value={s.category}
                  disabled={!canEdit}
                  onChange={(e) =>
                    setService(i, { category: e.target.value as SalonService["category"] })
                  }
                >
                  {SALON_SERVICE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {SALON_SERVICE_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  min={0}
                  value={s.priceMin || ""}
                  placeholder="₹ from"
                  disabled={!canEdit}
                  onChange={(e) => setService(i, { priceMin: Number(e.target.value) })}
                  data-testid={`service-price-${i}`}
                />
                <Input
                  type="number"
                  min={0}
                  value={s.priceMax ?? ""}
                  placeholder="₹ to"
                  disabled={!canEdit}
                  onChange={(e) =>
                    setService(i, { priceMax: e.target.value ? Number(e.target.value) : undefined })
                  }
                />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setService(i, { popular: !s.popular })}
                    className={cn(
                      "rounded-md border px-2 py-1 text-[11px] font-medium",
                      s.popular
                        ? "border-primary bg-primary/10 text-primary"
                        : "text-muted-foreground",
                    )}
                    title="Popular services are featured first in content"
                  >
                    Popular
                  </button>
                  {canEdit ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Remove service"
                      onClick={() => setP({ ...p, services: p.services.filter((_, j) => j !== i) })}
                    >
                      <Trash2 className="text-muted-foreground" />
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
            {canEdit ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setP({ ...p, services: [...p.services, { ...EMPTY_SERVICE }] })}
                data-testid="salon-add-service"
              >
                <Plus /> Add service
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bookings & offers</CardTitle>
            <CardDescription>
              Every tracked CTA sends customers to this number. Attribution depends on it.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Booking WhatsApp number</Label>
              <Input
                value={p.bookingWhatsapp}
                placeholder="98765 43210"
                disabled={!canEditDestination}
                onChange={(e) => setP({ ...p, bookingWhatsapp: e.target.value })}
                data-testid="salon-whatsapp"
              />
              {/* Never render a control that cannot be saved. Editing the menu and moving the
                  number customers are sent to are different jobs, so they are gated separately
                  and the reason is stated rather than left to be discovered on save. */}
              {canEdit && !canEditDestination ? (
                <p className="text-muted-foreground text-xs" data-testid="destination-locked">
                  Only an owner or admin can change where customers are sent. Ask them if this
                  number is wrong.
                </p>
              ) : null}
              {!waValid ? (
                <p className="text-destructive text-xs">
                  Enter a valid 10-digit Indian mobile number.
                </p>
              ) : p.bookingWhatsapp ? (
                <p className="text-muted-foreground text-xs">
                  Customers land on wa.me/{normalizeWhatsappNumber(p.bookingWhatsapp)} with a
                  booking reference pre-filled.
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label>Current offer (optional)</Label>
              <Input
                value={p.offers[0]?.title ?? ""}
                placeholder="20% off keratin this month"
                disabled={!canEdit}
                onChange={(e) =>
                  setP({
                    ...p,
                    offers: e.target.value
                      ? [
                          {
                            title: e.target.value,
                            details: p.offers[0]?.details ?? "",
                            validTill: p.offers[0]?.validTill ?? "",
                          },
                        ]
                      : [],
                  })
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Visual proof you already have</CardTitle>
            <CardDescription>
              Real assets keep Reels off premium generation credits — the router prefers them.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            {(
              [
                ["beforeAfter", "Before / after sets"],
                ["serviceFootage", "Service video clips"],
                ["interior", "Salon interior shots"],
                ["team", "Team photos"],
                ["testimonials", "Customer testimonials"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label>{label}</Label>
                <Input
                  type="number"
                  min={0}
                  value={p.assetInventory[key]}
                  disabled={!canEdit}
                  onChange={(e) =>
                    setP({
                      ...p,
                      assetInventory: {
                        ...p.assetInventory,
                        [key]: Math.max(0, Number(e.target.value)),
                      },
                    })
                  }
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Customer claims & testimonials</CardTitle>
            <CardDescription>
              Anything used in a creative must be verifiable or it is labelled as supplied by you.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Textarea
              rows={3}
              disabled={!canEdit}
              placeholder={'One per line, e.g. "Best keratin in Jubilee Hills — Anjali"'}
              value={p.claims
                .map((c) => (c.author ? `${c.text} — ${c.author}` : c.text))
                .join("\n")}
              onChange={(e) =>
                setP({
                  ...p,
                  claims: e.target.value
                    .split("\n")
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((l) => {
                      const [text = "", author = ""] = l.split("—").map((x) => x.trim());
                      return { text, author, verified: false, evidenceUrl: "" };
                    }),
                })
              }
            />
            <p className="text-muted-foreground text-xs">
              These appear in content marked as supplied by the business, never as a
              GrowthOS-verified statistic.
            </p>
          </CardContent>
        </Card>

        {canEdit ? (
          <div className="sticky bottom-4 flex justify-end">
            <Button
              onClick={save}
              loading={saving}
              disabled={!waValid}
              size="lg"
              data-testid="salon-save"
            >
              <Save /> Save salon setup
            </Button>
          </div>
        ) : null}
      </div>

      <div className="space-y-4">
        <Card className="p-4">
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="font-medium">Pilot readiness</span>
            <span>{readiness.score}%</span>
          </div>
          <Progress value={readiness.score} />
          <ul className="mt-3 space-y-2">
            {readiness.items.map((i) => (
              <li key={i.key} className="flex gap-2 text-xs">
                {i.done ? (
                  <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
                )}
                <div>
                  <div
                    className={cn("font-medium", i.done && "text-muted-foreground line-through")}
                  >
                    {i.label}
                    {i.required ? null : (
                      <Badge variant="muted" className="ml-1">
                        optional
                      </Badge>
                    )}
                  </div>
                  {!i.done ? <div className="text-muted-foreground">{i.hint}</div> : null}
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-4 text-xs">
          <div className="text-sm font-semibold">Your menu at a glance</div>
          <div className="mt-2 space-y-1">
            {p.services.slice(0, 8).map((s, i) => (
              <div key={i} className="flex justify-between gap-2">
                <span className="truncate">
                  {s.name || "Untitled"}
                  {s.popular ? " ★" : ""}
                </span>
                <span className="text-muted-foreground shrink-0">
                  {s.priceMin ? priceLabel(s) : "—"}
                </span>
              </div>
            ))}
            {p.services.length === 0 ? (
              <p className="text-muted-foreground">Nothing added yet.</p>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
