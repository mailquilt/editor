import { defineConfig } from "tsdown";

export default defineConfig({
  dts: { sourcemap: false },
  entry: {
    beefree: "src/beefree.ts",
    html: "src/html.ts",
    index: "src/index.ts",
    markdown: "src/markdown.ts",
    mjml: "src/mjml.ts",
    unlayer: "src/unlayer.ts",
  },
  minify: true,
  platform: "neutral",
  sourcemap: false,
  target: "es2023",
});
