import { defineConfig } from "tsdown";

export default defineConfig({
  dts: true,
  entry: {
    index: "src/index.ts",
    "merge-tags": "src/merge-tags.ts",
    rows: "src/rows-entry.ts",
    starters: "src/starters-entry.ts",
  },
  platform: "neutral",
  // The target @repo/typescript-config states.
  target: "es2023",
});
