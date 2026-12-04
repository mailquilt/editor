import { defineConfig } from "oxlint";
import vitest from "ultracite/oxlint/vitest";

import { playwrightPackage } from "../../oxlint.config.mts";

// Its browser tests are Playwright tests. Its unit tests, in test, are
// Vitest ones.
export default defineConfig({
  ...playwrightPackage,
  jsPlugins: ["./scripts/oxlint-places-plugin.ts"],
  overrides: [
    ...(playwrightPackage.overrides ?? []),
    ...(vitest.overrides ?? []).map((override) => ({
      ...override,
      files: ["test/**/*.test.ts"],
    })),
    {
      // Avoid .toBeTruthy()/.toBeFalsy() on union-typed helpers; require strict
      // .toBe(true)/.toBe(false).
      files: ["test/**/*.test.ts"],
      plugins: ["vitest"],
      rules: {
        "vitest/prefer-strict-boolean-matchers": "error",
        "vitest/prefer-to-be-falsy": "off",
        "vitest/prefer-to-be-truthy": "off",
      },
    },
    {
      // editor-places.ts owns all [data-place] queries (ADR 0007).
      files: ["src/editor-places.ts"],
      rules: {
        "mailquilt-editor/no-raw-data-place": "off",
      },
    },
    {
      // Browser tests inspect rendered shadow DOM inside page.evaluate() where
      // src/editor-places.ts cannot be imported, and stub document.hasFocus to
      // simulate losing page focus.
      files: ["browser-tests/**"],
      rules: {
        "mailquilt-editor/no-raw-data-place": "off",
        "no-restricted-properties": "off",
      },
    },
  ],
  rules: {
    // Find editor places only through editor-places.ts, never by raw
    // [data-place] selectors (ADR 0007).
    "mailquilt-editor/no-raw-data-place": "error",
    "no-restricted-imports": [
      "error",
      {
        paths: [
          {
            message:
              "Use styleProperties: styleMap writes a style attribute, which a strict Content Security Policy blocks. (ADR 0006)",
            name: "lit/directives/style-map.js",
          },
        ],
      },
    ],
    // Always use ownerDocument.hasFocus() so an editor mounted in another
    // document or iframe checks its own document.
    "no-restricted-properties": [
      "error",
      {
        message:
          "Use ownerDocument.hasFocus() instead of global document.hasFocus().",
        object: "document",
        property: "hasFocus",
      },
    ],
  },
});
