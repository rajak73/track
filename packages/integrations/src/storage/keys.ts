import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Tenant-isolated storage keys (production activation §7, §42).
 *
 * Every object written by GrowthOS lives under a path that names its owner, so authorization
 * is a property of the key itself and one tenant can never read another's media by guessing.
 *
 *   org/<organizationId>/brand/<brandId>/<scope>/<name>
 *
 * `public/` is the one deliberate exception: media that an external platform must fetch
 * during API publishing. Nothing is written there unless a caller asks for it explicitly.
 */
export const STORAGE_SCOPES = [
  "uploads",
  "renders",
  "previews",
  "exports",
  "tmp",
  "brand",
] as const;
export type StorageScope = (typeof STORAGE_SCOPES)[number];

export interface TenantKeyInput {
  organizationId: string;
  brandId: string;
  scope: StorageScope;
  /** Optional sub-path, e.g. [contentItemId, versionId]. Each segment is sanitised. */
  parts?: string[];
  /** File name including extension. Sanitised. */
  name: string;
}

/**
 * Rejects rather than rewrites. Silently stripping "../" from an id would quietly move the
 * object into a *different* tenant's prefix, which is worse than failing the write.
 */
function segment(value: string): string {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(value))
    throw new Error(`Invalid storage path segment: ${JSON.stringify(value.slice(0, 40))}`);
  return value;
}

function fileName(value: string): string {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}$/.test(value) || value.includes(".."))
    throw new Error(`Invalid storage file name: ${JSON.stringify(value.slice(0, 40))}`);
  return value;
}

export function tenantMediaKey(input: TenantKeyInput): string {
  const sub = (input.parts ?? []).map(segment);
  return [
    "org",
    segment(input.organizationId),
    "brand",
    segment(input.brandId),
    input.scope,
    ...sub,
    fileName(input.name),
  ].join("/");
}

/** Deliberately world-readable path, for platform publishing handoff only. */
export function publicMediaKey(name: string, token: string): string {
  return `public/${segment(token)}/${fileName(name)}`;
}

export interface ParsedKey {
  organizationId: string | null;
  brandId: string | null;
  scope: string | null;
  /** True when the key is under the deliberate public prefix. */
  isPublic: boolean;
  /** True for keys written before tenant-scoped paths existed. */
  isLegacy: boolean;
}

/** Works out who owns an object from its key, including the legacy layouts. */
export function parseStorageKey(key: string): ParsedKey {
  const parts = key.split("/").filter(Boolean);
  if (parts[0] === "public")
    return { organizationId: null, brandId: null, scope: null, isPublic: true, isLegacy: false };
  if (parts[0] === "org" && parts[2] === "brand" && parts[1] && parts[3])
    return {
      organizationId: parts[1],
      brandId: parts[3],
      scope: parts[4] ?? null,
      isPublic: false,
      isLegacy: false,
    };
  // Brand-scoped layout written before organization ids were part of the path. Still owned,
  // still authorized — the brand id is right there in the key.
  if (parts[0] === "brands" && parts[1])
    return {
      organizationId: null,
      brandId: parts[1],
      scope: parts[2] ?? null,
      isPublic: false,
      isLegacy: true,
    };
  return { organizationId: null, brandId: null, scope: null, isPublic: false, isLegacy: true };
}

function signingSecret(): string {
  const secret = process.env.TOKEN_ENCRYPTION_KEY ?? process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required to sign media URLs");
  return secret;
}

/**
 * Signs a key for time-limited access without a session — used where an external platform
 * must fetch the media itself, and for share links.
 */
export function signStorageKey(key: string, expiresAtSec: number): string {
  return createHmac("sha256", signingSecret())
    .update(`${key}:${expiresAtSec}`)
    .digest("base64url")
    .slice(0, 43);
}

export function verifyStorageSignature(
  key: string,
  expiresAtSec: number,
  signature: string,
  now = Math.floor(Date.now() / 1000),
): boolean {
  if (!Number.isFinite(expiresAtSec) || expiresAtSec < now) return false;
  const expected = Buffer.from(signStorageKey(key, expiresAtSec));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
