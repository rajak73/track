"use client";
import { useRouter } from "next/navigation";
import { CONTENT_FORMATS } from "@growthos/shared";
import { Select } from "@/components/ui/input";
import { labelize } from "@/lib/format";

export function AnalyticsFilters({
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
    router.push(`/app/b/${brandId}/analytics?${params.toString()}`);
  }
  return (
    <div className="mb-5 flex flex-wrap gap-2">
      <Select
        value={current.days ?? "30"}
        onChange={(e) => update({ days: e.target.value })}
        className="w-36"
      >
        <option value="7">Last 7 days</option>
        <option value="30">Last 30 days</option>
        <option value="90">Last 90 days</option>
        <option value="365">Last year</option>
      </Select>
      <Select
        value={current.platform ?? ""}
        onChange={(e) => update({ platform: e.target.value || undefined })}
        className="w-36"
      >
        <option value="">All platforms</option>
        <option value="INSTAGRAM">Instagram</option>
        <option value="YOUTUBE">YouTube</option>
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
      <Select
        value={current.format ?? ""}
        onChange={(e) => update({ format: e.target.value || undefined })}
        className="w-44"
      >
        <option value="">All formats</option>
        {CONTENT_FORMATS.map((f) => (
          <option key={f} value={f}>
            {labelize(f)}
          </option>
        ))}
      </Select>
    </div>
  );
}
