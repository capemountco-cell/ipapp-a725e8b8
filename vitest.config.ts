/**
 * Standalone vitest config.
 *
 * It deliberately does NOT extend vite.config.ts: that config loads the
 * TanStack Start / nitro plugin chain, which the pure domain and service tests
 * do not need. Keeping them separate makes `bun run test` fast and independent
 * of the app build.
 */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // scripts/ holds the brand-asset guards, which read files from public/.
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
  },
});
