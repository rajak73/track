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

function listening() {
  try {
    return execFileSync("lsof", ["-ti", `:${port}`], { encoding: "utf8" })
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return []; // lsof exits non-zero when nothing is listening
  }
}

function signal(targets, sig) {
  for (const pid of targets) {
    try {
      process.kill(Number(pid), sig);
      console.log(`freed port ${port} (${sig} to pid ${pid})`);
    } catch {
      /* already gone */
    }
  }
}

signal(pids, "SIGTERM");

/**
 * Then actually wait for the socket, and escalate if it does not close.
 *
 * This used to send SIGTERM once and busy-spin on lsof with no sleep and no escalation. A Next
 * server that ignores or is slow to handle SIGTERM therefore survived the whole loop, and
 * Playwright's reuseExistingServer adopted the dying process on the next run — every test then
 * failed in under a second against a server that was on its way out. That looks exactly like a
 * broken product and is not one; it cost several phantom failures before it was spotted.
 */
const started = Date.now();
let escalated = false;
while (Date.now() - started < 20_000) {
  const still = listening();
  if (!still.length) break;
  if (!escalated && Date.now() - started > 5_000) {
    signal(still, "SIGKILL");
    escalated = true;
  }
  // Sleep without pulling in a timer: a blocking wait is what this script wants.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
}

/**
 * Whatever is on the port now, make sure it is us.
 *
 * A different project's dev server on the same port is the worst version of this failure,
 * because it answers. Playwright's reuseExistingServer adopts it happily, every test then runs
 * against somebody else's application, and the output is a wall of timeouts and "element not
 * found" that looks exactly like the product being broken. That cost hours before anyone thought
 * to read the page title.
 */
const survivors = listening();
if (survivors.length) {
  let title = "";
  try {
    // curl rather than fetch, to match how this script already talks to the system and to keep
    // it runnable under the plain-script lint config.
    const html = execFileSync("curl", ["-s", "-m", "4", `http://localhost:${port}/login`], {
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    });
    title = html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "";
  } catch {
    /* it is listening but not answering; the message below still applies */
  }
  const foreign = title && !/growthos/i.test(title);
  console.error(
    foreign
      ? `port ${port} is serving a different application (“${title}”), not GrowthOS.\n` +
          `Playwright would run the whole suite against it. Stop that server, or set E2E_PORT ` +
          `to a free port:  E2E_PORT=3210 pnpm test:e2e:batched`
      : `port ${port} is still in use and could not be freed — Playwright would adopt it.\n` +
          `Find the owner with: lsof -nP -iTCP:${port} -sTCP:LISTEN`,
  );
  process.exit(1);
}
