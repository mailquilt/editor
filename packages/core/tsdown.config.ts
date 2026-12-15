import { defineConfig } from "tsdown";

import { writeJsonSchema } from "./json-schema.ts";

export default defineConfig({
  dts: { sourcemap: false },
  entry: ["src/index.ts", "src/controller.ts", "src/internal.ts"],
  hooks: {
    "build:done": () => writeJsonSchema(new URL("dist/", import.meta.url)),
  },
  minify: true,
  platform: "neutral",
  sourcemap: false,
  // The target @repo/typescript-config states.
  target: "es2023",
});
