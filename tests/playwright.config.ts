import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end checks against a running stack (web on :5173 proxying the API).
 * Credentials come from the environment: E2E_PASSWORD (the seeded development
 * password) and optionally E2E_ADMIN / E2E_TEACHER / E2E_STUDENT emails.
 */
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./results",
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
    // Optional: reuse an already installed Chromium instead of downloading the pinned build.
    launchOptions: process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {},
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "e2e", testMatch: /.*\.spec\.ts/, dependencies: ["setup"] },
  ],
});
