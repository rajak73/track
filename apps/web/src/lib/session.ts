import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@growthos/db";
import { listBrandsForUser, listUserOrganizations, sessionMatchesPassword } from "@growthos/core";
import { UnauthorizedError } from "@growthos/shared";
import { auth } from "./auth";

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  isSuperAdmin: boolean;
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const row = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      isSuperAdmin: true,
      passwordHash: true,
    },
  });
  if (!row) return null;
  // A session opened before the latest password change (e.g. a reset after a suspected
  // compromise) is no longer valid. This also retires sessions issued before the marker existed.
  if (!sessionMatchesPassword((session.user as { pwf?: unknown }).pwf, row.passwordHash))
    return null;
  const { passwordHash: _omit, ...user } = row;
  return user;
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireApiUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export const getWorkspaceContext = cache(async (userId: string) => {
  const [orgs, brands] = await Promise.all([
    listUserOrganizations(userId),
    listBrandsForUser(userId),
  ]);
  return { orgs, brands };
});

import { notFound } from "next/navigation";
import { authorizeBrand } from "@growthos/core";
import { AppError, type Permission } from "@growthos/shared";

/** Page-level brand guard: authorization failures (and cross-tenant ids) become a 404 page, never a 500. */
export const requireBrand = cache(
  async (userId: string, brandId: string, permission: Permission = "brand:read") => {
    try {
      return await authorizeBrand(userId, brandId, permission);
    } catch (err) {
      if (err instanceof AppError && (err.status === 404 || err.status === 403)) notFound();
      throw err;
    }
  },
);
