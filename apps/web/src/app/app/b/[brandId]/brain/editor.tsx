"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Globe, Camera as Instagram, RefreshCw, Save, ShieldCheck } from "lucide-react";
import type { BrandBrainInput } from "@growthos/shared";
import { CONTENT_OBJECTIVES, INDUSTRIES, LANGUAGES } from "@growthos/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { api, waitForJob } from "@/lib/fetcher";
import { formatDateTime } from "@/lib/format";

function ListField({
  label,
  value,
  onChange,
  placeholder,
  hint,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Textarea
        value={value.join("\n")}
        onChange={(e) =>
          onChange(
            e.target.value
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
          )
        }
        placeholder={placeholder ?? "One per line"}
        rows={Math.min(6, Math.max(2, value.length + 1))}
      />
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
    </div>
  );
}

export function BrainEditor({
  brandId,
  initial,
  completeness,
  sources,
  canEdit,
  aiDisclosureEnabled,
}: {
  brandId: string;
  initial: BrandBrainInput;
  completeness: number;
  sources: { type: string; ref: string; extractedAt: string; provider?: string }[];
  canEdit: boolean;
  aiDisclosureEnabled: boolean;
}) {
  const router = useRouter();
  const [b, setB] = useState<BrandBrainInput>(initial);
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [disclosure, setDisclosure] = useState(aiDisclosureEnabled);
  const set = <K extends keyof BrandBrainInput>(k: K, v: BrandBrainInput[K]) =>
    setB((prev) => ({ ...prev, [k]: v }));

  async function save() {
    setSaving(true);
    try {
      await api(`/api/brands/${brandId}/brain`, {
        method: "PATCH",
        json: { ...b, aiDisclosureEnabled: disclosure },
      });
      toast.success("Brand Brain saved");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function reExtract() {
    setExtracting(true);
    try {
      const srcs = [
        ...(b.website ? [{ type: "WEBSITE", ref: b.website }] : []),
        ...(b.socialLinks.instagram ? [{ type: "INSTAGRAM", ref: b.socialLinks.instagram }] : []),
        ...(b.brandDescription ? [{ type: "MANUAL", ref: b.brandDescription }] : []),
      ];
      const job = await api<{ id: string }>(`/api/brands/${brandId}/brain/extract`, {
        method: "POST",
        json: { sources: srcs },
      });
      const done = await waitForJob(job.id);
      if (done.status === "SUCCESS") toast.success("Brain refreshed from sources");
      else toast.error(done.error ?? "Extraction failed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Extraction failed");
    } finally {
      setExtracting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Identity</CardTitle>
            <CardDescription>Who you are and what you sell.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Brand name</Label>
              <Input value={b.brandName} onChange={(e) => set("brandName", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Industry</Label>
              <Select value={b.industry} onChange={(e) => set("industry", e.target.value)}>
                {INDUSTRIES.map((i) => (
                  <option key={i.key} value={i.key}>
                    {i.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Sub-industry</Label>
              <Input
                value={b.subIndustry}
                onChange={(e) => set("subIndustry", e.target.value)}
                placeholder="Ayurvedic skincare"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Location (city)</Label>
              <Input value={b.location} onChange={(e) => set("location", e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Description</Label>
              <Textarea
                rows={4}
                value={b.brandDescription}
                onChange={(e) => set("brandDescription", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1">
                <Globe className="size-3.5" /> Website
              </Label>
              <Input value={b.website} onChange={(e) => set("website", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>WhatsApp link / number</Label>
              <Input
                value={b.whatsappLink}
                onChange={(e) => set("whatsappLink", e.target.value)}
                placeholder="https://wa.me/91..."
              />
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1">
                <Instagram className="size-3.5" /> Instagram URL
              </Label>
              <Input
                value={b.socialLinks.instagram ?? ""}
                onChange={(e) =>
                  set("socialLinks", { ...b.socialLinks, instagram: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Price range</Label>
              <Input
                value={b.priceRange}
                onChange={(e) => set("priceRange", e.target.value)}
                placeholder="₹300 – ₹1,500"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Products & services</CardTitle>
            <CardDescription>Name — description — price, one per line.</CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              rows={5}
              value={b.products
                .map((p) => [p.name, p.description, p.price].filter(Boolean).join(" — "))
                .join("\n")}
              onChange={(e) =>
                set(
                  "products",
                  e.target.value
                    .split("\n")
                    .filter((l) => l.trim())
                    .map((l) => {
                      const [name = "", description = "", price = ""] = l
                        .split("—")
                        .map((s) => s.trim());
                      return { name, description, price };
                    }),
                )
              }
              placeholder="Kumkumadi Glow Serum — Saffron night serum — ₹899"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Audience</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <ListField
              label="Target audiences"
              value={b.targetAudiences}
              onChange={(v) => set("targetAudiences", v)}
            />
            <ListField
              label="Pain points"
              value={b.painPoints}
              onChange={(v) => set("painPoints", v)}
            />
            <ListField label="USPs" value={b.usps} onChange={(v) => set("usps", v)} />
            <ListField
              label="Service regions"
              value={b.serviceRegions}
              onChange={(v) => set("serviceRegions", v)}
            />
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Personas (name: description)</Label>
              <Textarea
                rows={3}
                value={b.personas.map((p) => `${p.name}: ${p.description}`).join("\n")}
                onChange={(e) =>
                  set(
                    "personas",
                    e.target.value
                      .split("\n")
                      .filter(Boolean)
                      .map((l) => {
                        const [name = "", ...rest] = l.split(":");
                        return { name: name.trim(), description: rest.join(":").trim() };
                      }),
                  )
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Voice & language</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Brand voice</Label>
              <Input
                value={b.brandVoice}
                onChange={(e) => set("brandVoice", e.target.value)}
                placeholder="Warm, knowledgeable, big-sister energy"
              />
            </div>
            <ListField
              label="Tone words"
              value={b.brandTone}
              onChange={(v) => set("brandTone", v)}
            />
            <ListField
              label="Vocabulary"
              value={b.vocabulary}
              onChange={(v) => set("vocabulary", v)}
            />
            <ListField
              label="Banned words"
              value={b.bannedWords}
              onChange={(v) => set("bannedWords", v)}
            />
            <ListField label="CTAs" value={b.ctas} onChange={(v) => set("ctas", v)} />
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Languages</Label>
              <div className="flex flex-wrap gap-2">
                {Object.values(LANGUAGES).map((l) => {
                  const on = b.languages.includes(l.code);
                  return (
                    <button
                      key={l.code}
                      type="button"
                      disabled={!l.enabled}
                      onClick={() =>
                        set(
                          "languages",
                          on ? b.languages.filter((x) => x !== l.code) : [...b.languages, l.code],
                        )
                      }
                      className={`rounded-full border px-3 py-1 text-xs ${on ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground"} disabled:opacity-40`}
                      title={l.enabled ? undefined : "Coming soon"}
                    >
                      {l.name}{" "}
                      {l.code !== "en" && l.code !== "hinglish" ? (
                        <span className="ml-1 opacity-70">{l.nativeName}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <p className="text-muted-foreground text-xs">
                V1: English, Hindi, Hinglish. Other Indic languages are registered and unlock with a
                provider pack.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Objectives, visuals & safety</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Content objectives</Label>
              <div className="flex flex-wrap gap-2">
                {CONTENT_OBJECTIVES.map((o) => {
                  const on = b.contentObjectives.includes(o);
                  return (
                    <button
                      key={o}
                      type="button"
                      onClick={() =>
                        set(
                          "contentObjectives",
                          on
                            ? b.contentObjectives.filter((x) => x !== o)
                            : [...b.contentObjectives, o],
                        )
                      }
                      className={`rounded-full border px-3 py-1 text-xs ${on ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground"}`}
                    >
                      {o}
                    </button>
                  );
                })}
              </div>
            </div>
            <ListField
              label="Conversion objectives"
              value={b.conversionObjectives}
              onChange={(v) => set("conversionObjectives", v)}
              placeholder="WhatsApp bookings, website orders"
            />
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Visual style</Label>
              <Input value={b.visualStyle} onChange={(e) => set("visualStyle", e.target.value)} />
            </div>
            <ListField
              label="Brand colours (hex)"
              value={b.colors}
              onChange={(v) => set("colors", v)}
              placeholder="#be185d"
            />
            <ListField label="Fonts" value={b.fonts} onChange={(v) => set("fonts", v)} />
            <ListField
              label="Competitors"
              value={b.competitors}
              onChange={(v) => set("competitors", v)}
            />
            <ListField
              label="Brand safety rules"
              value={b.brandSafetyRules}
              onChange={(v) => set("brandSafetyRules", v)}
            />
            <div className="flex items-center justify-between rounded-lg border p-3 sm:col-span-2">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <ShieldCheck className="size-4" /> AI disclosure label
                </div>
                <div className="text-muted-foreground text-xs">
                  Append "AI-assisted content" to captions of generated posts.
                </div>
              </div>
              <Switch checked={disclosure} onCheckedChange={setDisclosure} />
            </div>
          </CardContent>
        </Card>
        {canEdit ? (
          <div className="sticky bottom-4 flex justify-end">
            <Button onClick={save} loading={saving} size="lg" data-testid="brain-save">
              <Save /> Save Brand Brain
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            You have read-only access to the Brand Brain.
          </p>
        )}
      </div>

      <div className="space-y-4">
        <Card className="p-4">
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="font-medium">Completeness</span>
            <span>{completeness}%</span>
          </div>
          <Progress value={completeness} />
          <p className="text-muted-foreground mt-2 text-xs">
            Higher completeness improves trend relevance, hook quality and localization.
          </p>
        </Card>
        <Card className="p-4">
          <div className="text-sm font-medium">Sources</div>
          <div className="mt-2 space-y-2 text-xs">
            {sources.length === 0 ? (
              <p className="text-muted-foreground">No extraction yet.</p>
            ) : (
              sources
                .slice(-5)
                .reverse()
                .map((s, i) => (
                  <div key={i} className="rounded-md border p-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="secondary">{s.type}</Badge>
                      <span className="text-muted-foreground">{formatDateTime(s.extractedAt)}</span>
                    </div>
                    <div className="text-muted-foreground mt-1 truncate">{s.ref}</div>
                  </div>
                ))
            )}
          </div>
          {canEdit ? (
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={reExtract}
              loading={extracting}
            >
              <RefreshCw /> Re-extract from sources
            </Button>
          ) : null}
          <p className="text-muted-foreground mt-2 text-[11px]">
            Adapters ready for Shopify, WooCommerce, Google Business Profile, WhatsApp catalog and
            PDF (need credentials).
          </p>
        </Card>
      </div>
    </div>
  );
}
