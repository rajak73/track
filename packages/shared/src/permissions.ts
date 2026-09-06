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
