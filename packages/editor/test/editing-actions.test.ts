import { describe, expect, it, vi } from "vitest";

import { createEditingActions } from "../src/editing-actions.js";

const nothing = (): undefined => {
  // No email loaded in this test.
};

const makeActions = (
  overrides: {
    selectedRowId?: string;
    pasteFiles?: () => unknown;
  } = {}
) => {
  const announcements = {
    blockMoved: vi.fn<() => void>(),
    rowMoved: vi.fn<() => void>(),
    say: vi.fn<() => void>(),
  };
  const focus = {
    focus: vi.fn<() => boolean>(() => true),
    focusWhenRendered: vi.fn<() => void>(),
    revealBlock: vi.fn<() => void>(),
    revealRow: vi.fn<() => void>(),
  };
  const actions = createEditingActions({
    announcements,
    apply: nothing,
    drawableEmail: nothing,
    drawnEmail: nothing,
    email: nothing,
    focus,
    pasteFiles: (overrides.pasteFiles ?? nothing) as never,
    selection: {
      blockId: undefined,
      columnId: undefined,
      rowId: overrides.selectedRowId,
      select: vi.fn<() => void>(),
      selectLanded: vi.fn<() => void>(),
      selectRow: vi.fn<() => void>(),
    },
    text: (id) => id,
  });
  return { actions, announcements, focus };
};

describe(createEditingActions, () => {
  it("returns silently from moveRow when no email is loaded", () => {
    const { actions, announcements } = makeActions();

    actions.moveRow("r1", "up");
    actions.moveRow("r1", "down");

    expect(announcements.say).not.toHaveBeenCalled();
  });

  it("reveals the moved Row after undoing or redoing a single move of the selected Row", () => {
    const { actions, announcements, focus } = makeActions({
      selectedRowId: "r2",
    });

    actions.onOperations([
      { fromIndex: 0, rowId: "r2", toIndex: 1, type: "move" } as never,
    ]);
    actions.historyStepped("undo");

    expect(announcements.rowMoved).toHaveBeenCalledWith(
      "r2",
      "said.undoMovedRow"
    );
    expect(focus.revealRow).toHaveBeenCalledWith("r2");

    focus.revealRow.mockClear();
    actions.onOperations([
      { fromIndex: 0, rowId: "r1", toIndex: 1, type: "move" } as never,
    ]);
    actions.historyStepped("redo");

    expect(focus.revealRow).not.toHaveBeenCalled();
  });
});
