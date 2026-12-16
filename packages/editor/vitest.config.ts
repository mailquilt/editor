import { defineConfig } from "vitest/config";

import { sharedVitestConfig } from "../../vitest.shared.mts";

// Unit tests of the code that needs no page. Everything else is tested in the
// browser, by Playwright, whose files are in browser-tests.
export default defineConfig({
  test: {
    ...sharedVitestConfig.test,
    include: ["test/**/*.test.ts"],
  },
});
