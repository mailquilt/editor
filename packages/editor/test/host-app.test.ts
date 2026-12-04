import { describe, expect, it } from "vitest";

import { hasHostListChanged } from "../src/host-app.js";

describe(hasHostListChanged, () => {
  it("treats equal-content arrays as unchanged", () => {
    expect(hasHostListChanged([{ name: "a" }], [{ name: "a" }])).toBeFalsy();
  });

  it("treats distinct Set instances as changed", () => {
    expect(hasHostListChanged(new Set(["b"]), new Set(["a"]))).toBeTruthy();
    const same = new Set(["a"]);
    expect(hasHostListChanged(same, same)).toBeFalsy();
  });

  it("treats distinct custom Iterable instances as changed without consuming them", () => {
    let reads = 0;
    const makeIterable = (value: string) => ({
      [Symbol.iterator]() {
        reads += 1;
        return [value][Symbol.iterator]();
      },
    });
    expect(
      hasHostListChanged(makeIterable("second"), makeIterable("first"))
    ).toBeTruthy();
    expect(reads).toBe(0);
  });
});
