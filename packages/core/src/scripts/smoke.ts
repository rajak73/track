/**
 * Read-only smoke test for a deployed GrowthOS (production activation §63).
 *
 *   BASE=https://staging.growthos.in pnpm smoke:staging
 *
 * Answers one question: is this deployment actually serving the product? It writes nothing and
 * touches no customer data, so it is safe to run against any environment at any time.
 */
import { config } from "dotenv";
import path from "node:path";
config({ path: path.resolve(process.cwd(), ".env") });

const BASE = (process.env.BASE ?? process.env.APP_URL ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);
const TIMEOUT_MS = 20_000;

type Status = "ok" | "warn" | "fail";
const rows: { status: Status; name: string; detail: string }[] = [];
const add = (status: Status, name: string, detail: string) => rows.push({ status, name, detail });

async function get(pathname: string, opts: { redirect?: "follow" | "manual" } = {}) {
  const started = Date.now();
  const res = await fetch(`${BASE}${pathname}`, {
    redirect: opts.redirect ?? "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return { res, ms: Date.now() - started };
}

async function check(name: string, pathname: string, expect: (r: Response) => string | null) {
  try {
    const { res, ms } = await get(pathname);
    const problem = expect(res);
    if (problem) add("fail", name, `${problem} (${res.status}, ${ms}ms)`);
    else add("ok", name, `${res.status} in ${ms}ms`);
    return res;
  } catch (err) {
    add("fail", name, err instanceof Error ? err.message : String(err));
    return null;
  }
}

console.log(`\nGROWTHOS SMOKE — ${BASE}\n`);

// The pages an unauthenticated visitor must always get.
await check("Homepage", "/", (r) => (r.ok ? null : "did not return 200"));
await check("Login page", "/login", (r) => (r.ok ? null : "did not return 200"));

// Liveness and readiness. Readiness reflects real dependencies, so a failure here is real.
const health = await check("Health", "/api/health", (r) => (r.ok ? null : "unhealthy"));
if (health?.ok) {
  const body = (await health.json().catch(() => null)) as {
    db?: string;
    jobDriver?: string;
    ai?: { mode?: string };
  } | null;
  if (body) {
    add(body.db === "ok" ? "ok" : "fail", "Database", `db=${body.db ?? "unknown"}`);
    add("ok", "Job driver", String(body.jobDriver ?? "unknown"));
    // Mock providers are legitimate in staging; they must simply be visible.
    add(
      body.ai?.mode === "mock" ? "warn" : "ok",
      "AI providers",
      `mode=${body.ai?.mode ?? "unknown"}`,
    );
  }
}
await check("Liveness", "/api/health/live", (r) => (r.ok ? null : "not live"));
await check("Readiness", "/api/health/ready", (r) => (r.ok ? null : "not ready"));

// Customer media must stay private without a session.
try {
  const { res } = await get("/media/does/not/exist.png");
  add(
    res.status === 401 || res.status === 404 ? "ok" : "fail",
    "Media is private",
    `unauthenticated request returned ${res.status}`,
  );
} catch (err) {
  add("fail", "Media is private", err instanceof Error ? err.message : String(err));
}

// The tracking redirect is the one live, credential-free path in the product.
try {
  const { res } = await get("/r/smoke-not-a-real-code", { redirect: "manual" });
  add(
    res.status === 302 || res.status === 404 ? "ok" : "warn",
    "Tracking redirect",
    `unknown code returned ${res.status}`,
  );
} catch (err) {
  add("fail", "Tracking redirect", err instanceof Error ? err.message : String(err));
}

// An unauthenticated API call must be refused, not served.
try {
  const { res } = await get("/api/brands");
  add(
    res.status === 401 || res.status === 403 ? "ok" : "fail",
    "API requires a session",
    `unauthenticated /api/brands returned ${res.status}`,
  );
} catch (err) {
  add("fail", "API requires a session", err instanceof Error ? err.message : String(err));
}

const width = Math.max(...rows.map((r) => r.name.length));
for (const r of rows) {
  const tag = r.status === "ok" ? "  ok " : r.status === "warn" ? " warn" : " FAIL";
  console.log(`${tag}  ${r.name.padEnd(width)}  ${r.detail}`);
}
const failed = rows.filter((r) => r.status === "fail");
console.log(
  `\n${failed.length} failing, ${rows.filter((r) => r.status === "warn").length} warning, ${rows.length} checks\n`,
);
if (failed.length) process.exit(1);
