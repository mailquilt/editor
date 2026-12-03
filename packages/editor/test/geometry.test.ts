import { describe, expect, it } from "vitest";

import { scaleOf } from "../src/geometry.js";
import { verticalRoom } from "../src/tool-fitting.js";

describe("how much the host page scales a length", () => {
  it("is how much longer it is on screen than laid out", () => {
    expect(scaleOf(150, 100)).toBe(1.5);
    expect(scaleOf(50, 100)).toBe(0.5);
  });

  it("is none for a length rounded on screen, up to a pixel off", () => {
    expect(scaleOf(100.9, 100)).toBe(1);
  });

  it("falls back to 1 when either length is non-positive or not finite", () => {
    expect(scaleOf(0, 100)).toBe(1);
    expect(scaleOf(100, 0)).toBe(1);
    expect(scaleOf(-50, 100)).toBe(1);
    expect(scaleOf(Number.NaN, 100)).toBe(1);
  });
});

describe(verticalRoom, () => {
  it("clears the top-sticky Selection bar on desktop", () => {
    expect(
      verticalRoom({ bottom: 800, top: 60 }, { bottom: 108, top: 60 }, 6, false)
    ).toStrictEqual({ bottom: 794, top: 114 });
  });

  it("clears the bottom-docked Selection bar and fixed format bar on a phone", () => {
    const room = verticalRoom(
      { bottom: 780, top: 52 },
      { bottom: 792, top: 732 },
      6,
      true,
      748
    );
    expect(room).toStrictEqual({ bottom: 726, top: 58 });
    expect(room.top).toBeLessThan(room.bottom);

    expect(
      verticalRoom(
        { bottom: 780, top: 52 },
        { bottom: 792, top: 732 },
        6,
        true,
        700
      )
    ).toStrictEqual({ bottom: 694, top: 58 });
  });
});
