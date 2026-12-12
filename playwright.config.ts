import { defineConfig, devices } from "@playwright/test";
const built = process.env.BRIDAL_E2E_BUILD === "1";
const baseURL = built ? "http://127.0.0.1:3001" : "http://127.0.0.1:3000";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  workers: 2,
  timeout: 90_000,
  use: {
    baseURL,
    ...devices["Desktop Chrome"],
    trace: "retain-on-failure",
  },
  webServer: {
    command: built
      ? "pnpm start --hostname 127.0.0.1 --port 3001"
      : "pnpm dev --hostname 127.0.0.1",
    url: baseURL,
    reuseExistingServer: !built,
    timeout: 120_000,
  },
});
