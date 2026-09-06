export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function round(n: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export function safeDiv(a: number, b: number): number {
  return b === 0 ? 0 : a / b;
}

export function formatInr(amount: number, opts: { compact?: boolean } = {}): string {
  if (opts.compact) {
    if (amount >= 1_00_00_000) return `₹${round(amount / 1_00_00_000, 2)}Cr`;
    if (amount >= 1_00_000) return `₹${round(amount / 1_00_000, 2)}L`;
    if (amount >= 1000) return `₹${round(amount / 1000, 1)}K`;
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(n: number): string {
  if (n >= 1_00_00_000) return `${round(n / 1_00_00_000, 1)}Cr`;
  if (n >= 1_00_000) return `${round(n / 1_00_000, 1)}L`;
  if (n >= 1000) return `${round(n / 1000, 1)}K`;
  return String(Math.round(n));
}

export function percent(n: number, digits = 0): string {
  return `${round(n * 100, digits)}%`;
}

export function hoursBetween(a: Date, b: Date): number {
  return Math.abs(b.getTime() - a.getTime()) / 36e5;
}

export function randomCode(len = 8): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < len; i++) out += alphabet[(bytes[i] ?? 0) % alphabet.length];
  return out;
}

export function assertNever(x: never): never {
  throw new Error(`Unexpected value: ${String(x)}`);
}

export function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const k of keys) out[k] = obj[k];
  return out;
}

export function isSafeRedirect(url: string): boolean {
  // Only allow same-origin relative paths that don't start with "//" (protocol-relative)
  return url.startsWith("/") && !url.startsWith("//") && !url.includes("\\");
}
