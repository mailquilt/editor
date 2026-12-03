import { describe, expect, it } from "vitest";

import { cornerChoices, settingAction } from "../src/style-panel.js";

describe(cornerChoices, () => {
  it("keeps the three presets when corners are unset or match a preset", () => {
    expect(cornerChoices(undefined).map(({ radius }) => radius)).toStrictEqual([
      0, 8, 100,
    ]);
    expect(cornerChoices(0).map(({ radius }) => radius)).toStrictEqual([
      0, 8, 100,
    ]);
    expect(cornerChoices(8).map(({ radius }) => radius)).toStrictEqual([
      0, 8, 100,
    ]);
    expect(cornerChoices(100).map(({ radius }) => radius)).toStrictEqual([
      0, 8, 100,
    ]);
  });

  it("adds a fourth custom choice with a preview capped at 8px for any other radius", () => {
    expect(cornerChoices(12)).toStrictEqual([
      { drawn: 0, label: "style.square", radius: 0 },
      { drawn: 4, label: "style.rounded", radius: 8 },
      { drawn: 8, label: "style.pill", radius: 100 },
      { custom: true, drawn: 6, label: undefined, radius: 12 },
    ]);
    expect(cornerChoices(3).at(-1)).toStrictEqual({
      custom: true,
      drawn: 2,
      label: undefined,
      radius: 3,
    });
    expect(cornerChoices(1).at(-1)).toStrictEqual({
      custom: true,
      drawn: 1,
      label: undefined,
      radius: 1,
    });
    expect(cornerChoices(20).at(-1)).toStrictEqual({
      custom: true,
      drawn: 8,
      label: undefined,
      radius: 20,
    });
  });
});

describe(settingAction, () => {
  it("focuses the matching corner radio, including a custom value, or Square when unset", () => {
    expect(settingAction("buttonBorderRadius", undefined)).toBe(
      "style-corner-0"
    );
    expect(settingAction("buttonBorderRadius", 8)).toBe("style-corner-8");
    expect(settingAction("buttonBorderRadius", 12)).toBe("style-corner-12");
    expect(settingAction("textColor", "#112233")).toBe("style-textColor");
  });
});
