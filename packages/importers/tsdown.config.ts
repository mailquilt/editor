import { defineConfig } from "tsdown";

export default defineConfig({
  dts: true,
  entry: {
    beefree: "src/beefree.ts",
    html: "src/html.ts",
    index: "src/index.ts",
    mjml: "src/mjml.ts",
    unlayer: "src/unlayer.ts",
  },
  platform: "neutral",
  target: "es2023",
});
