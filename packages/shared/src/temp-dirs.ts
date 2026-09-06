/**
 * Ownership and lifecycle for the temporary directories GrowthOS creates.
 *
 * Tests and renders need scratch space, and scratch space that is only cleaned up by hand is
 * not cleaned up at all: a full boot volume shows up later as unrelated-looking build and test
 * failures. Every temp directory therefore goes through this module, which knows how to remove
 * exactly the directories GrowthOS made and refuses to touch anything else.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Shared prefix for every directory GrowthOS is allowed to remove. */
export const TEMP_PREFIX = "growthos-";

/**
 * The directory families GrowthOS creates. The list is closed on purpose: a name outside it is
 * not ours, so the guard below will not delete it even if it sits in the temp root.
 */
export const TEMP_KINDS = ["itest", "test", "render", "e2e"] as const;
export type TempKind = (typeof TEMP_KINDS)[number];

const NAME_RE = new RegExp(`^${TEMP_PREFIX}(${TEMP_KINDS.join("|")})-[A-Za-z0-9._-]+$`);

/** Resolves symlinks where possible so /var/folders and /private/var/folders compare equal. */
function real(p: string): string {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

/**
 * The single safety guard: true only for a directory this module may delete.
 *
 * A removable directory must be named `growthos-<kind>-<id>` and sit *directly* inside the OS
 * temp root. That rejects the temp root itself, anything outside it, and any traversal built
 * from `..`, because the path is resolved before its parent is compared.
 */
export function isRemovableTempDir(target: string): boolean {
  if (!target) return false;
  const resolved = path.resolve(target);
  if (!NAME_RE.test(path.basename(resolved))) return false;
  return real(path.dirname(resolved)) === real(os.tmpdir());
}

/** Absolute path for a managed directory of the given kind. Does not create it. */
export function tempDirPath(kind: TempKind, id: string | number): string {
  const safeId = String(id).replace(/[^A-Za-z0-9._-]/g, "-");
  return path.join(os.tmpdir(), `${TEMP_PREFIX}${kind}-${safeId}`);
}

const managed = new Set<string>();
let hooksInstalled = false;

/**
 * Removes one directory, but only if the guard accepts it.
 *
 * Returns whether the directory is gone, so a caller that passed something unexpected finds
 * out rather than assuming success.
 */
export function removeTempDir(target: string): boolean {
  if (!isRemovableTempDir(target)) return false;
  try {
    fs.rmSync(target, { recursive: true, force: true });
    managed.delete(path.resolve(target));
    return true;
  } catch {
    return false;
  }
}

/** Removes every directory registered in this process. Safe to call more than once. */
export function cleanupManagedTempDirs(): number {
  let removed = 0;
  for (const dir of [...managed]) if (removeTempDir(dir)) removed++;
  return removed;
}

/**
 * Arms cleanup for normal exit and for interruption.
 *
 * The signal handler re-raises after removing itself so Node's default action (or vitest's own
 * handler) still runs — cleaning up must not change how the process terminates. A SIGKILL or a
 * hard OOM kill cannot be intercepted; `findStaleTempDirs` is the sweep for that case.
 */
function installHooks(): void {
  if (hooksInstalled) return;
  hooksInstalled = true;
  process.once("exit", () => {
    cleanupManagedTempDirs();
  });
  for (const sig of ["SIGINT", "SIGTERM"] as const) {
    const onSignal = () => {
      cleanupManagedTempDirs();
      process.off(sig, onSignal);
      process.kill(process.pid, sig);
    };
    process.on(sig, onSignal);
  }
}

/**
 * Creates a managed temp directory and registers it for automatic cleanup.
 *
 * The id makes the path deterministic (a worker pid, say) so repeated calls in one process
 * reuse a single directory instead of leaving a trail of them.
 */
export function createManagedTempDir(kind: TempKind, id: string | number): string {
  const dir = tempDirPath(kind, id);
  fs.mkdirSync(dir, { recursive: true });
  managed.add(path.resolve(dir));
  installHooks();
  return dir;
}

/** Registers an already-created directory for cleanup. Ignores anything the guard rejects. */
export function registerManagedTempDir(target: string): boolean {
  if (!isRemovableTempDir(target)) return false;
  managed.add(path.resolve(target));
  installHooks();
  return true;
}

export interface StaleTempDir {
  path: string;
  sizeBytes: number;
  ageMs: number;
}

/**
 * Finds GrowthOS temp directories left behind by an earlier run — the residue of a crash or a
 * kill, which no in-process handler could have cleaned. `minAgeMs` keeps the sweep from
 * deleting the directories a concurrently running test suite is still using.
 */
export function findStaleTempDirs(minAgeMs = 60 * 60 * 1000, now = Date.now()): StaleTempDir[] {
  const root = os.tmpdir();
  let names: string[];
  try {
    names = fs.readdirSync(root);
  } catch {
    return [];
  }
  const out: StaleTempDir[] = [];
  for (const name of names) {
    const full = path.join(root, name);
    if (!isRemovableTempDir(full)) continue;
    let stat: fs.Stats;
    try {
      stat = fs.statSync(full);
    } catch {
      continue;
    }
    if (!stat.isDirectory()) continue;
    const ageMs = now - stat.mtimeMs;
    if (ageMs < minAgeMs) continue;
    out.push({ path: full, sizeBytes: dirSize(full), ageMs });
  }
  return out.sort((a, b) => b.sizeBytes - a.sizeBytes);
}

function dirSize(dir: string): number {
  let total = 0;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) total += dirSize(full);
    else if (e.isFile()) {
      try {
        total += fs.statSync(full).size;
      } catch {
        /* raced with cleanup */
      }
    }
  }
  return total;
}
