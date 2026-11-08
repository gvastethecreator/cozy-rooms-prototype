import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // Short timeouts for the section 8 test (in seconds).
        bindings: {
          RETENTION_PERIOD: "3",
          INACTIVITY_TIMEOUT: "5",
          AWAY_TIMEOUT: "1",
          TURN_WAIT: "2",
          CLOSE_DELAY: "1",
          QUIET_AFTER: "3",
          SIGNING_SECRET: "test-secret",
          TURNSTILE_SECRET: "1x0000000000000000000000000000000AA",
        },
      },
    }),
  ],
  // One file at a time: the tests share short timeouts and the per-IP limits, and run flaky in parallel.
  test: { testTimeout: 60_000, fileParallelism: false },
});
