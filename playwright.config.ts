import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e/tests",
  timeout: 180_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure", video: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // The STANDALONE server — the exact artefact `pnpm start:web` and the Dockerfile run in
        // production — not `next start`, which Next itself warns is unsupported with
        // output: "standalone". Testing the thing we ship is the point: the standalone bundle has
        // its own working directory (it calls process.chdir), serves static assets from a copied
        // tree, and resolves storage relative to the workspace root. Every one of those has broken
        // in a way `next start` could never have caught.
        //
        // It requires a build: `pnpm build` also copies .next/static and public into the bundle.
        command:
          "node -e \"require('fs').existsSync('apps/web/.next/standalone/apps/web/server.js')||" +
          "(console.error('\\nNo standalone build. Run: pnpm build\\n'),process.exit(1))\" && " +
          "node apps/web/.next/standalone/apps/web/server.js",
        // Wait for a real PAGE to render, not just /api/health. The health route answers as soon
        // as the server has a DB connection, but the standalone bundle still has to load its
        // route chunks off disk on first render — so tests could start against a server that
        // takes minutes to serve /login, and the first test would die waiting for a button.
        url: `${baseURL}/login`,
        timeout: 240_000,
        reuseExistingServer: !process.env.CI,
        env: {
          PORT: String(port),
          // `next build` bakes NODE_ENV=production; APP_ENV states what this deployment actually
          // is, so the boot-time config guard judges it as a local development server.
          APP_ENV: "development",
          JOB_DRIVER: "inline",
          AI_PROVIDER: "mock",
          DEMO_MODE: "true",
          APP_URL: baseURL,
        },
      },
});
