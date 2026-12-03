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

  it("preserves hidden item positions when dropping a moved item in its own visible slot", () => {
    expect([
      resolveDropIndex(["a", "h", "b"], "b", undefined, "a"),
      resolveDropIndex(["a", "h", "b"], undefined, "b", "a"),
      resolveDropIndex(["b", "h", "a"], undefined, "b", "a"),
      resolveDropIndex(["b", "h", "a"], "b", undefined, "a"),
      resolveDropIndex(["h0", "a", "h1", "b"], "b", undefined, "a"),
    ]).toStrictEqual([0, 2, 2, 0, 1]);
  });

  it("maps new inserts relative to visible items or all-hidden lists", () => {
    expect([
      resolveDropIndex(["h0", "v1", "v2"], "v2", "v1"),
      resolveDropIndex(["h0", "v1", "v2"], undefined, "v2"),
      resolveDropIndex(["h0"], undefined, undefined),
      resolveDropIndex(["r1", "h1", "r2"], "r2", "r1"),
      resolveDropIndex(["h0", "r1", "h1", "r2"], undefined, "r2"),
    ]).toStrictEqual([2, 3, 0, 2, 4]);
  });
});
