import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 360_000,
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://127.0.0.1:3000",
    channel: process.env.E2E_BROWSER_CHANNEL || undefined,
    viewport: { width: 1280, height: 800 },
    actionTimeout: 15_000,

    trace: "retain-on-failure",
  },
});
