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
        // `next start` sets NODE_ENV=production; APP_ENV states what this actually is,
        // so the boot-time config guard judges it as a local development server.
        command: "APP_ENV=development pnpm --filter @growthos/web start",
        url: `${baseURL}/api/health`,
        timeout: 180_000,
        reuseExistingServer: !process.env.CI,
        env: {
          PORT: String(port),
          JOB_DRIVER: "inline",
          AI_PROVIDER: "mock",
          DEMO_MODE: "true",
          APP_URL: baseURL,
        },
      },
});
