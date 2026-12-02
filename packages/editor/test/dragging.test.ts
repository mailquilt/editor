import { describe, expect, it } from "vitest";

import { resolveDropIndex } from "../src/dragging.js";

describe(resolveDropIndex, () => {
  it("maps visible Block boundaries past leading hidden items", () => {
    expect([
      resolveDropIndex(["h0", "v1", "v2"], undefined, "v2", "v1"),
      resolveDropIndex(["h0", "v1", "v2"], "v2", undefined, "v1"),
      resolveDropIndex(["h0", "v1"], undefined, undefined, "v1"),
    ]).toStrictEqual([2, 1, 1]);
  });

  it("maps new inserts relative to visible items or all-hidden lists", () => {
    expect([
      resolveDropIndex(["h0", "v1", "v2"], "v2", "v1"),
      resolveDropIndex(["h0", "v1", "v2"], undefined, "v2"),
      resolveDropIndex(["h0"], undefined, undefined),
    ]).toStrictEqual([2, 3, 0]);
  });
});
