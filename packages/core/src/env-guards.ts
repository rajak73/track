/**
 * Environment guards (BRD §36).
 *
 * Production data must not be destroyable by a development command, and demo data must not
 * silently enter a real customer workspace.
 */
import { AppError } from "@growthos/shared";

export type Environment = "development" | "test" | "staging" | "production";

export function currentEnvironment(env: NodeJS.ProcessEnv = process.env): Environment {
  const explicit = (env.APP_ENV ?? "").toLowerCase();
  if (
    explicit === "production" ||
    explicit === "staging" ||
    explicit === "test" ||
    explicit === "development"
  )
    return explicit;
  if (env.NODE_ENV === "production") return "production";
  if (env.NODE_ENV === "test") return "test";
  return "development";
}

export function isProductionLike(env: NodeJS.ProcessEnv = process.env): boolean {
  const e = currentEnvironment(env);
  return e === "production" || e === "staging";
}

/** Heuristic: does this database URL look like a production database? */
export function looksLikeProductionDatabase(url: string | undefined): boolean {
  if (!url) return false;
  const lowered = url.toLowerCase();
  if (/localhost|127\.0\.0\.1|host\.docker\.internal/.test(lowered)) return false;
  return /prod|production|live/.test(lowered) || !/dev|test|local|staging|shadow/.test(lowered);
}

/**
 * Blocks destructive database commands (reset, seed) outside development.
 * Called by the seed entrypoint before it touches anything.
 */
export function assertDestructiveAllowed(
  command: string,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const environment = currentEnvironment(env);
  if (environment === "development" || environment === "test") {
    if (looksLikeProductionDatabase(env.DATABASE_URL)) {
      throw new AppError(
        `Refusing to run "${command}": DATABASE_URL does not look like a local database. Set APP_ENV explicitly if this is intentional.`,
        { status: 500, code: "DESTRUCTIVE_COMMAND_BLOCKED", details: { environment } },
      );
    }
    return;
  }
  if (env.ALLOW_DESTRUCTIVE_COMMANDS === "i-understand-this-deletes-data") return;
  throw new AppError(
    `Refusing to run "${command}" in ${environment}. This command deletes data. Set ALLOW_DESTRUCTIVE_COMMANDS if you truly intend to.`,
    { status: 500, code: "DESTRUCTIVE_COMMAND_BLOCKED", details: { environment } },
  );
}

/** Demo seeding must never run against a production-like environment. */
export function assertSeedAllowed(env: NodeJS.ProcessEnv = process.env): void {
  assertDestructiveAllowed("db:seed", env);
  if (isProductionLike(env) && (env.DEMO_MODE ?? "true") !== "false") {
    throw new AppError(
      "DEMO_MODE must be false in production-like environments so demo data cannot reach real customers.",
      {
        status: 500,
        code: "DEMO_MODE_IN_PRODUCTION",
      },
    );
  }
}

export interface EnvironmentAudit {
  environment: Environment;
  productionLike: boolean;
  demoMode: boolean;
  realCustomerModeEnvAllows: boolean;
  storageDriver: string;
  jobDriver: string;
  warnings: string[];
  blockers: string[];
}

/** Deployment readiness audit surfaced in Admin (BRD §35). */
export function auditEnvironment(env: NodeJS.ProcessEnv = process.env): EnvironmentAudit {
  const environment = currentEnvironment(env);
  const productionLike = isProductionLike(env);
  const demoMode = (env.DEMO_MODE ?? "true") !== "false";
  const storageDriver = env.STORAGE_DRIVER === "s3" ? "s3" : "local";
  const jobDriver = env.JOB_DRIVER === "bullmq" && env.REDIS_URL ? "bullmq" : "inline";
  const warnings: string[] = [];
  const blockers: string[] = [];

  if (productionLike && demoMode)
    blockers.push(
      "DEMO_MODE is on in a production-like environment — demo data and the demo login are exposed.",
    );
  if (productionLike && storageDriver === "local")
    blockers.push(
      "Local disk storage in production: rendered media will not survive a restart or scale beyond one instance.",
    );
  if (productionLike && !env.TOKEN_ENCRYPTION_KEY)
    blockers.push(
      "TOKEN_ENCRYPTION_KEY is not set — social tokens fall back to a key derived from AUTH_SECRET.",
    );
  if (productionLike && !env.WEBHOOK_SHARED_SECRET)
    warnings.push(
      "WEBHOOK_SHARED_SECRET is unset — inbound lead/revenue webhooks will reject everything.",
    );
  if (productionLike && jobDriver === "inline")
    warnings.push(
      "Jobs run inline in the web process. Fine for a small pilot; run the worker with Redis for headroom.",
    );
  if (!productionLike && looksLikeProductionDatabase(env.DATABASE_URL))
    blockers.push(
      "DATABASE_URL looks like production but the environment is not marked production.",
    );
  if ((env.REAL_CUSTOMER_MODE ?? "false") === "true" && demoMode)
    warnings.push(
      "REAL_CUSTOMER_MODE and DEMO_MODE are both on — demo and real data would share one deployment.",
    );

  return {
    environment,
    productionLike,
    demoMode,
    realCustomerModeEnvAllows: (env.REAL_CUSTOMER_MODE ?? "false").toLowerCase() === "true",
    storageDriver,
    jobDriver,
    warnings,
    blockers,
  };
}
