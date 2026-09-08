import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { can } from "./permissions";

/**
 * §32. A screen used to decide who may edit by writing the role names out by hand:
 * `["OWNER", "ADMIN", "EDITOR"].includes(ctx.role)`. Offerings need `brand:update`, which an
 * EDITOR does not have — so an editor was shown a form that looked editable and whose every save
 * was rejected by the server.
 *
 * The rule is that a screen asks `can()` rather than re-deriving the matrix. This test is the
 * guard: it fails when a hand-written role list comes back.
 */
const WEB_APP = path.resolve(import.meta.dirname, "../../../apps/web/src");
const ROLE_LIST = /\[\s*"(OWNER|ADMIN|EDITOR|REVIEWER|VIEWER)"[^\]]*\]\s*\.includes\s*\(/;

function tsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...tsxFiles(full));
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

describe("who may edit is decided in one place", () => {
  it("no screen writes its own role list", () => {
    const offenders = tsxFiles(WEB_APP).filter((f) => ROLE_LIST.test(readFileSync(f, "utf8")));
    expect(
      offenders.map((f) => path.relative(WEB_APP, f)),
      "these files re-derive the permission matrix; call can(role, permission) instead",
    ).toEqual([]);
  });

  it("the permissions those screens depend on are the ones the server enforces", () => {
    // Offerings and the Brand Brain are brand configuration, not content.
    expect(can("EDITOR", "brand:update")).toBe(false);
    expect(can("ADMIN", "brand:update")).toBe(true);
    // Content, leads and revenue are an editor's job.
    expect(can("EDITOR", "content:update")).toBe(true);
    expect(can("EDITOR", "lead:manage")).toBe(true);
    expect(can("EDITOR", "revenue:manage")).toBe(true);
    // Approving is a reviewer's job; connecting real accounts is not.
    expect(can("REVIEWER", "content:approve")).toBe(true);
    expect(can("REVIEWER", "content:update")).toBe(false);
    expect(can("EDITOR", "integration:manage")).toBe(false);
  });
});
