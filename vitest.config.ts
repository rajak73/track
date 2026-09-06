import { defineConfig } from "vitest/config";
import path from "node:path";

const unitInclude = ["packages/**/src/**/*.test.ts", "apps/**/src/**/*.test.ts"];
const integrationInclude = ["packages/**/src/**/*.itest.ts", "apps/**/src/**/*.itest.ts"];

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: unitInclude,
          environment: "node",
        },
      },
      {
        test: {
          name: "integration",
          include: integrationInclude,
          environment: "node",
          globalSetup: [path.resolve(__dirname, "packages/db/src/test/global-setup.ts")],
          setupFiles: [path.resolve(__dirname, "packages/db/src/test/setup.ts")],
          fileParallelism: false,
          pool: "forks",
          poolOptions: { forks: { singleFork: true } },
          testTimeout: 60000,
          hookTimeout: 120000,
        },
      },
    ],
  },
});
