// Runs once per vitest run (main process): ensure the test DB exists and is migrated.
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.resolve(here, "../../../../.env") });

export default async function globalSetup() {
  const testUrl =
    process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/growthos_test";
  const dbName = new URL(testUrl).pathname.replace("/", "");
  const admin = testUrl.replace(`/${dbName}`, "/postgres");
  const exists = execSync(
    `psql "${admin}" -tAc "SELECT 1 FROM pg_database WHERE datname='${dbName}'"`,
  )
    .toString()
    .trim();
  if (exists !== "1")
    execSync(`psql "${admin}" -c "CREATE DATABASE ${dbName}"`, { stdio: "inherit" });
  execSync(
    `npx prisma migrate deploy --schema ${path.resolve(here, "../../prisma/schema.prisma")}`,
    {
      env: { ...process.env, DATABASE_URL: testUrl },
      stdio: "inherit",
      cwd: path.resolve(here, "../.."),
    },
  );
}
