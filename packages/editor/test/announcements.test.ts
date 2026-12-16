import { nothing } from "lit";
import { describe, expect, it, vi } from "vitest";

import { createAnnouncements } from "../src/announcements.js";
import { createEditingActions } from "../src/editing-actions.js";

const renderedWords = (region: ReturnType<typeof createAnnouncements>) => {
  const keyedResult = region.render().values[1] as {
    values: [number, { values: [string] }];
  };
  return keyedResult.values[1].values[0];
};

const nothingFn = (): undefined => {
  // No email needed when verifying history-step announcement clearing.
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

  it("clear empties the live region silently without requesting a re-render", () => {
    let updates = 0;
    const region = createAnnouncements({
      email: () => {},
      requestUpdate: () => {
        updates += 1;
      },
      text: (id) => id,
    });

    region.say("Moved to Row 1, Column 1, position 2 of 2.");
    expect(renderedWords(region)).toBe(
      "Moved to Row 1, Column 1, position 2 of 2."
    );
    expect(updates).toBe(1);

    region.clear();
    expect(updates).toBe(1);
    expect(renderedWords(region)).toBe("");
  });

  it("clears a prior move announcement when undo steps a non-move or multi-block layout move", () => {
    const region = createAnnouncements({
      email: () => {},
      requestUpdate: () => {},
      text: (id) => id,
    });
    const actions = createEditingActions({
      announcements: region,
      apply: nothingFn,
      drawableEmail: nothingFn,
      drawnEmail: nothingFn,
      email: nothingFn,
      focus: {
        focus: vi.fn<() => boolean>(() => true),
        focusWhenRendered: vi.fn<() => void>(),
        revealBlock: vi.fn<() => void>(),
        revealRow: vi.fn<() => void>(),
      },
      pasteFiles: nothingFn as never,
      selection: {
        blockId: undefined,
        columnId: undefined,
        rowId: undefined,
        select: vi.fn<() => void>(),
        selectLanded: vi.fn<() => void>(),
        selectRow: vi.fn<() => void>(),
      },
      text: (id) => id,
    });

    // Undo of a non-move operation clears the previous shown move announcement.
    region.say("Moved to Row 1, Column 1, position 2 of 2.");
    expect(renderedWords(region)).toBe(
      "Moved to Row 1, Column 1, position 2 of 2."
    );
    actions.onOperations([]);
    actions.historyStepped("undo");
    expect(renderedWords(region)).toBe("");

    // Undo of a layout change that moved multiple Blocks clears the live region
    // rather than announcing a single Block.
    region.say("The Block can't move left.");
    expect(renderedWords(region)).toBe("The Block can't move left.");
    actions.onOperations([
      {
        blockId: "b1",
        from: { columnId: "c1", index: 0 },
        to: { columnId: "c2", index: 0 },
        type: "move",
      },
      {
        blockId: "b2",
        from: { columnId: "c1", index: 1 },
        to: { columnId: "c3", index: 0 },
        type: "move",
      },
    ]);
    actions.historyStepped("undo");
    expect(renderedWords(region)).toBe("");
  });
});
