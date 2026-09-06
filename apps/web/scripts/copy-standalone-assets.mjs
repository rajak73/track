/**
 * Completes Next's standalone output.
 *
 * `next build` writes a self-contained server to .next/standalone but deliberately leaves the
 * static assets behind — the framework expects the deployment to copy them. Without this step
 * `pnpm start:web` (and the Dockerfile's CMD, which runs the same server) boots happily and
 * then 404s every stylesheet and client chunk, so the app renders unstyled and inert.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = path.join(webRoot, ".next/standalone/apps/web");

if (!fs.existsSync(standalone)) {
  console.error(`standalone output missing at ${standalone} — is output: "standalone" still set?`);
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
  console.log(`standalone: copied ${path.relative(webRoot, from)} → ${path.relative(webRoot, to)}`);
}
