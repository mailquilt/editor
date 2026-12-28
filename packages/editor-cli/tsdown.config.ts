import { defineConfig } from "tsdown";

import { minifyDevHtmlPlugin } from "./build-plugins.ts";

export default defineConfig({
  dts: { sourcemap: false },
  entry: ["src/index.ts", "src/bin.ts"],
  fixedExtension: false,
  minify: true,
  platform: "node",
  plugins: [minifyDevHtmlPlugin(import.meta.dirname)],
  sourcemap: false,
  // The target @repo/typescript-config states.
  target: "es2023",
});
