import { defineConfig, devices } from "@playwright/test";

/** Used by scripts/onchain-e2e.mjs, which provisions Anvil, contracts and the app. */
export default defineConfig({
  testDir: "tests/e2e-onchain",
  timeout: 90_000,
  workers: 1,
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3400",
    reducedMotion: "reduce",
    channel: process.env.PW_CHANNEL || undefined,
  },
});
