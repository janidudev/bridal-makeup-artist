import { defineConfig, devices } from "@playwright/test";
const built = process.env.BRIDAL_E2E_BUILD === "1";
const port = Number(process.env.BRIDAL_E2E_PORT ?? (built ? 3001 : 3000));
const baseURL = "http://127.0.0.1:" + port;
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
    command:
      (built ? "pnpm start" : "pnpm dev") +
      " --hostname 127.0.0.1 --port " +
      port,
    url: baseURL,
    reuseExistingServer: !built,
    timeout: 120_000,
  },
});
