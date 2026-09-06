"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, Check, Globe, Camera as Instagram, Sparkles } from "lucide-react";
import { INDIAN_CITIES, VERTICAL_STATUS_LABELS, verticalRegistry } from "@growthos/shared";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { api, waitForJob } from "@/lib/fetcher";

type Org = { id: string; name: string; type: string };

export function OnboardingWizard({
  userName,
  existingOrg,
}: {
  userName: string;
  existingOrg: Org | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState(existingOrg ? 2 : 1);
  const [org, setOrg] = useState<Org | null>(existingOrg);
  const [orgName, setOrgName] = useState(
    existingOrg?.name ?? (userName ? `${userName.split(" ")[0]}'s team` : ""),
  );
  const [orgType, setOrgType] = useState<"AGENCY" | "BRAND">("BRAND");
  const [brand, setBrand] = useState({
    name: "",
    vertical: "SALON",
    industry: "salon",
    city: "Mumbai",
    website: "",
    instagramHandle: "",
    description: "",
    primaryLanguage: "en",
  });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  async function createOrg() {
    setBusy(true);
    try {
      const created = await api<Org>("/api/organizations", {
        method: "POST",
        json: { name: orgName, type: orgType },
      });
      setOrg(created);
      setStep(2);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create organization");
    } finally {
      setBusy(false);
    }
  }

  async function createBrandAndTeach() {
    if (!org) return;
    setBusy(true);
    try {
      setProgress("Creating brand…");
      const b = await api<{ id: string }>("/api/brands", {
        method: "POST",
        json: {
          organizationId: org.id,
          ...brand,
          website: brand.website || undefined,
          instagramHandle: brand.instagramHandle || undefined,
          description: brand.description || undefined,
        },
      });
      setProgress("Teaching the Brand Brain (website, Instagram, description)…");
      const sources = [
        ...(brand.website ? [{ type: "WEBSITE", ref: brand.website }] : []),
        ...(brand.instagramHandle ? [{ type: "INSTAGRAM", ref: brand.instagramHandle }] : []),
        ...(brand.description ? [{ type: "MANUAL", ref: brand.description }] : []),
      ];
      const job = await api<{ id: string }>(`/api/brands/${b.id}/brain/extract`, {
        method: "POST",
        json: { sources },
      });
      const done = await waitForJob(job.id);
      if (done.status !== "SUCCESS")
        toast.warning("Extraction had issues; you can refine the Brand Brain manually.");
      setProgress("Scoring Indian trends for your brand and preparing first ideas…");
      const rec = await api<{ id: string }>(`/api/brands/${b.id}/opportunities/generate`, {
        method: "POST",
        json: { limit: 6 },
      });
      await waitForJob(rec.id);
      toast.success("Your Brand Brain is ready");
      router.push(`/app/b/${b.id}/opportunities`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <div>
      <div className="mb-8 flex items-center gap-3 text-sm">
        {["Organization", "Your brand", "Brand Brain"].map((label, i) => {
          const n = i + 1;
          const done = step > n;
          const active = step === n;
          return (
            <div key={label} className="flex items-center gap-2">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${done ? "bg-emerald-500 text-white" : active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                {done ? <Check className="size-3.5" /> : n}
              </span>
              <span className={active ? "font-medium" : "text-muted-foreground"}>{label}</span>
              {n < 3 ? <span className="bg-border mx-1 h-px w-6" /> : null}
            </div>
          );
        })}
      </div>

      {step === 1 ? (
        <Card className="p-6">
          <h1 className="text-xl font-semibold">Set up your organization</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Agencies manage many client brands; a single business manages its own.
          </p>
          <div className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="orgName">Organization name</Label>
              <Input
                id="orgName"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Bharat Growth Collective"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(["BRAND", "AGENCY"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setOrgType(t)}
                  className={`rounded-lg border p-4 text-left text-sm transition-colors ${orgType === t ? "border-primary bg-primary/5" : "hover:bg-accent"}`}
                >
                  <div className="font-medium">
                    {t === "BRAND" ? "I run a business" : "I run an agency"}
                  </div>
                  <div className="text-muted-foreground mt-1 text-xs">
                    {t === "BRAND"
                      ? "One brand, your own accounts"
                      : "Multiple client brands in one workspace"}
                  </div>
                </button>
              ))}
            </div>
            <Button
              onClick={createOrg}
              loading={busy}
              disabled={orgName.trim().length < 2}
              className="w-full"
              data-testid="onboarding-create-org"
            >
              Continue <ArrowRight />
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card className="p-6">
          <h1 className="text-xl font-semibold">Add your first brand</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            We'll build a Brand Brain from your website, Instagram and description. Everything is
            editable later.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bname">Brand name</Label>
              <Input
                id="bname"
                value={brand.name}
                onChange={(e) => setBrand({ ...brand, name: e.target.value })}
                placeholder="Aura Botanicals"
                data-testid="brand-name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="industry">Business type</Label>
              <Select
                id="industry"
                value={brand.vertical}
                onChange={(e) => {
                  const v = verticalRegistry.get(e.target.value);
                  setBrand({ ...brand, vertical: v.key, industry: v.industryKeys[0] ?? "other" });
                }}
                data-testid="vertical-select"
              >
                {verticalRegistry.selectable().map((v) => (
                  <option key={v.key} value={v.key}>
                    {v.label} · {VERTICAL_STATUS_LABELS[v.status]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="city">City</Label>
              <Select
                id="city"
                value={brand.city}
                onChange={(e) => setBrand({ ...brand, city: e.target.value })}
              >
                {INDIAN_CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="website" className="flex items-center gap-1">
                <Globe className="size-3.5" /> Website
              </Label>
              <Input
                id="website"
                value={brand.website}
                onChange={(e) => setBrand({ ...brand, website: e.target.value })}
                placeholder="https://yourbrand.in"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ig" className="flex items-center gap-1">
                <Instagram className="size-3.5" /> Instagram handle
              </Label>
              <Input
                id="ig"
                value={brand.instagramHandle}
                onChange={(e) => setBrand({ ...brand, instagramHandle: e.target.value })}
                placeholder="@yourbrand"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lang">Primary content language</Label>
              <Select
                id="lang"
                value={brand.primaryLanguage}
                onChange={(e) => setBrand({ ...brand, primaryLanguage: e.target.value })}
              >
                <option value="en">English</option>
                <option value="hinglish">Hinglish</option>
                <option value="hi">Hindi</option>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="desc">Describe the business</Label>
              <Textarea
                id="desc"
                value={brand.description}
                onChange={(e) => setBrand({ ...brand, description: e.target.value })}
                placeholder="What you sell, who buys it, what makes you different, price range…"
                rows={4}
                data-testid="brand-description"
              />
            </div>
          </div>
          {progress ? (
            <div className="bg-primary/5 text-primary mt-5 flex items-center gap-2 rounded-lg p-3 text-sm">
              <Sparkles className="size-4 animate-pulse" /> {progress}
            </div>
          ) : null}
          <Button
            onClick={createBrandAndTeach}
            loading={busy}
            disabled={brand.name.trim().length < 2}
            className="mt-5 w-full"
            data-testid="onboarding-create-brand"
          >
            Build my Brand Brain <ArrowRight />
          </Button>
        </Card>
      ) : null}
    </div>
  );
}
