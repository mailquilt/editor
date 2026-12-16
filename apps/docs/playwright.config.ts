import { defineConfig, devices } from "@playwright/test";

import { playwrightPolicy } from "../../playwright-policy.ts";

const port = 4179;
const skipBuild = Boolean(process.env.SKIP_BLUME_BUILD);

export default defineConfig({
  ...playwrightPolicy,
  fullyParallel: true,
  // Editor cross-engine compatibility is verified in packages/editor and
  // packages/install-checks; the docs site tests its own Astro/Blume pages in
  // Chromium alone so every run avoids redundant multi-browser site builds.
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  testDir: "browser-tests",
  workers: process.env.CI ? 4 : undefined,
  use: {
    ...playwrightPolicy.use,
    baseURL: `http://localhost:${port}`,
  },
  webServer: {
    // Built here too when run locally outside CI, so a standalone run can't
    // test an old build. CI passes SKIP_BLUME_BUILD=1 after `docs:build`.
    command: skipBuild
      ? `blume preview --port ${port}`
      : `blume build && blume preview --port ${port}`,
    port,
    // Never another run's server, which could be serving older code.
    reuseExistingServer: false,
    // The site builds first, which takes longer than the default minute on CI.
    timeout: 120_000,
  },
});
