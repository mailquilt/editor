import { defineConfig, devices } from "@playwright/test";

import { playwrightPolicy } from "../../playwright-policy.ts";

const port = 4179;

export default defineConfig({
  ...playwrightPolicy,
  fullyParallel: true,
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
  testDir: "browser-tests",
  use: {
    ...playwrightPolicy.use,
    baseURL: `http://localhost:${port}`,
  },
  webServer: {
    // Built here too, so a run started outside Turborepo can't test an old build.
    command: `blume build && blume preview --port ${port}`,
    port,
    // Never another run's server, which could be serving older code.
    reuseExistingServer: false,
    // The site builds first, which takes longer than the default minute on CI.
    timeout: 120_000,
  },
});
