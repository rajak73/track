import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../.env") });
process.env.JOB_DRIVER = "inline";
if (!process.env.AI_PROVIDER || process.env.AI_PROVIDER === "auto")
  process.env.AI_PROVIDER = "mock"; // never spend paid credits seeding

const { assertSeedAllowed } = await import("@growthos/shared");
assertSeedAllowed();

const { seedDemo } = await import("./demo");
const { prisma } = await import("@growthos/db");

const started = Date.now();
try {
  const r = await seedDemo();
  console.log(
    `[seed] demo org "${r.org.name}" with ${r.brands.length} brands in ${Math.round((Date.now() - started) / 1000)}s`,
  );
  console.log(
    `[seed] login: ${process.env.DEMO_EMAIL ?? "demo@growthos.in"} / ${process.env.DEMO_PASSWORD ?? "demo1234"}`,
  );
} finally {
  await prisma.$disconnect();
}
