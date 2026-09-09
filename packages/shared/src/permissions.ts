import type { OrgRole } from "./enums";

// Single source of truth for authorization. Everything else calls `can()`.
export const PERMISSIONS = [
  "org:read",
  "org:update",
  "org:delete",
  "org:billing",
  "members:read",
  "members:manage",
  "brand:read",
  "brand:create",
  "brand:update",
  "brand:delete",
  "offering:manage",
  "pillar:manage",
  "performance:record",
  "trend:read",
  "trend:submit",
  "competitor:manage",
  "opportunity:read",
  "opportunity:decide",
  "content:read",
  "content:create",
  "content:update",
  "content:approve",
  "content:schedule",
  "content:publish",
  "analytics:read",
  "lead:read",
  "lead:manage",
  "revenue:read",
  "revenue:manage",
  "integration:manage",
  "credits:consume",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const VIEWER: Permission[] = [
  "org:read",
  "members:read",
  "brand:read",
  "trend:read",
  "opportunity:read",
  "content:read",
  "analytics:read",
  "lead:read",
  "revenue:read",
];

const REVIEWER: Permission[] = [...VIEWER, "opportunity:decide", "content:approve"];

const EDITOR: Permission[] = [
  ...REVIEWER,
  // The catalogue is operational, not brand management. A salon manager keeping the service
  // menu and its prices current is the ordinary case, and EDITOR is the default invite role —
  // so this cannot need `brand:update`, which also carries the Brand Brain, the booking number
  // customers are sent to, identity-consent records and asset uploads.
  //
  // One permission rather than offering:create/update/delete, because the only write path
  // replaces the whole list in a single call and removal is a deactivation that preserves
  // history. Three permissions that can only ever be granted and revoked together are ceremony,
  // not least privilege. Reads already have a narrow home in `brand:read`, which VIEWER holds.
  "offering:manage",
  // Creator Mode's two additions, and the only two it needs. Content pillars are the creator
  // counterpart to the offerings catalogue, and recording how a post actually performed is the
  // creator counterpart to recording revenue — both are an editor's ordinary work, and both are
  // already covered for reads by brand:read and analytics:read.
  "pillar:manage",
  "performance:record",
  "trend:submit",
  "competitor:manage",
  "content:create",
  "content:update",
  "content:schedule",
  "content:publish",
  "lead:manage",
  "revenue:manage",
  "credits:consume",
];

const ADMIN: Permission[] = [
  ...EDITOR,
  "org:update",
  "members:manage",
  "brand:create",
  "brand:update",
  "brand:delete",
  "integration:manage",
  "org:billing",
];

const OWNER: Permission[] = [...ADMIN, "org:delete"];

export const ROLE_PERMISSIONS: Record<OrgRole, ReadonlySet<Permission>> = {
  OWNER: new Set(OWNER),
  ADMIN: new Set(ADMIN),
  EDITOR: new Set(EDITOR),
  REVIEWER: new Set(REVIEWER),
  VIEWER: new Set(VIEWER),
};

export function can(role: OrgRole | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export const ROLE_RANK: Record<OrgRole, number> = {
  OWNER: 5,
  ADMIN: 4,
  EDITOR: 3,
  REVIEWER: 2,
  VIEWER: 1,
};

export function roleAtLeast(role: OrgRole | null | undefined, min: OrgRole): boolean {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[min];
}
