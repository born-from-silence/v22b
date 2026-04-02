import { defineConfig } from "vitest/config";
import path from "node:path";
import os from "node:os";

export default defineConfig({
  test: {
    setupFiles: ["./src/test-setup.ts"],
    isolate: true,
    pool: "forks",
    testTimeout: 30000, // 30 seconds for knowledge-heavy tests with large data files
    timeout: 30000,
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/history/**",
      "**/logs/**",
      "**/ltm/**"
    ]
  },
});
