import { defineConfig } from "tsdown";

export default defineConfig({
  dts: { sourcemap: false },
  entry: ["src/index.ts", "src/internal.ts"],
  minify: true,
  platform: "neutral",
  sourcemap: false,
  // The target @repo/typescript-config states.
  target: "es2023",
});
