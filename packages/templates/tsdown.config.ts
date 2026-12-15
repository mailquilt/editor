import { defineConfig } from "tsdown";

export default defineConfig({
  dts: { sourcemap: false },
  entry: {
    index: "src/index.ts",
    "merge-tags": "src/merge-tags.ts",
    rows: "src/rows-entry.ts",
    starters: "src/starters-entry.ts",
  },
  minify: true,
  platform: "neutral",
  sourcemap: false,
  // The target @repo/typescript-config states.
  target: "es2023",
});
