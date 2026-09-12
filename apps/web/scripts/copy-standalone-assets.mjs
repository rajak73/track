/**
 * Completes Next's standalone output.
 *
 * `next build` writes a self-contained server but deliberately leaves static assets behind. The
 * standalone directory lands at `.next/standalone/apps/web` on most systems, while this Windows
 * workspace emits it under `track/apps/web` because of the traced monorepo root. Support both.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standaloneCandidates = [
  path.join(webRoot, ".next/standalone/apps/web"),
  path.join(webRoot, ".next/standalone/track/apps/web"),
  path.join(webRoot, "track/apps/web"),
];
const standalone = standaloneCandidates.find((candidate) => fs.existsSync(candidate));

if (!standalone) {
  console.error(
    `standalone output missing; checked ${standaloneCandidates.join(", ")} - is output: "standalone" still set?`,
  );
  process.exit(1);
}

const copies = [
  { from: path.join(webRoot, ".next/static"), to: path.join(standalone, ".next/static") },
  { from: path.join(webRoot, "public"), to: path.join(standalone, "public") },
];

for (const { from, to } of copies) {
  if (!fs.existsSync(from)) continue;
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true });
  console.log(
    `standalone: copied ${path.relative(webRoot, from)} -> ${path.relative(webRoot, to)}`,
  );
}
