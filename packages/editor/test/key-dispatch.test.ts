import { describe, expect, it, vi } from "vitest";

import { place } from "../src/editor-places.js";
import type { EditorFocus } from "../src/focus.js";
import { createKeyDispatch } from "../src/key-dispatch.js";

const noop = () => {
  // Unused handler in this test.
};
const nope = () => false;
const nothing = (): undefined => {
  // Returns undefined.
};

/** Minimal DOM-like element supporting closest/matches/dataset for key dispatch tests. */
const makeElement = (
  placeName: string,
  { focused = false }: { focused?: boolean } = {}
) => {
  const element = {
    closest: (selector: string) =>
      selector.startsWith("[data-place]") ||
      selector.includes(`[data-place="${placeName}"]`)
        ? element
        : null,
    dataset: { place: placeName },
    getAttribute: (name: string) => (name === "data-place" ? placeName : null),
    matches: (selector: string) => (selector === ":focus" ? focused : false),
    parentElement: null,
  };
  return element as unknown as HTMLElement;
};

const makeHost = (
  overrides: Partial<Parameters<typeof createKeyDispatch>[0]> = {}
): Parameters<typeof createKeyDispatch>[0] => ({
  adding: {
    closePanel: noop,
    closePicker: noop,
    openPanel: noop,
  },
  bar: {
    closeMenu: noop,
    closeMore: noop,
    closePopover: noop,
  },
  canStep: () => true,
  checking: () => false,
  closeRefusal: noop,
  drafts: { discard: noop },
  editing: {
    copyBlock: noop,
    copyRow: noop,
    cutBlock: noop,
    cutRow: noop,
    deleteBlock: noop,
    deleteRow: noop,
    duplicateBlock: nope,
    duplicateRow: noop,
    moveBlock: noop,
    moveRow: noop,
    paste: nope,
    selectNeighbour: noop,
  },
  fieldMergeTags: {
    closeMergeTagPicker: noop,
    isOpenIn: () => false,
    moveInMergeTagPicker: noop,
    pickMergeTag: noop,
  },
  firstBlockIn: nothing,
  firstBlockInColumn: nothing,
  focus: {
    focus: () => true,
    focused: () => null,
    focusIsOutsideText: false,
  } as unknown as Pick<EditorFocus, "focus" | "focused" | "focusIsOutsideText">,
  hasMoreRefusal: () => false,
  hasRefusal: () => false,
  isDragging: () => false,
  linkForm: { cancel: noop, open: noop },
  selection: {
    columnId: undefined,
    rowId: undefined,
    select: noop,
    selectedText: undefined,
    selectRow: noop,
  },
  stepHistory: noop,
  style: {
    closePopover: noop,
    moveFont: noop,
    nudgeColor: noop,
    pickFont: noop,
    tabOut: noop,
  },
  ...overrides,
});

const keydownEvent = (
  target: EventTarget,
  init: Partial<KeyboardEvent> & { key: string }
) => {
  const preventDefault = vi.fn<() => void>();
  const stopPropagation = vi.fn<() => void>();
  const event = {
    altKey: false,
    code: init.key,
    ctrlKey: false,
    defaultPrevented: false,
    isComposing: false,
    keyCode: 0,
    metaKey: false,
    preventDefault,
    repeat: false,
    shiftKey: false,
    stopPropagation,
    target,
    ...init,
  };
  return event as unknown as KeyboardEvent & {
    preventDefault: typeof preventDefault;
    stopPropagation: typeof stopPropagation;
  };
};

describe("key dispatch", () => {
  it("keeps Alt+ArrowLeft inside linkField when the Merge Tag picker is open on non-Apple platforms", () => {
    vi.stubGlobal("navigator", { platform: "Linux" });
    const linkInput = makeElement(place("linkField"));
    const dispatch = createKeyDispatch(
      makeHost({
        fieldMergeTags: {
          closeMergeTagPicker: noop,
          isOpenIn: (target) => target === linkInput,
          moveInMergeTagPicker: noop,
          pickMergeTag: noop,
        },
      })
    );
    const event = keydownEvent(linkInput, {
      altKey: true,
      key: "ArrowLeft",
    });

    dispatch.onKeydown(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
  });

  it("unselects the Column when firstBlockInColumn returns undefined", () => {
    const select = vi.fn<(target: unknown) => void>();
    const columnBar = makeElement(place("columnBar"));
    const dispatch = createKeyDispatch(
      makeHost({
        firstBlockInColumn: nothing,
        selection: {
          columnId: "col-1",
          rowId: undefined,
          select,
          selectedText: undefined,
          selectRow: noop,
        },
      })
    );
    const event = keydownEvent(columnBar, { key: "Escape" });

    dispatch.onKeydown(event);

    expect(select).toHaveBeenCalledWith(undefined);
  });

  it("clears selection on Escape in blockBar when the selected Block is hidden", () => {
    const select = vi.fn<(target: unknown) => void>();
    const blockBar = makeElement(place("blockBar"));
    const dispatch = createKeyDispatch(
      makeHost({
        focus: {
          focus: () => false,
          focused: () => null,
          focusIsOutsideText: false,
        } as unknown as Pick<
          EditorFocus,
          "focus" | "focused" | "focusIsOutsideText"
        >,
        selection: {
          columnId: undefined,
          rowId: undefined,
          select,
          selectedText: undefined,
          selectRow: noop,
        },
      })
    );
    const event = keydownEvent(blockBar, { key: "Escape" });

    dispatch.onKeydown(event);

    expect(select).toHaveBeenCalledWith(undefined);
  });

  it("lets a second editor's runClipboard handle its own copy event when focus is in an earlier editor", () => {
    const firstBlock = makeElement(place("block"));
    const copyFirst = vi.fn<(data: DataTransfer) => void>();
    const copySecond = vi.fn<(data: DataTransfer) => void>();
    const first = createKeyDispatch(
      makeHost({
        editing: { ...makeHost().editing, copyBlock: copyFirst },
        focus: {
          focus: () => true,
          focused: () => firstBlock,
          focusIsOutsideText: false,
        } as unknown as Pick<
          EditorFocus,
          "focus" | "focused" | "focusIsOutsideText"
        >,
      })
    );
    const clipboardData = {} as DataTransfer;
    const execCommand = vi.fn<() => boolean>(() => {
      const stopPropagation = vi.fn<() => void>();
      const event = {
        clipboardData,
        preventDefault: noop,
        stopPropagation,
        type: "copy",
      } as unknown as Event;
      // Earlier-mounted editor's capture listener runs first.
      first.onClipboard(event);
      if (stopPropagation.mock.calls.length === 0) {
        second.onClipboard(event);
      }
      return true;
    });
    const second = createKeyDispatch(
      makeHost({
        editing: { ...makeHost().editing, copyBlock: copySecond },
        ownerDocument: () => ({ execCommand }) as unknown as Document,
      })
    );
    second.runClipboard("copyBlock", false);

    expect(copyFirst).not.toHaveBeenCalled();
    expect(copySecond).toHaveBeenCalledWith(clipboardData);
  });

  it("blocks mutating shortcuts and clipboard edits when isReadOnly is true while preserving navigation, copy, and Alt+Arrow Back guard", () => {
    const moveBlock = vi.fn<() => void>();
    const deleteBlock = vi.fn<() => void>();
    const duplicateBlock = vi.fn<() => boolean>(() => true);
    const selectNeighbour = vi.fn<() => void>();
    const openAddPanel = vi.fn<() => void>();
    const openLinkField = vi.fn<() => void>();
    const focusFn = vi.fn<() => boolean>(() => true);
    const copyBlock = vi.fn<() => void>();
    const cutBlock = vi.fn<() => void>();
    const paste = vi.fn<() => boolean>(() => true);
    const block = makeElement(place("block"));
    const textEl = makeElement(place("text"));

    const dispatch = createKeyDispatch(
      makeHost({
        adding: {
          closePanel: noop,
          closePicker: noop,
          openPanel: openAddPanel,
        },
        editing: {
          ...makeHost().editing,
          copyBlock,
          cutBlock,
          deleteBlock,
          duplicateBlock,
          moveBlock,
          paste,
          selectNeighbour,
        },
        focus: {
          focus: focusFn,
          focused: () => block,
          focusIsOutsideText: false,
        } as unknown as Pick<
          EditorFocus,
          "focus" | "focused" | "focusIsOutsideText"
        >,
        isReadOnly: () => true,
        linkForm: { cancel: noop, open: openLinkField },
      })
    );

    const altLeft = keydownEvent(block, { altKey: true, key: "ArrowLeft" });
    const modK = keydownEvent(block, { ctrlKey: true, key: "k" });
    dispatch.onKeydown(altLeft);
    dispatch.onKeydown(keydownEvent(block, { key: "Backspace" }));
    dispatch.onKeydown(keydownEvent(block, { ctrlKey: true, key: "d" }));
    dispatch.onKeydown(keydownEvent(block, { key: "Enter" }));
    dispatch.onKeydown(keydownEvent(block, { key: "/" }));
    dispatch.onKeydown(modK);

    // Navigation and Copy remain allowed in readOnly.
    dispatch.onKeydown(keydownEvent(block, { key: "ArrowDown" }));

    const clipboardData = {} as DataTransfer;
    dispatch.onClipboard({
      clipboardData,
      preventDefault: noop,
      stopPropagation: noop,
      type: "copy",
    } as unknown as Event);
    dispatch.onClipboard({
      clipboardData,
      preventDefault: noop,
      stopPropagation: noop,
      type: "cut",
    } as unknown as Event);
    dispatch.onClipboard({
      clipboardData,
      preventDefault: noop,
      stopPropagation: noop,
      type: "paste",
    } as unknown as Event);

    const beforeInputPrevent = vi.fn<() => void>();
    dispatch.onBeforeInput({
      inputType: "insertText",
      preventDefault: beforeInputPrevent,
      stopPropagation: noop,
      target: textEl,
    } as unknown as InputEvent);

    expect({
      altLeftPrevented: altLeft.preventDefault.mock.calls.length,
      beforeInputPrevented: beforeInputPrevent.mock.calls.length,
      copyCalls: copyBlock.mock.calls.length,
      cutCalls: cutBlock.mock.calls.length,
      deleteCalls: deleteBlock.mock.calls.length,
      duplicateCalls: duplicateBlock.mock.calls.length,
      focusCalls: focusFn.mock.calls.length,
      modKPrevented: modK.preventDefault.mock.calls.length,
      moveCalls: moveBlock.mock.calls.length,
      openAddCalls: openAddPanel.mock.calls.length,
      openLinkCalls: openLinkField.mock.calls.length,
      pasteCalls: paste.mock.calls.length,
      selectNeighbourCalls: selectNeighbour.mock.calls.length,
    }).toStrictEqual({
      altLeftPrevented: 1,
      beforeInputPrevented: 1,
      copyCalls: 1,
      cutCalls: 0,
      deleteCalls: 0,
      duplicateCalls: 0,
      focusCalls: 0,
      modKPrevented: 0,
      moveCalls: 0,
      openAddCalls: 0,
      openLinkCalls: 0,
      pasteCalls: 0,
      selectNeighbourCalls: 1,
    });
  });
});
