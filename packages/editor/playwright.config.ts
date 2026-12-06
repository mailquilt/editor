import { defineConfig, devices } from "@playwright/test";

import { playwrightPolicy } from "../../playwright-policy.ts";

const port = Number(process.env.PLAYWRIGHT_PORT) || 4173;

export default defineConfig({
  ...playwrightPolicy,
  fullyParallel: true,
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    // WebKit uses more of a core than the others, and on four workers in CI
    // its jobs ran slower and a test timed out, so it keeps two and has more
    // shards instead.
    {
      name: "webkit",
      use: devices["Desktop Safari"],
      workers: process.env.CI ? 2 : undefined,
    },
  ],
  testDir: "browser-tests",
  // CI's runners have four cores, and Playwright's default of half of them made
  // the browser jobs the slowest in CI. Locally it keeps the default.
  workers: process.env.CI ? 4 : undefined,
  use: {
    ...playwrightPolicy.use,
    baseURL: `http://localhost:${port}`,
  },
  webServer: {
    command: `vite build browser-tests/host && vite preview browser-tests/host --port ${port} --strictPort`,
    port,
    // Never another run's server, which could be serving older code.
    reuseExistingServer: false,
  },
});
