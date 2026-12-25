import { defineConfig, devices } from "@playwright/test";

const serverHost = process.env.ETEBASE_TEST_HOST ?? "127.0.0.1:3735";
const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: "e2e",
  outputDir: `test-results/${port}`,
  // The test server uses SQLite, which fails concurrent writes with "database is locked".
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]] : "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    serviceWorkers: "block",
    locale: "en-US",
    timezoneId: "Europe/Berlin",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx vite build --outDir build-e2e/${port} && npx vite preview --bypass-lock --outDir build-e2e/${port} --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      REACT_APP_DEFAULT_API_PATH: `http://${serverHost}/`,
    },
  },
});
