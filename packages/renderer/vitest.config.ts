import { defineConfig } from "vitest/config";

import { sharedVitestConfig } from "../../vitest.shared.mts";

const moduleMockFiles = [
  "test/check-email.test.ts",
  "test/render-email.test.ts",
];

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          ...sharedVitestConfig.test,
          exclude: moduleMockFiles,
          include: ["test/**/*.test.ts"],
          name: "renderer-fast",
        },
      },
      {
        test: {
          ...sharedVitestConfig.test,
          include: moduleMockFiles,
          isolate: true,
          name: "renderer-isolated",
        },
      },
    ],
  },
});
