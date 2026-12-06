import { defineConfig } from "tsdown";

export default defineConfig([
  {
    dts: true,
    entry: ["src/index.ts"],
    fixedExtension: false,
    platform: "node",
    // The target @repo/typescript-config states.
    target: "es2023",
  },
  {
    dts: false,
    entry: ["src/bin.ts"],
    fixedExtension: false,
    platform: "node",
    target: "es2023",
  },
]);
