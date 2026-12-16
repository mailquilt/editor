import { defineConfig, devices } from "@playwright/test";

import { playwrightPolicy } from "../../playwright-policy.ts";

const port = Number(process.env.PLAYWRIGHT_PORT) || 4173;
const skipHostBuild =
  process.env.SKIP_HOST_BUILD === "1" || process.env.SKIP_HOST_BUILD === "true";

export default defineConfig({
  ...playwrightPolicy,
  fullyParallel: true,
  projects: [
    // Chromium runs every browser test, including all WCAG 2.2 AA axe-core scans.
    { name: "chromium", use: devices["Desktop Chrome"] },
    // Firefox and WebKit run engine-sensitive tests (`@cross-browser` and
    // `@cross-browser-smoke`), while PR fast-path runs `*-smoke` alone.
    {
      grep: /@cross-browser/u,
      name: "firefox",
      use: devices["Desktop Firefox"],
    },
    {
      grep: /@cross-browser-smoke/u,
      name: "firefox-smoke",
      use: devices["Desktop Firefox"],
    },
    // WebKit uses more of a core than the others, and on four workers in CI
    // its jobs ran slower and a test timed out, so it keeps two and has more
    // shards instead.
    {
      grep: /@cross-browser/u,
      name: "webkit",
      use: devices["Desktop Safari"],
      workers: process.env.CI ? 2 : undefined,
    },
    {
      grep: /@cross-browser-smoke/u,
      name: "webkit-smoke",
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
    // Disable decorative CSS transitions/fades so axe-core and hover/sheet
    // checks read settled geometry without waiting 120–240ms per transition.
    reducedMotion: "reduce",
  },
  webServer: {
    command: skipHostBuild
      ? `vite preview browser-tests/host --port ${port} --strictPort`
      : `vite build browser-tests/host && vite preview browser-tests/host --port ${port} --strictPort`,
    port,
    // Never another run's server, which could be serving older code.
    reuseExistingServer: false,
  },
});
