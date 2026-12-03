/**
 * Shared Playwright CI flake, retry, screenshot and trace policy across all
 * browser test suites.
 */
export const playwrightPolicy = {
  // A test that passes only on a retry fails the run, so a flake is seen and
  // fixed. The retries are kept to tell a flake from a test that always fails.
  failOnFlakyTests: Boolean(process.env.CI),
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  use: {
    // Kept for a test that fails, even when a retry then passes, as CI keeps them.
    screenshot: "only-on-failure",
    // Of the first run, which is the one that failed when a retry passes.
    trace: "retain-on-first-failure",
  },
} as const;
