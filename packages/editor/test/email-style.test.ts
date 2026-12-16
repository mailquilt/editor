import { describe, expect, it } from "vitest";

import { builtInOf, hexOfHsv, hsvOf } from "../src/email-style.js";

describe("a color in the picker", () => {
  it("is read as hue, saturation and brightness from any color core takes", () => {
    expect(hsvOf("#ff0000")).toStrictEqual({ h: 0, s: 1, v: 1 });
    expect(hsvOf("#0f0")).toStrictEqual({ h: 120, s: 1, v: 1 });
    expect(hsvOf("rgb(0, 0, 255)")).toStrictEqual({ h: 240, s: 1, v: 1 });
    expect(hsvOf("#808080")).toStrictEqual({ h: 0, s: 0, v: 128 / 255 });
  });

  it("has no color to show when it's not one core takes", () => {
    expect(hsvOf("red")).toBeUndefined();
  });

  it("is written back as #rrggbb", () => {
    expect(hexOfHsv({ h: 0, s: 1, v: 1 })).toBe("#ff0000");
    expect(hexOfHsv({ h: 210, s: 0.5, v: 0.8 })).toBe("#6699cc");
    expect(hexOfHsv({ h: 360, s: 1, v: 1 })).toBe("#ff0000");
    expect(hexOfHsv({ h: 0, s: 0, v: 0 })).toBe("#000000");
  });

  it("reads built-in Email Inspector defaults from core styles", () => {
    expect({
      buttonRadius: builtInOf("buttonBorderRadius"),
      emailBg: builtInOf("emailBackgroundColor"),
      h1Size: builtInOf("heading1FontSize"),
      textSize: builtInOf("textFontSize"),
    }).toMatchObject({
      buttonRadius: expect.any(Number),
      emailBg: undefined,
      h1Size: expect.any(Number),
      textSize: expect.any(Number),
    });
  });
});
