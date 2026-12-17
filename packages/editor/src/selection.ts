import { closestPlace, isOfText } from "./editor-places.js";
import type { EditorFocus } from "./focus.js";
import type { TextBlockView } from "./text-block-view.js";

/*
 * Which Block, Row or Column is selected, and whether its text is being
 * edited. Everything else in the editor asks this module to select something.
 * Focus is the focus module's.
 */

/** What can be selected in the editor: a Block, a Column, or a Row. */
export type SelectionTarget =
  | { blockId: string }
  | { columnId: string }
  | { rowId: string };

/** A Block, which the Selection bar acts on, a Row, a Column, or nothing. */
type Selected = SelectionTarget | undefined;

interface SelectionHost {
  focus: Pick<
    EditorFocus,
    "focused" | "focusWhenRendered" | "restoring" | "revealBlock"
  >;
  /** Whether the editor's ownerDocument currently has focus. */
  hasDocumentFocus: () => boolean;
  requestUpdate: () => void;
  /** A Block's text, once its editor has been made. */
  textOf: (blockId: string) => TextBlockView | undefined;
  /** The selection changed, so what describes it is out of date. */
  onSelect: () => void;
}

export type EditorSelection = ReturnType<typeof createSelection>;

export const createSelection = ({
  focus,
  hasDocumentFocus,
  onSelect,
  requestUpdate,
  textOf,
}: SelectionHost) => {
  let selected: Selected;
  /**
   * Whether focus is in the selected Block's text or a place that belongs to
   * it.
   */
  let editingText = false;
  let syncTimer: ReturnType<typeof setTimeout> | undefined;

  const scheduleSync = () => {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = undefined;
      syncEditingText();
    }, 0);
  };

  const selectedBlockId = () =>
    selected && "blockId" in selected ? selected.blockId : undefined;

  const selectedRowId = () =>
    selected && "rowId" in selected ? selected.rowId : undefined;

  const selectedColumnId = () =>
    selected && "columnId" in selected ? selected.columnId : undefined;

  const isSelected = (target: Selected) => {
    if (target === undefined) {
      return selected === undefined;
    }
    if ("blockId" in target) {
      return target.blockId === selectedBlockId();
    }
    return "rowId" in target
      ? target.rowId === selectedRowId()
      : target.columnId === selectedColumnId();
  };

  /**
   * Selects a Block, a Row, a Column or nothing, which the Selection bar then shows.
   * Whether a Block's text is being edited is up to where focus is.
   */
  const select = (target: Selected) => {
    if (isSelected(target)) {
      return;
    }
    selected = target;
    editingText = false;
    onSelect();
  };

  /** Focus on a Block, or in its text, selects the Block. */
  const focusedOn = (blockId: string, inText: boolean) => {
    // While focus is being restored, the Block is selected already.
    if (!focus.restoring) {
      select({ blockId });
    }
    if (editingText !== inText) {
      editingText = inText;
      requestUpdate();
    }
  };

  /**
   * Clears `editingText` once the window has focus and focus isn't in a
   * Block's text or a place that belongs to it.
   */
  const syncEditingText = () => {
    if (!(editingText && hasDocumentFocus())) {
      return;
    }
    const element = focus.focused();
    if (!(element && (closestPlace(element, "text") || isOfText(element)))) {
      editingText = false;
      requestUpdate();
    }
  };

  return {
    /** Before an update: drops a selection that the update's email no longer has. */
    beforeUpdate(email: {
      blockIds: ReadonlySet<string>;
      columnIds: ReadonlySet<string>;
      rowIds: ReadonlySet<string>;
    }) {
      const blockId = selectedBlockId();
      const rowId = selectedRowId();
      const columnId = selectedColumnId();
      if (
        (blockId !== undefined && !email.blockIds.has(blockId)) ||
        (rowId !== undefined && !email.rowIds.has(rowId)) ||
        (columnId !== undefined && !email.columnIds.has(columnId))
      ) {
        select(undefined);
      }
    },

    get blockId() {
      return selectedBlockId();
    },

    /** Cancels any pending focus-sync timer, as on disconnect. */
    clear() {
      clearTimeout(syncTimer);
      syncTimer = undefined;
    },

    get columnId() {
      return selectedColumnId();
    },

    get editingText() {
      return editingText;
    },

    /** Exits inline text editing without changing the selected Block. */
    exitTextEditing() {
      if (editingText) {
        editingText = false;
        requestUpdate();
      }
    },

    onBlockFocus(blockId: string) {
      const wasEditingThis = editingText && selectedBlockId() === blockId;
      focusedOn(blockId, false);
      if (!wasEditingThis) {
        focus.revealBlock(blockId);
      }
    },

    /**
     * The text stops being edited once focus leaves it and what belongs to it. State
     * rather than CSS, which would hide the bar while focus is on its way there.
     * Checked once focus has landed: the window losing focus while a URL is
     * copied elsewhere leaves the bar as it is, and re-entering the editor or
     * window clears it if focus isn't back in the text.
     */
    onBlockFocusout() {
      if (!editingText) {
        return;
      }
      scheduleSync();
    },

    onFocusin() {
      syncEditingText();
    },

    onWindowFocus() {
      if (!editingText) {
        return;
      }
      scheduleSync();
    },

    onTextFocus(blockId: string) {
      focusedOn(blockId, true);
    },

    get rowId() {
      return selectedRowId();
    },

    select,

    /**
     * Selects a Block that has just landed, added or dropped, with focus in its
     * text if it has any. Unlike focus on the Block, focus in its text doesn't
     * scroll.
     */
    selectLanded(blockId: string | undefined) {
      select(blockId === undefined ? undefined : { blockId });
      if (blockId !== undefined) {
        focus.focusWhenRendered({ blockId, on: "text" });
        focus.revealBlock(blockId);
      }
    },

    /**
     * Selects a Row instead of any Block, and the Selection bar shows it. The
     * bar's chip takes focus, so typing can't go on in a Block's text, with its
     * focus ring when this was from the keyboard.
     */
    selectRow(rowId: string, fromKeyboard: boolean) {
      select({ rowId });
      focus.focusWhenRendered(
        { action: "chip", on: "bar" },
        { focusVisible: fromKeyboard }
      );
    },

    /**
     * Selects a Column, as `selectRow` selects a Row, and the Selection bar
     * shows its settings.
     */
    selectColumn(columnId: string, fromKeyboard: boolean) {
      select({ columnId });
      focus.focusWhenRendered(
        { action: "chip", on: "bar" },
        { focusVisible: fromKeyboard }
      );
    },

    /** The selected Block's text, if it has any. */
    get selectedText() {
      const blockId = selectedBlockId();
      return blockId === undefined ? undefined : textOf(blockId);
    },
  };
};
