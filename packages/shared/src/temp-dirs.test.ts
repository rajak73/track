import { describe, it, expect, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  cleanupManagedTempDirs,
  createManagedTempDir,
  findStaleTempDirs,
  isRemovableTempDir,
  registerManagedTempDir,
  removeTempDir,
  tempDirPath,
} from "./temp-dirs";

const made: string[] = [];
afterEach(() => {
  cleanupManagedTempDirs();
  for (const d of made.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

describe("temp dir safety guard", () => {
  it("accepts only growthos-owned directories directly inside the temp root", () => {
    expect(isRemovableTempDir(path.join(os.tmpdir(), "growthos-itest-123"))).toBe(true);
    expect(isRemovableTempDir(path.join(os.tmpdir(), "growthos-render-Ab9_x"))).toBe(true);
    // Not ours: unknown kind, missing id, foreign name.
    expect(isRemovableTempDir(path.join(os.tmpdir(), "growthos-secrets-1"))).toBe(false);
    expect(isRemovableTempDir(path.join(os.tmpdir(), "growthos-itest-"))).toBe(false);
    expect(isRemovableTempDir(path.join(os.tmpdir(), "vitest-cache"))).toBe(false);
  });

  it("refuses the temp root, the filesystem root and directories outside the temp root", () => {
    expect(isRemovableTempDir(os.tmpdir())).toBe(false);
    expect(isRemovableTempDir("/")).toBe(false);
    expect(isRemovableTempDir("")).toBe(false);
    expect(isRemovableTempDir(path.join(os.homedir(), "growthos-itest-1"))).toBe(false);
    // Nested one level deeper is still not ours to remove.
    expect(isRemovableTempDir(path.join(os.tmpdir(), "sub", "growthos-itest-1"))).toBe(false);
  });

  it("refuses traversal that resolves out of the temp root", () => {
    expect(isRemovableTempDir(path.join(os.tmpdir(), "growthos-itest-1", "..", ".."))).toBe(false);
    expect(isRemovableTempDir(`${os.tmpdir()}/../growthos-itest-1`)).toBe(false);
  });

  it("removeTempDir deletes what it owns and leaves anything else alone", () => {
    const ours = tempDirPath("test", "guard-owned");
    fs.mkdirSync(ours, { recursive: true });
    made.push(ours);
    fs.writeFileSync(path.join(ours, "a.txt"), "x");
    expect(removeTempDir(ours)).toBe(true);
    expect(fs.existsSync(ours)).toBe(false);

    const foreign = path.join(os.tmpdir(), `not-growthos-${process.pid}`);
    fs.mkdirSync(foreign, { recursive: true });
    made.push(foreign);
    expect(removeTempDir(foreign)).toBe(false);
    expect(fs.existsSync(foreign)).toBe(true);
  });
});

describe("managed temp dir lifecycle", () => {
  it("creates, tracks and cleans up a directory with its contents", () => {
    const dir = createManagedTempDir("test", `lifecycle-${process.pid}`);
    made.push(dir);
    fs.mkdirSync(path.join(dir, "nested"), { recursive: true });
    fs.writeFileSync(path.join(dir, "nested", "f.bin"), "payload");
    expect(fs.existsSync(dir)).toBe(true);

    expect(cleanupManagedTempDirs()).toBeGreaterThanOrEqual(1);
    expect(fs.existsSync(dir)).toBe(false);
  });

  it("reuses one directory per id instead of leaving a trail", () => {
    const a = createManagedTempDir("test", "stable-id");
    const b = createManagedTempDir("test", "stable-id");
    made.push(a);
    expect(a).toBe(b);
  });

  it("sanitises ids so a caller cannot build a path outside the temp root", () => {
    const dir = tempDirPath("test", "../../escape");
    expect(path.dirname(path.resolve(dir))).toBe(path.resolve(os.tmpdir()));
    expect(isRemovableTempDir(dir)).toBe(true);
  });

  it("registers an existing directory only when the guard accepts it", () => {
    const ours = tempDirPath("test", "register-me");
    fs.mkdirSync(ours, { recursive: true });
    made.push(ours);
    expect(registerManagedTempDir(ours)).toBe(true);
    expect(registerManagedTempDir(path.join(os.homedir(), "growthos-itest-9"))).toBe(false);
    cleanupManagedTempDirs();
    expect(fs.existsSync(ours)).toBe(false);
  });
});

describe("stale sweep", () => {
  it("reports old growthos directories and skips fresh ones", () => {
    const fresh = createManagedTempDir("test", `fresh-${process.pid}`);
    made.push(fresh);
    fs.writeFileSync(path.join(fresh, "f"), "12345");

    // A directory is stale relative to a clock, so advance the clock rather than the file.
    const later = Date.now() + 2 * 60 * 60 * 1000;
    expect(findStaleTempDirs(60 * 60 * 1000).map((d) => d.path)).not.toContain(fresh);
    const stale = findStaleTempDirs(60 * 60 * 1000, later);
    const hit = stale.find((d) => d.path === fresh);
    expect(hit).toBeDefined();
    expect(hit!.sizeBytes).toBeGreaterThan(0);
  });
});
