import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...(ultracite.ignorePatterns ?? []),
    // Installed from elsewhere, not written here.
    ".agents",
    ".claude",
    "skills-lock.json",
    // Prose is wrapped by hand.
    "**/*.md",
    // Must stay byte-for-byte what the renderer produced.
    "packages/renderer/test/expected",
    // Generated Email on Acid HTML must stay raw so MSO conditional comments are never line-wrapped.
    "docs/qa/email-on-acid",
    // Mockups, drawn by hand to design the editor; not shipped.
    "docs/design",
    ".blume",
    "test-results",
    "playwright-report",
  ],
});
