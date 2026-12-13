import { defineConfig } from "vitest/config";
import path from "node:path";
import os from "node:os";

const unitInclude = ["packages/**/src/**/*.test.ts", "apps/**/src/**/*.test.ts"];
const integrationInclude = ["packages/**/src/**/*.itest.ts", "apps/**/src/**/*.itest.ts"];

/**
 * Worker cap for the unit project.
 *
 * Each worker loads the full module graph (Prisma client, sharp, ffmpeg bindings), so peak
 * memory scales with worker count, not with core count. Half the cores keeps an 8 GB developer
 * machine well clear of the OOM killer; a roomier CI box can raise it via the env var.
 */
const unitWorkers =
  Number(process.env.VITEST_MAX_WORKERS) || Math.max(2, Math.ceil(os.cpus().length / 2));

export default defineConfig({
  test: {
    projects: [
      {
        // The web app's own "@/..." path alias, so route handlers can be unit-tested directly.
        resolve: { alias: { "@": path.resolve(__dirname, "apps/web/src") } },
        test: {
          name: "unit",
          include: unitInclude,
          environment: "node",
          pool: "threads",
          setupFiles: [path.resolve(__dirname, "vitest.setup.ts")],
          maxWorkers: unitWorkers,
        },
      },
      {
        test: {
          name: "integration",
          include: integrationInclude,
          environment: "node",
          globalSetup: [path.resolve(__dirname, "packages/db/src/test/global-setup.ts")],
          setupFiles: [
            path.resolve(__dirname, "packages/db/src/test/setup.ts"),
            path.resolve(__dirname, "vitest.setup.ts"),
          ],
          // Integration tests share one Postgres database and reset it between fixtures, so they
          // must not run in parallel with each other regardless of available memory.
          fileParallelism: false,
          pool: "forks",
          // Vitest 4 form of the old `poolOptions.forks.singleFork`: one child process for every
          // file, without per-file module isolation.
          maxWorkers: 1,
          isolate: false,
          testTimeout: 60000,
          hookTimeout: 120000,
        },
      },
    ],
  },
});
