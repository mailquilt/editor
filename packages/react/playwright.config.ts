import { defineConfig, devices } from "@playwright/test";

import { playwrightPolicy } from "../../playwright-policy.ts";

const port = 4174;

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
    command: `vite build browser-tests/host && vite preview browser-tests/host --port ${port} --strictPort`,
    port,
    // Never another run's server, which could be serving older code.
    reuseExistingServer: false,
  },
});
