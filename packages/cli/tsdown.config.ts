import { defineConfig } from "tsdown";

export default defineConfig({
  dts: true,
  entry: ["src/index.ts", "src/bin.ts"],
  fixedExtension: false,
  platform: "node",
  sourcemap: true,
  // The target @repo/typescript-config states.
  target: "es2023",
});
