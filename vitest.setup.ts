/**
 * Cleanup that every test file gets, whatever pool it runs in.
 *
 * `temp-dirs` arms process exit and signal handlers, but a vitest worker *thread* does not
 * always run them, so scratch directories from the threaded unit project could still survive a
 * green run. An explicit afterAll is the reliable belt to that braces.
 */
import { afterAll } from "vitest";
// Relative: this file sits at the repo root, which does not depend on the workspace packages.
import { cleanupManagedTempDirs } from "./packages/shared/src/temp-dirs";

afterAll(() => {
  cleanupManagedTempDirs();
});
