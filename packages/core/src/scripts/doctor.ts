/**
 * Environment preflight for GrowthOS development (`pnpm doctor`).
 *
 * Verification on this project fails in confusing ways when the environment is wrong rather
 * than the code: a full boot volume surfaces as a build error, a stopped Postgres as a test
 * error. Doctor answers those questions up front, in one screen, before anything expensive
 * runs. With `--clean-temp` it also removes GrowthOS's own stale scratch directories — and
 * only those, via the shared guard in @growthos/shared.
 */
import { config } from "dotenv";
import path from "node:path";
import os from "node:os";
import { execFileSync, execSync } from "node:child_process";
import { statfsSync } from "node:fs";
import { findStaleTempDirs, removeTempDir } from "@growthos/shared/temp-dirs";

config({ path: path.resolve(process.cwd(), ".env") });

const CLEAN = process.argv.includes("--clean-temp");
/** Below this, a production build plus an E2E run is not safe to start. */
const DISK_WARN_GB = 8;
const DISK_FAIL_GB = 3;

type Status = "OK" | "WARN" | "FAIL";
const rows: { status: Status; name: string; detail: string }[] = [];
const add = (status: Status, name: string, detail: string) => {
  rows.push({ status, name, detail });
};

const gb = (bytes: number) => bytes / 1024 ** 3;
const fmtGb = (bytes: number) => `${gb(bytes).toFixed(1)} GB`;
const fmtMb = (bytes: number) => `${(bytes / 1024 ** 2).toFixed(1)} MB`;

function tryExec(cmd: string, args: string[]): string | null {
  try {
    return execFileSync(cmd, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

// ---- disk -------------------------------------------------------------------------------
let freeBytes = 0;
try {
  const fsStat = statfsSync(process.cwd());
  freeBytes = fsStat.bavail * fsStat.bsize;
  const free = gb(freeBytes);
  add(
    free < DISK_FAIL_GB ? "FAIL" : free < DISK_WARN_GB ? "WARN" : "OK",
    "Disk free",
    free < DISK_WARN_GB
      ? `${fmtGb(freeBytes)} — a clean build plus E2E wants ~${DISK_WARN_GB} GB. Try pnpm clean:cache && pnpm clean:temp.`
      : fmtGb(freeBytes),
  );
} catch (err) {
  add("WARN", "Disk free", `could not measure: ${(err as Error).message}`);
}

// ---- stale scratch directories ----------------------------------------------------------
const stale = findStaleTempDirs(CLEAN ? 0 : 60 * 60 * 1000);
const staleBytes = stale.reduce((a, d) => a + d.sizeBytes, 0);
if (stale.length === 0) {
  add("OK", "Temp dirs", "no stale GrowthOS scratch directories");
} else if (CLEAN) {
  const removed = stale.filter((d) => removeTempDir(d.path)).length;
  add("OK", "Temp dirs", `removed ${removed}/${stale.length} (${fmtMb(staleBytes)} reclaimed)`);
} else {
  add(
    "WARN",
    "Temp dirs",
    `${stale.length} stale in ${os.tmpdir()} holding ${fmtMb(staleBytes)} — pnpm clean:temp`,
  );
}

// ---- runtimes ---------------------------------------------------------------------------
const nodeMajor = Number(process.versions.node.split(".")[0]);
add(nodeMajor >= 20 ? "OK" : "FAIL", "Node", `v${process.versions.node} (needs >= 20.9)`);
const pnpmV = tryExec("pnpm", ["--version"]);
add(pnpmV ? "OK" : "FAIL", "pnpm", pnpmV ?? "not on PATH");

// ---- ffmpeg -----------------------------------------------------------------------------
try {
  const { resolveFfmpeg } = await import("@growthos/rendering");
  const bin = resolveFfmpeg();
  const ver = bin ? tryExec(bin, ["-version"])?.split("\n")[0] : null;
  add(bin ? "OK" : "FAIL", "ffmpeg", ver ?? "not resolvable — video rendering will fail");
} catch (err) {
  add("WARN", "ffmpeg", `probe failed: ${(err as Error).message}`);
}

// ---- Postgres ---------------------------------------------------------------------------
const dbUrl = process.env.DATABASE_URL;
const testDbUrl =
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/growthos_test";
for (const [name, url] of [
  ["Postgres (dev)", dbUrl],
  ["Postgres (test)", testDbUrl],
] as const) {
  if (!url) {
    add("FAIL", name, "DATABASE_URL is not set");
    continue;
  }
  try {
    execSync(`psql "${url}" -tAc "SELECT 1"`, { stdio: ["ignore", "pipe", "ignore"] });
    add("OK", name, new URL(url).pathname.replace("/", "") + " reachable");
  } catch {
    add("FAIL", name, `cannot connect to ${new URL(url).pathname.replace("/", "")}`);
  }
}

// ---- Redis ------------------------------------------------------------------------------
const redisUrl = process.env.REDIS_URL;
if (!redisUrl) {
  add("WARN", "Redis", "REDIS_URL unset — jobs run inline (fine for unit/integration, not E2E)");
} else {
  const pong = tryExec("redis-cli", ["-u", redisUrl, "ping"]);
  add(
    pong === "PONG" ? "OK" : "FAIL",
    "Redis",
    pong === "PONG" ? `${redisUrl} reachable` : "no PONG",
  );
}

// ---- configuration ----------------------------------------------------------------------
// The same validation the web and worker entrypoints boot against, so a half-configured
// provider is found here rather than at deploy time. Blockers and warnings are written by
// validateConfig() and never contain a value.
try {
  const { validateConfig, describeConfig, currentEnvironment } = await import("@growthos/shared");
  const report = validateConfig();
  add(
    report.ok ? "OK" : "FAIL",
    `Config (${currentEnvironment()})`,
    report.ok ? describeConfig(report) : `${report.blockers.length} blocker(s)`,
  );
  for (const b of report.blockers) add("FAIL", "Config blocker", b);
  for (const w of report.warnings) add("WARN", "Config warning", w);
} catch (err) {
  add("WARN", "Config", `could not validate: ${(err as Error).message}`);
}

// ---- providers --------------------------------------------------------------------------
try {
  const { getProviderHealth } = await import("../provider-health");
  for (const p of getProviderHealth()) {
    // MOCK is the honest, expected local state — it is not a problem to fix.
    add(
      p.state === "ERROR" ? "FAIL" : "OK",
      `Provider: ${p.label}`,
      `${p.state} (${p.activeProvider})`,
    );
  }
} catch (err) {
  add("WARN", "Providers", `could not read health: ${(err as Error).message}`);
}

// ---- report -----------------------------------------------------------------------------
console.log("\nGROWTHOS DOCTOR\n");
const width = Math.max(...rows.map((r) => r.name.length));
for (const r of rows) {
  const tag = r.status === "OK" ? "  ok " : r.status === "WARN" ? " warn" : " FAIL";
  console.log(`${tag}  ${r.name.padEnd(width)}  ${r.detail}`);
}

const fails = rows.filter((r) => r.status === "FAIL");
const warns = rows.filter((r) => r.status === "WARN");
console.log(`\n${fails.length} failing, ${warns.length} warning, ${rows.length} checks\n`);
if (fails.length) {
  console.error("Doctor found blocking problems. Fix them before running verification.\n");
  process.exit(1);
}
