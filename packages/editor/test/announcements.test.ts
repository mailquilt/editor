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
});
