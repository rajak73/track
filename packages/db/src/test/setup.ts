// Per-worker setup: point Prisma and providers at the test environment before any test module loads.
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../.env") });
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/growthos_test";
process.env.JOB_DRIVER = "inline";
process.env.AI_PROVIDER = "mock";
process.env.DEMO_MODE = "true";
process.env.REDIS_URL = "";
