import { nothing } from "lit";
import { describe, expect, it } from "vitest";

import { createAnnouncements } from "../src/announcements.js";

const renderedWords = (region: ReturnType<typeof createAnnouncements>) => {
  const keyedResult = region.render().values[1] as {
    values: [number, { values: [string] }];
  };
  return keyedResult.values[1].values[0];
};

describe(createAnnouncements, () => {
  it("keeps an unshown queued announcement when say is called with empty words", () => {
    let updates = 0;
    const region = createAnnouncements({
      email: () => {},
      requestUpdate: () => {
        updates += 1;
      },
      text: (id) => id,
    });

    region.say("Row 1 moved.");
    region.say("");

    expect(renderedWords(region)).toBe("Row 1 moved.");
    expect(updates).toBe(1);

    // Once shown, say("") clears it.
    region.say("");
    expect(renderedWords(region)).toBe("");
    expect(updates).toBe(2);
  });

  it("defers pending announcements when render(false) is called and keeps one Lit template across active toggles", () => {
    const region = createAnnouncements({
      email: () => {},
      requestUpdate: () => {},
      text: (id) => id,
    });

    region.say("Row moved to position 2 of 2.");
    // Rendered suppressed while a phone modal sheet is open: does not mark shown.
    const suppressed = region.render(false);
    expect(suppressed.values[1]).toBe(nothing);
    expect(region.takePending()).toStrictEqual({
      id: 1,
      text: "Row moved to position 2 of 2.",
    });
    // Consumed once.
    expect(region.takePending()).toBeUndefined();

    // Closing the sheet reuses the exact same Lit template strings so the
    // <div role="status"> DOM node is preserved rather than torn down.
    region.say("After sheet closed.");
    const active = region.render(true);
    expect(active.strings).toBe(suppressed.strings);
    expect(renderedWords(region)).toBe("After sheet closed.");
  });
});
