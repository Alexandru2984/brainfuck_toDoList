import { defineConfig } from "@playwright/test";
// Separate ports let independent shards run side by side on one machine.
const port = Number(process.env.BF_TEST_PORT || 38173);
const origin = `http://127.0.0.1:${port}`;
const chromium = [
  {
    name: "desktop",
    use: {
      browserName: "chromium",
      viewport: { width: 1440, height: 1000 },
      colorScheme: "light",
    },
  },
  {
    name: "mobile",
    use: {
      browserName: "chromium",
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      colorScheme: "dark",
    },
  },
];
// BF_TEST_ENGINE=firefox|webkit runs the same flows on the other two engines.
const others = {
  firefox: [
    {
      name: "firefox",
      use: { browserName: "firefox", viewport: { width: 1280, height: 900 } },
    },
  ],
  webkit: [
    {
      name: "iphone",
      use: {
        browserName: "webkit",
        viewport: { width: 390, height: 664 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
};
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 30000,
  expect: { timeout: 7000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: origin,
    // A hidden control should fail quickly instead of using the test budget.
    actionTimeout: 7000,
    // Only offline.spec.mjs opts in; elsewhere requests must stay observable.
    serviceWorkers: "block",
    trace: "retain-on-failure",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
  },
  projects: others[process.env.BF_TEST_ENGINE] ?? chromium,
  webServer: {
    command: "python3 tests/serve_preview.py",
    env: { ...process.env, BF_TEST_PORT: String(port) },
    url: origin + "/healthz",
    reuseExistingServer: false,
    timeout: 15000,
  },
});
