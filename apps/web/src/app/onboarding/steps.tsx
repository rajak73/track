"use client";
import { ExternalLink } from "lucide-react";
import type { VerticalField } from "@growthos/shared";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

/**
 * Renders one question the vertical asked for (pilot UX §2, §31).
 *
 * The component knows about field TYPES, never about salons. A salon's booking number and a D2C
 * brand's store URL come through here identically; the difference lives in the vertical registry.
 */
export function VerticalFieldInput({
  field,
  value,
  error,
  onChange,
}: {
  field: VerticalField;
  value: string;
  error?: string | null;
  onChange: (v: string) => void;
}) {
  const id = `field-${field.key}`;
  const describedBy = [error ? `${id}-error` : null, field.hint ? `${id}-hint` : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {field.label}
        {!field.required ? (
          <span className="text-muted-foreground ml-1 font-normal">(optional)</span>
        ) : null}
      </Label>

      {field.type === "textarea" ? (
        <Textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
        />
      ) : (
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          // The right keyboard on a phone, chosen by what we are actually asking for.
          type={field.type === "number" ? "number" : field.type === "phone" ? "tel" : "text"}
          inputMode={
            field.type === "phone" ? "tel" : field.type === "number" ? "decimal" : undefined
          }
          autoComplete={field.type === "phone" ? "tel" : field.type === "url" ? "url" : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
        />
      )}

      {/* Why we are asking, inline — not hidden in a tooltip a touch user can never open (§28). */}
      {field.hint ? (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          {field.hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-destructive text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Lets the owner check where her customers will actually land, before she finishes onboarding
 * (§10). A malformed number that only surfaces weeks later as a dead link is the failure this
 * prevents.
 */
export function WhatsappPreview({
  preview,
}: {
  preview: { normalized: string; link: string } | null;
}) {
  if (!preview) return null;
  return (
    <div className="bg-muted rounded-lg border p-3 text-sm" data-testid="whatsapp-preview">
      <p className="font-medium">Customers will open a chat with +{preview.normalized}</p>
      <p className="text-muted-foreground mt-1 text-xs">
        Tap to check it opens the right WhatsApp account.
      </p>
      <Button asChild size="sm" variant="outline" className="mt-2">
        <a
          href={preview.link}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="test-whatsapp"
        >
          Test this link <ExternalLink />
        </a>
      </Button>
    </div>
  );
}

export interface OfferingDraft {
  name: string;
  category?: string;
  priceMin?: number | null;
  priceMax?: number | null;
}

/**
 * A repeatable list, not a table (§30). Adding a service on a phone should feel like adding a
 * contact, not like editing a spreadsheet.
 */
export function OfferingList({
  label,
  categories,
  offerings,
  onChange,
}: {
  label: { singular: string; plural: string };
  categories: string[];
  offerings: OfferingDraft[];
  onChange: (next: OfferingDraft[]) => void;
}) {
  const update = (i: number, patch: Partial<OfferingDraft>) =>
    onChange(offerings.map((o, idx) => (idx === i ? { ...o, ...patch } : o)));

  return (
    <div className="space-y-3" data-testid="offering-list">
      {offerings.map((o, i) => (
        <div key={i} className="space-y-2 rounded-lg border p-3">
          <div className="space-y-1.5">
            <Label htmlFor={`offering-name-${i}`}>{label.singular} name</Label>
            <Input
              id={`offering-name-${i}`}
              value={o.name}
              onChange={(e) => update(i, { name: e.target.value })}
              placeholder={`e.g. ${label.singular === "Service" ? "Haircut & styling" : label.singular}`}
              data-testid={`offering-name-${i}`}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor={`offering-min-${i}`}>Price from (₹)</Label>
              <Input
                id={`offering-min-${i}`}
                type="number"
                inputMode="decimal"
                value={o.priceMin ?? ""}
                onChange={(e) =>
                  update(i, { priceMin: e.target.value === "" ? null : Number(e.target.value) })
                }
                placeholder="500"
                data-testid={`offering-min-${i}`}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`offering-max-${i}`}>Up to (₹)</Label>
              <Input
                id={`offering-max-${i}`}
                type="number"
                inputMode="decimal"
                value={o.priceMax ?? ""}
                onChange={(e) =>
                  update(i, { priceMax: e.target.value === "" ? null : Number(e.target.value) })
                }
                placeholder="800"
              />
            </div>
          </div>
          {categories.length ? (
            <div className="space-y-1.5">
              <Label htmlFor={`offering-cat-${i}`}>Type</Label>
              <Select
                id={`offering-cat-${i}`}
                value={o.category ?? categories[0]}
                onChange={(e) => update(i, { category: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c.charAt(0) + c.slice(1).toLowerCase().replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange(offerings.filter((_, idx) => idx !== i))}
            data-testid={`offering-remove-${i}`}
          >
            Remove
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        onClick={() => onChange([...offerings, { name: "", priceMin: null, priceMax: null }])}
        data-testid="offering-add"
      >
        Add {label.singular.toLowerCase()}
      </Button>
    </div>
  );
}
