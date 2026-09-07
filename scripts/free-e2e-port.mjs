/**
 * Retires anything still listening on the E2E port before Playwright starts.
 *
 * Playwright's reuseExistingServer means a server left over from an earlier run is silently
 * adopted. If the app was rebuilt since, that server serves HTML referencing chunk hashes that
 * no longer exist, and the whole suite fails with timeouts and "Loading chunk N failed" — a
 * failure that looks like a product bug and is not one. Freeing the port makes `pnpm test:e2e`
 * start from a known state every time.
 */
import { execFileSync } from "node:child_process";

const port = process.env.E2E_PORT ?? "3100";
if (process.env.E2E_BASE_URL) process.exit(0); // testing a server someone else owns

let pids = [];
try {
  pids = execFileSync("lsof", ["-ti", `:${port}`], { encoding: "utf8" })
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
} catch {
  process.exit(0); // lsof exits non-zero when nothing is listening
}

for (const pid of pids) {
  try {
    process.kill(Number(pid), "SIGTERM");
    console.log(`freed port ${port} (retired pid ${pid})`);
  } catch {
    /* already gone */
  }
}

// Give the socket a moment to close so Playwright does not race it.
const deadline = Date.now() + 15_000;
while (Date.now() < deadline) {
  try {
    execFileSync("lsof", ["-ti", `:${port}`], { stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    break; // nothing listening any more
  }
}
