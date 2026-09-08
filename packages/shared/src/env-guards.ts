/**
 * Environment guards (BRD §36).
 *
 * Production data must not be destroyable by a development command, and demo data must not
 * silently enter a real customer workspace.
 */
import { AppError } from "./errors";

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

/*
 * `auditEnvironment()` used to live here: a second, hand-maintained derivation of "is this
 * deployment safe" that had already drifted from the one that enforces it. It called inline jobs
 * in production a warning where `validateConfig()` calls it a blocker, and it reported a clean
 * bill of health for STORAGE_DRIVER=s3 with no bucket and no credentials — the exact
 * configuration that silently writes every rendered reel to a container's local disk. Its own
 * unit test asserted that as correct.
 *
 * There is one derivation now: `validateConfig()` in config.ts, which both the boot guard and any
 * status surface read. Deleting the duplicate was the fix; keeping two and correcting the second
 * would only have reset the clock on the next drift.
 */
