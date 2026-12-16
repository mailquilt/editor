/**
 * Shared Vitest settings for pure Node unit suites across the monorepo.
 * Disabling per-file module isolation avoids re-transforming and re-evaluating
 * valibot, core, renderer, lit, and prosemirror for every test file while
 * automatically restoring any env/global stubs after each test.
 */
export const sharedVitestConfig = {
  test: {
    isolate: false,
    unstubEnvs: true,
    unstubGlobals: true,
  },
};
