import { defineConfig, devices } from "@playwright/test";

import { playwrightPolicy } from "../../playwright-policy.ts";
import { freshProjectDir } from "./fresh-projects.ts";
import { cdnPort, freshProjects } from "./ports.ts";

/** The CDN and plain JS pages, and the plain JS page that saves. */
const inEveryBrowser = ["cdn.spec.ts", "plain-js.spec.ts", "save.spec.ts"];

export default defineConfig({
  ...playwrightPolicy,
  // The packages' own browser tests run their source, not the built packages,
  // so the pages with no framework of their own, which load the built editor
  // as it's published, run in Firefox and WebKit too.
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    {
      name: "firefox",
      testMatch: inEveryBrowser,
      use: devices["Desktop Firefox"],
    },
    {
      name: "webkit",
      testMatch: inEveryBrowser,
      use: devices["Desktop Safari"],
    },
  ],
  testDir: "tests",
  // The fresh projects are the quick-start code the docs show, which marks its
  // outputs with ids rather than test-only attributes.
  use: {
    ...playwrightPolicy.use,
    testIdAttribute: "id",
  },
  // Each runs directly, because Playwright's stop signal doesn't get past `pnpm`.
  webServer: [
    {
      command: `node serve.js . ${freshProjects.cdn.port}`,
      cwd: freshProjectDir("cdn"),
      port: freshProjects.cdn.port,
    },
    {
      // Only the installed package, so the build can't reach its dependencies.
      command: `node serve.js node_modules/@mailquilt/editor ${cdnPort}`,
      cwd: freshProjectDir("cdn"),
      port: cdnPort,
    },
    {
      command: `node_modules/.bin/vite preview --port ${freshProjects["plain-js"].port} --strictPort`,
      cwd: freshProjectDir("plain-js"),
      port: freshProjects["plain-js"].port,
    },
    {
      command: `node_modules/.bin/vite preview --port ${freshProjects["react-vite"].port} --strictPort`,
      cwd: freshProjectDir("react-vite"),
      port: freshProjects["react-vite"].port,
    },
    {
      command: `node_modules/.bin/vite preview --port ${freshProjects["react-18-vite"].port} --strictPort`,
      cwd: freshProjectDir("react-18-vite"),
      port: freshProjects["react-18-vite"].port,
    },
    {
      command: `node_modules/.bin/next start --port ${freshProjects.nextjs.port}`,
      cwd: freshProjectDir("nextjs"),
      env: { NEXT_TELEMETRY_DISABLED: "1" },
      port: freshProjects.nextjs.port,
    },
    {
      command: `node_modules/.bin/vite preview --port ${freshProjects.vue.port} --strictPort`,
      cwd: freshProjectDir("vue"),
      port: freshProjects.vue.port,
    },
    {
      command: `node_modules/.bin/vite preview --port ${freshProjects.svelte.port} --strictPort`,
      cwd: freshProjectDir("svelte"),
      port: freshProjects.svelte.port,
    },
    {
      // Angular's build has no preview, so the CDN page's server serves it.
      command: `node "../cdn/serve.js" dist ${freshProjects.angular.port}`,
      cwd: freshProjectDir("angular"),
      port: freshProjects.angular.port,
    },
  ],
});
