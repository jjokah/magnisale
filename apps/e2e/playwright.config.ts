import { defineConfig, devices } from "@playwright/test";
import { API_PORT, APP_PORT, APP_URL, DATABASE_URL } from "./settings.js";

const ci = Boolean(process.env.CI);

// Runs the production builds of the API and platform. Build them first, which
// `pnpm test:e2e` at the root of the repo does.
export default defineConfig({
  testDir: "tests",
  globalSetup: "./global-setup.ts",
  fullyParallel: true,
  forbidOnly: ci,
  // The retry only records a trace. A test that needed it still fails the run.
  retries: ci ? 1 : 0,
  failOnFlakyTests: ci,
  reporter: ci ? [["github"], ["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: APP_URL,
    trace: "on-first-retry",
  },
  webServer: [
    {
      name: "api",
      command: "node ../api/dist/index.js",
      // Not /health: servers start before globalSetup creates the database.
      url: `http://127.0.0.1:${API_PORT}/api/v1/meta`,
      reuseExistingServer: false,
      env: {
        NODE_ENV: "test",
        PORT: String(API_PORT),
        APP_URL,
        DATABASE_URL,
        BETTER_AUTH_SECRET: "browser-test-secret-browser-test-secret",
        TRUST_PROXY: "loopback",
        // Every test signs in from the same address.
        RATE_LIMIT_AUTH_MAX: "10000",
        // Never reach Google or a mail server, whatever the shell has set.
        GOOGLE_CLIENT_ID: "",
        GOOGLE_CLIENT_SECRET: "",
        SMTP_URL: "",
      },
    },
    {
      name: "platform",
      command: `pnpm --filter @magnisale/platform exec vite preview --host localhost --port ${APP_PORT} --strictPort`,
      url: APP_URL,
      reuseExistingServer: false,
      env: { API_PORT: String(API_PORT) },
    },
  ],
});
