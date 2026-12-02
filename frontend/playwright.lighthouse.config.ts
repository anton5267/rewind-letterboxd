import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/lighthouse",
  fullyParallel: false,
  workers: 1,
  reporter: "line",
  expect: { timeout: 20_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:5174",
    navigationTimeout: 30_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    launchOptions: { channel: "chrome" },
  },
});
