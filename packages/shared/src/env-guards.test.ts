import { describe, expect, it } from "vitest";
import {
  assertDestructiveAllowed,
  assertSeedAllowed,
  auditEnvironment,
  currentEnvironment,
  isProductionLike,
  looksLikeProductionDatabase,
} from "./env-guards";

const env = (o: Record<string, string | undefined>) => o as unknown as NodeJS.ProcessEnv;

describe("BRD §36: production data protection", () => {
  it("detects the environment from APP_ENV then NODE_ENV", () => {
    expect(currentEnvironment(env({ APP_ENV: "production" }))).toBe("production");
    expect(currentEnvironment(env({ NODE_ENV: "production" }))).toBe("production");
    expect(currentEnvironment(env({}))).toBe("development");
    expect(isProductionLike(env({ APP_ENV: "staging" }))).toBe(true);
    expect(isProductionLike(env({}))).toBe(false);
  });

  it("recognises a production-looking database URL", () => {
    expect(looksLikeProductionDatabase("postgresql://user@localhost:5432/growthos_dev")).toBe(
      false,
    );
    expect(looksLikeProductionDatabase("postgresql://u:p@db.internal:5432/growthos_test")).toBe(
      false,
    );
    expect(looksLikeProductionDatabase("postgresql://u:p@prod-db.aws.com:5432/growthos")).toBe(
      true,
    );
    expect(looksLikeProductionDatabase("postgresql://u:p@some-host.aws.com:5432/growthos")).toBe(
      true,
    );
    expect(looksLikeProductionDatabase(undefined)).toBe(false);
  });

  it("blocks destructive commands in production without an explicit override", () => {
    expect(() => assertDestructiveAllowed("db:reset", env({ APP_ENV: "production" }))).toThrow(
      /Refusing to run/,
    );
    expect(() => assertDestructiveAllowed("db:reset", env({ APP_ENV: "staging" }))).toThrow(
      /Refusing to run/,
    );
    expect(() =>
      assertDestructiveAllowed(
        "db:reset",
        env({
          APP_ENV: "production",
          ALLOW_DESTRUCTIVE_COMMANDS: "i-understand-this-deletes-data",
        }),
      ),
    ).not.toThrow();
  });

  it("blocks a dev command pointed at a production database", () => {
    expect(() =>
      assertDestructiveAllowed(
        "db:seed",
        env({ DATABASE_URL: "postgresql://u:p@prod-db.aws.com/growthos" }),
      ),
    ).toThrow(/does not look like a local database/);
    expect(() =>
      assertDestructiveAllowed(
        "db:seed",
        env({ DATABASE_URL: "postgresql://u@localhost:5432/growthos_dev" }),
      ),
    ).not.toThrow();
  });

  it("refuses to seed demo data into a production-like environment", () => {
    expect(() =>
      assertSeedAllowed(
        env({
          APP_ENV: "production",
          ALLOW_DESTRUCTIVE_COMMANDS: "i-understand-this-deletes-data",
          DEMO_MODE: "true",
          DATABASE_URL: "postgresql://u@localhost/x",
        }),
      ),
    ).toThrow(/DEMO_MODE must be false/);
    expect(() =>
      assertSeedAllowed(env({ DATABASE_URL: "postgresql://u@localhost:5432/growthos_dev" })),
    ).not.toThrow();
  });

  it("audits deployment readiness with actionable blockers", () => {
    const bad = auditEnvironment(
      env({ APP_ENV: "production", DEMO_MODE: "true", STORAGE_DRIVER: "local" }),
    );
    expect(bad.blockers.some((b) => /DEMO_MODE is on/.test(b))).toBe(true);
    expect(bad.blockers.some((b) => /Local disk storage/.test(b))).toBe(true);
    expect(bad.blockers.some((b) => /TOKEN_ENCRYPTION_KEY/.test(b))).toBe(true);

    const good = auditEnvironment(
      env({
        APP_ENV: "production",
        DEMO_MODE: "false",
        STORAGE_DRIVER: "s3",
        TOKEN_ENCRYPTION_KEY: "k",
        WEBHOOK_SHARED_SECRET: "s",
        JOB_DRIVER: "bullmq",
        REDIS_URL: "redis://x",
      }),
    );
    expect(good.blockers).toEqual([]);
    expect(good.jobDriver).toBe("bullmq");
  });
});
