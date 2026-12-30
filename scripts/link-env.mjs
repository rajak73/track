// Prisma reads .env from packages/db and Next.js from apps/web, so both get a link to the root .env.
// Leaves a real file alone, and copies .env.example to .env when there is no .env yet.
import { copyFileSync, existsSync, lstatSync, symlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rootEnv = path.join(root, ".env");
if (!existsSync(rootEnv)) {
  copyFileSync(path.join(root, ".env.example"), rootEnv);
  console.log("created .env from .env.example");
}
for (const dir of ["packages/db", "apps/web"]) {
  const link = path.join(root, dir, ".env");
  const stat = lstatSync(link, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink()) continue;
  if (stat) {
    console.warn(
      `${dir}/.env is a real file, so it was left alone; it wins over the root .env there.`,
    );
    continue;
  }
  symlinkSync(path.relative(path.dirname(link), rootEnv), link);
  console.log(`linked ${dir}/.env -> .env`);
}
