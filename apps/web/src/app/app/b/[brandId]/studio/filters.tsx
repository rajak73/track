"use client";
import { useRouter } from "next/navigation";
import { CONTENT_FORMATS, CONTENT_STATUSES } from "@growthos/shared";
import { Select } from "@/components/ui/input";
import { labelize } from "@/lib/format";

export function StudioFilters({
  brandId,
  current,
}: {
  brandId: string;
  current: Record<string, string | undefined>;
}) {
  const router = useRouter();
  function update(next: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...current, ...next })) if (v) params.set(k, v);
    router.push(`/app/b/${brandId}/studio?${params.toString()}`);
  }
  return (
    <div className="mb-5 flex flex-wrap gap-2">
      <Select
        value={current.status ?? ""}
        onChange={(e) => update({ status: e.target.value || undefined })}
        className="w-44"
      >
        <option value="">All statuses</option>
        {CONTENT_STATUSES.map((s) => (
          <option key={s} value={s}>
            {labelize(s)}
          </option>
        ))}
      </Select>
      <Select
        value={current.format ?? ""}
        onChange={(e) => update({ format: e.target.value || undefined })}
        className="w-44"
      >
        <option value="">All formats</option>
        {CONTENT_FORMATS.map((s) => (
          <option key={s} value={s}>
            {labelize(s)}
          </option>
        ))}
      </Select>
      <Select
        value={current.language ?? ""}
        onChange={(e) => update({ language: e.target.value || undefined })}
        className="w-36"
      >
        <option value="">All languages</option>
        <option value="en">English</option>
        <option value="hinglish">Hinglish</option>
        <option value="hi">Hindi</option>
      </Select>
    </div>
  );
}
