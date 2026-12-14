import type {
  ApplyResult,
  BlocksDocument,
  BlockType,
  Command,
  Operation,
  Row,
  RowLayout,
} from "@mailquilt/core";
import { rowLayoutOf } from "@mailquilt/core/internal";

import type { Announcements } from "./announcements.js";
import { writeCopy } from "./clipboard.js";
import type { Pasted } from "./clipboard.js";
import type { EditorFocus } from "./focus.js";
import type { PasteTarget } from "./paste-below.js";
import {
  blockPlace,
  dropCommand,
  locate,
  locateColumn,
  locateRow,
  moveCommand,
  moveRowCommand,
  neighbourBlockId,
  placeIn,
  selectedRowPosition,
} from "./positions.js";
import type {
  ColumnPosition,
  Direction,
  DropPosition,
  RowPosition,
} from "./positions.js";
import type { PasteRefusal } from "./refusal-notice.js";
import type { OfferedSavedRow } from "./saved-rows.js";
import type { EditorSelection } from "./selection.js";
import type { StringId } from "./strings.js";
import { blockTypeName } from "./text.js";
import type { Text } from "./text.js";

/**
 * What the editor does to the email's Blocks and Rows: adding, deleting and
 * moving them, and where what's added goes. Each change is applied by the
 * element, which reports it, and then selected, focused or announced here.
 */

type MoveOperation = Extract<Operation, { type: "move" }>;

interface EditingHost {
  /** Applies a Command and reports the change. */
  apply: (command: Command) => ApplyResult | undefined;
  /** The email as it is now. */
  email: () => BlocksDocument | undefined;
  /**
   * The email whose Rows and Columns can take an added or moved Block on the
   * device being viewed (excluding folded and hidden Rows, and in hide mode,
   * hidden Blocks).
   */
  drawableEmail: () => BlocksDocument | undefined;
  /**
   * The email as the Canvas draws it on the device being viewed, which the
   * arrow keys and focus after a delete go through.
   */
  drawnEmail: () => BlocksDocument | undefined;
  announcements: Pick<Announcements, "blockMoved" | "rowMoved" | "say">;
  /** Called when a paste was refused, with the reason's string ID. */
  onPasteRefused?: (reason: PasteRefusal) => void;
  /** Called right before applying a paste that could alter the email or upload files. */
  onPasteStart?: () => void;
  /**
   * Adds an Image Block for each pasted image where a paste lands, and uploads
   * it, as a drop does, and returns the one selected and whether any file was
   * refused. Refused without `uploadImage`.
   */
  pasteFiles: (
    files: File[],
    position: DropPosition
  ) => { blockId: string; refusedFiles: boolean } | undefined;
  focus: Pick<
    EditorFocus,
    "focus" | "focusWhenRendered" | "revealBlock" | "revealRow"
  >;
  selection: Pick<
    EditorSelection,
    "blockId" | "columnId" | "rowId" | "select" | "selectLanded" | "selectRow"
  >;
  text: Text;
}

/** What's said when the selected Block can't move, each way. */
const BLOCK_CANT_MOVE = {
  down: "said.blockCantMoveDown",
  left: "said.blockCantMoveLeft",
  right: "said.blockCantMoveRight",
  up: "said.blockCantMoveUp",
} as const satisfies Record<Direction, StringId>;

const EQUAL_LAYOUTS: readonly RowLayout[] = [
  "100",
  "50/50",
  "33/33/33",
  "25/25/25/25",
];

/**
 * A Row's layout, or for Column widths that aren't one, as a saved email may
 * have, the layout with as many Columns, all the same width.
 */
const layoutOf = (row: Row): RowLayout =>
  rowLayoutOf(row) ?? EQUAL_LAYOUTS[row.columns.length - 1] ?? "100";

/**
 * The Command that inserts a copy of a Row at `index`, as a paste, a duplicate
 * or a Saved Row does: its props, and its Columns' and Blocks', with new IDs.
 */
export const copyRowCommand = (row: Row, index: number): Command => ({
  columns: row.columns.map(({ blocks, props }) => ({
    blocks: blocks.map(
      (block) =>
        ({
          props: block.props,
          type: block.type,
        }) as unknown as Extract<
          Command,
          { type: "insertRow" }
        >["columns"] extends readonly (infer C)[] | undefined
          ? C extends { blocks: readonly (infer B)[] }
            ? B
            : never
          : never
    ),
    props,
  })),
  index,
  layout: layoutOf(row),
  props: row.props,
  type: "insertRow",
});

export type EditingActions = ReturnType<typeof createEditingActions>;

export const createEditingActions = ({
  announcements,
  apply,
  drawableEmail,
  drawnEmail,
  email: current,
  focus,
  onPasteRefused,
  onPasteStart,
  pasteFiles,
  selection,
  text,
}: EditingHost) => {
  /** What the latest change moved, for undo and redo to announce. */
  let lastMoves: MoveOperation[] = [];

  const selectedBlock = (email: BlocksDocument) => {
    const { blockId } = selection;
    return blockId === undefined ? undefined : locate(email, blockId);
  };

  const selectedRow = (email: BlocksDocument): RowPosition | undefined => {
    const { rowId } = selection;
    return rowId === undefined ? undefined : locateRow(email, rowId);
  };

  const selectedColumn = (
    email: BlocksDocument
  ): ColumnPosition | undefined => {
    const { columnId } = selection;
    return columnId === undefined ? undefined : locateColumn(email, columnId);
  };

  /**
   * After the selected Block, at the end of the selected Column or the
   * selected Row's first Column, or else at the end of the email.
   */
  const defaultBlockPosition = (email: BlocksDocument) => {
    const selected = selectedBlock(email);
    if (selected) {
      return { columnId: selected.columnId, index: selected.index + 1 };
    }
    const visibleRow = (drawableEmail() ?? email).rows.at(-1);
    const column =
      selectedColumn(email)?.column ??
      selectedRow(email)?.row.columns[0] ??
      (visibleRow && locateRow(email, visibleRow.id)?.row.columns.at(-1));
    return column && { columnId: column.id, index: column.blocks.length };
  };

  /** After the selected Row, or the selected Column's or Block's Row, or else at the end. */
  const newRowIndex = (email: BlocksDocument) => {
    const row = selectedRowPosition(email, selection);
    return row === undefined ? email.rows.length : row.rowIndex + 1;
  };

  /**
   * From the keyboard, focus goes to the next Block, or else the one before,
   * as the deleted Block's toolbar had it.
   */
  const deleteBlock = (
    fromKeyboard: boolean,
    said = text("said.blockDeleted")
  ) => {
    const email = current();
    const { blockId } = selection;
    if (!email || blockId === undefined) {
      return;
    }
    const drawn = drawnEmail() ?? email;
    const neighbour =
      neighbourBlockId(drawn, blockId, "down") ??
      neighbourBlockId(drawn, blockId, "up");
    if (apply({ blockId, type: "removeBlock" })?.ok) {
      announcements.say(said);
      if (fromKeyboard && neighbour !== undefined) {
        focus.focusWhenRendered({
          blockId: neighbour,
          on: "block",
        });
      }
    }
  };

  /**
   * From the keyboard, the next Row is selected, or else the one before, and
   * focus stays where it is in the Selection bar, which then acts on that
   * Row, so the next press deletes that one.
   */
  const deleteRow = (
    rowId: string,
    fromKeyboard: boolean,
    said = text("said.rowDeleted")
  ) => {
    const email = current();
    const position = email && locateRow(email, rowId);
    const drawnIds = new Set(
      email ? (drawnEmail() ?? email).rows.map(({ id }) => id) : undefined
    );
    const neighbour =
      position &&
      (email.rows
        .slice(position.rowIndex + 1)
        .find(({ id }) => drawnIds.has(id)) ??
        email.rows
          .slice(0, position.rowIndex)
          .findLast(({ id }) => drawnIds.has(id)));
    if (apply({ rowId, type: "removeRow" })?.ok) {
      announcements.say(said);
      if (fromKeyboard && neighbour) {
        selection.select({ rowId: neighbour.id });
        focus.revealRow(neighbour.id);
      }
    }
  };

  /** Puts the selected Block on the clipboard, and returns where it is. */
  const writeBlock = (data: DataTransfer) => {
    const email = current();
    const selected = email && selectedBlock(email);
    if (!selected) {
      return;
    }
    writeCopy(data, { block: selected.block });
    return blockPlace(email, selected.block.id);
  };

  /** Puts a Row on the clipboard, and returns where it is. */
  const writeRow = (rowId: string, data: DataTransfer) => {
    const email = current();
    const position = email && locateRow(email, rowId);
    if (!position) {
      return;
    }
    writeCopy(data, { row: position.row });
    return placeIn(position.rowIndex, email.rows.length);
  };

  /** Says a new Block's type and where it is. */
  const announceAdded = (
    blockId: string | undefined,
    labelOverride?: string
  ) => {
    const email = current();
    const position = email && blockId !== undefined && locate(email, blockId);
    if (position) {
      announcements.say(
        text("said.blockAdded", {
          ...blockPlace(email, blockId),
          type: labelOverride ?? blockTypeName(position.block.type, text),
        })
      );
    }
  };

  const pasteLanding = (
    email: BlocksDocument,
    afterRow?: string,
    target?: PasteTarget
  ): { nextRowIndex: number; position: DropPosition } | undefined => {
    if (target) {
      if (target.kind === "block") {
        const block = locate(email, target.id);
        return block
          ? {
              nextRowIndex: block.rowIndex + 1,
              position: { columnId: block.columnId, index: block.index + 1 },
            }
          : undefined;
      }
      if (target.kind === "row") {
        const row = locateRow(email, target.id);
        return row
          ? {
              nextRowIndex: row.rowIndex + 1,
              position: { rowIndex: row.rowIndex + 1 },
            }
          : undefined;
      }
      return {
        nextRowIndex: email.rows.length,
        position: { rowIndex: email.rows.length },
      };
    }
    const block = afterRow === undefined ? selectedBlock(email) : undefined;
    const row =
      afterRow === undefined ? selectedRow(email) : locateRow(email, afterRow);
    const rowIndex = (row ?? block)?.rowIndex;
    const nextRowIndex =
      rowIndex === undefined ? email.rows.length : rowIndex + 1;
    return {
      nextRowIndex,
      position: block
        ? { columnId: block.columnId, index: block.index + 1 }
        : { rowIndex: nextRowIndex },
    };
  };

  const applyPastedContent = (
    pasted: Exclude<Pasted, { refused: unknown }>,
    landing: { nextRowIndex: number; position: DropPosition },
    fromKeyboard: boolean
  ) => {
    const { nextRowIndex, position } = landing;
    if ("files" in pasted) {
      const result = pasteFiles(pasted.files, position);
      if (result === undefined) {
        return false;
      }
      if (!result.refusedFiles) {
        announcements.blockMoved(result.blockId, "said.blockPasted");
      }
      return true;
    }
    if ("row" in pasted) {
      const result = apply(copyRowCommand(pasted.row, nextRowIndex));
      if (!result?.ok || result.createdId === undefined) {
        return false;
      }
      selection.selectRow(result.createdId, fromKeyboard);
      announcements.rowMoved(result.createdId, "said.rowPasted");
      return true;
    }
    const { props, type: blockType } = pasted.block;
    const result = apply(
      ("columnId" in position
        ? { blockType, props, ...position, type: "insertBlock" }
        : {
            blockType,
            props,
            ...position,
            type: "insertBlockInNewRow",
          }) as Command
    );
    if (!result?.ok || result.createdId === undefined) {
      return false;
    }
    const blockId = result.createdId;
    selection.select({ blockId });
    focus.focusWhenRendered(
      { blockId, on: "block" },
      { focusVisible: fromKeyboard }
    );
    announcements.blockMoved(blockId, "said.blockPasted");
    return true;
  };

  return {
    /**
     * Adds a Block, selects it, ready to type in if it has text, and says
     * where it went. By default it goes where `defaultBlockPosition` says.
     */
    addBlock: (
      blockType: BlockType,
      position?: { columnId: string; index: number },
      props?: Record<string, unknown>,
      labelOverride?: string
    ) => {
      const email = current();
      if (!email) {
        return;
      }
      const target = position ?? defaultBlockPosition(email);
      const result = apply(
        (target
          ? {
              blockType,
              ...target,
              ...(props === undefined ? {} : { props }),
              type: "insertBlock",
            }
          : {
              blockType,
              ...(props === undefined ? {} : { props }),
              rowIndex: email.rows.length,
              type: "insertBlockInNewRow",
            }) as Command
      );
      if (result?.ok) {
        selection.selectLanded(result.createdId);
        announceAdded(result.createdId, labelOverride);
      }
    },

    /**
     * New Blocks of one type where a drop landed, one after another, in one new
     * Row if it landed outside any Column. Returns their IDs.
     */
    addBlocksAt: (
      blockType: BlockType,
      count: number,
      position: DropPosition
    ) => {
      const blockIds: string[] = [];
      let at = position;
      while (blockIds.length < count) {
        const result = apply(dropCommand({ blockType }, at));
        const email = current();
        const landed =
          result?.ok &&
          result.createdId !== undefined &&
          email &&
          locate(email, result.createdId);
        if (!landed) {
          break;
        }
        blockIds.push(landed.block.id);
        at = { columnId: landed.columnId, index: landed.index + 1 };
      }
      return blockIds;
    },

    /**
     * After the selected Row, or the selected Column's or Block's Row, or else
     * at the end, and selects it.
     */
    addRow: (layout: RowLayout, fromKeyboard: boolean) => {
      const email = current();
      if (!email) {
        return;
      }
      const result = apply({
        index: newRowIndex(email),
        layout,
        type: "insertRow",
      });
      if (result?.ok && result.createdId !== undefined) {
        selection.selectRow(result.createdId, fromKeyboard);
      }
    },

    /**
     * A copy of a Saved Row, in one Command, where `addRow` adds one or at
     * `rowIndex`, as a drop gives it. It's selected, and its name and place
     * are said.
     */
    addSavedRow: (
      saved: OfferedSavedRow,
      fromKeyboard: boolean,
      rowIndex?: number
    ) => {
      const email = current();
      const result =
        email &&
        apply(copyRowCommand(saved.row, rowIndex ?? newRowIndex(email)));
      const added = result?.ok && current();
      const position =
        added && result.createdId !== undefined
          ? locateRow(added, result.createdId)
          : undefined;
      if (!(added && position)) {
        return;
      }
      selection.selectRow(position.row.id, fromKeyboard);
      announcements.say(
        text("said.savedRowAdded", {
          ...placeIn(position.rowIndex, added.rows.length),
          name: saved.name,
        })
      );
    },

    /** Puts the selected Block on the clipboard, and says where it is. */
    copyBlock: (data: DataTransfer) => {
      const where = writeBlock(data);
      if (where) {
        announcements.say(text("said.blockCopied", where));
      }
    },

    /** Puts a Row on the clipboard, and says where it is. */
    copyRow: (rowId: string, data: DataTransfer) => {
      const where = writeRow(rowId, data);
      if (where) {
        announcements.say(text("said.rowCopied", where));
      }
    },

    /** Copies the selected Block, then deletes it, as Delete Block does. */
    cutBlock: (data: DataTransfer, fromKeyboard = true) => {
      const where = writeBlock(data);
      if (where) {
        deleteBlock(fromKeyboard, text("said.blockCut", where));
      }
    },

    /** Copies a Row, then deletes it, as Delete Row does. */
    cutRow: (rowId: string, data: DataTransfer, fromKeyboard = true) => {
      const where = writeRow(rowId, data);
      if (where) {
        deleteRow(rowId, fromKeyboard, text("said.rowCut", where));
      }
    },

    deleteBlock,

    deleteRow,

    /**
     * What's dropped: a Block or Row moved, or a new one, which is selected.
     * A Saved Row is the editor's to give, as `addSavedRow` takes it.
     */
    drop: (
      source: Parameters<typeof dropCommand>[0],
      position: DropPosition
    ) => {
      const result = apply(dropCommand(source, position));
      if (!result?.ok) {
        return;
      }
      if ("rowId" in source) {
        announcements.rowMoved(source.rowId);
        return;
      }
      if ("rowLayout" in source) {
        if (result.createdId !== undefined) {
          selection.selectRow(result.createdId, false);
        }
        return;
      }
      if ("blockId" in source) {
        announcements.blockMoved(source.blockId);
      } else {
        announceAdded(result.createdId);
      }
      selection.selectLanded(
        "blockId" in source ? source.blockId : result.createdId
      );
    },

    /**
     * A copy of the selected Block right after it, which is selected. From the
     * keyboard, focus goes to the copy itself, ready for the next key, and
     * otherwise into its text, as for a new Block.
     */
    duplicateBlock: (fromKeyboard: boolean): boolean => {
      const email = current();
      const selected = email && selectedBlock(email);
      if (!selected) {
        return false;
      }
      const { block, columnId, index } = selected;
      const result = apply({
        blockType: block.type,
        columnId,
        index: index + 1,
        props: block.props,
        type: "insertBlock",
      } as Command);
      if (!result?.ok || result.createdId === undefined) {
        return false;
      }
      const blockId = result.createdId;
      if (fromKeyboard) {
        selection.select({ blockId });
        focus.focusWhenRendered({ blockId, on: "block" });
      } else {
        selection.selectLanded(blockId);
      }
      announcements.blockMoved(blockId, "said.blockDuplicated");
      return true;
    },

    /**
     * A copy of a Row, with its Blocks, right after it, which is selected.
     * Focus stays where it is, such as on the Selection bar's Duplicate, which
     * then acts on the copy.
     */
    duplicateRow: (rowId: string) => {
      const email = current();
      const position = email && locateRow(email, rowId);
      const result =
        position && apply(copyRowCommand(position.row, position.rowIndex + 1));
      if (result?.ok && result.createdId !== undefined) {
        selection.select({ rowId: result.createdId });
        focus.revealRow(result.createdId);
        announcements.rowMoved(result.createdId, "said.rowDuplicated");
      }
    },

    /**
     * After an undo or redo, says what it moved: one Block or Row, or nothing,
     * as a layout can move many at once. A Block or Row that moved stays in view.
     */
    historyStepped: (step: "redo" | "undo") => {
      const [operation] = lastMoves;
      if (operation === undefined || lastMoves.length > 1) {
        announcements.say("");
        return;
      }
      if ("rowId" in operation) {
        announcements.rowMoved(
          operation.rowId,
          step === "undo" ? "said.undoMovedRow" : "said.redoMovedRow"
        );
        if (operation.rowId === selection.rowId) {
          focus.revealRow(operation.rowId);
        }
        return;
      }
      const { blockId } = operation;
      announcements.blockMoved(
        blockId,
        step === "undo" ? "said.undoMovedBlock" : "said.redoMovedBlock"
      );
      if (blockId === selection.blockId) {
        focus.revealBlock(blockId);
      }
    },

    /** The selected Block, one step. */
    moveBlock: (direction: Direction) => {
      const email = current();
      const { blockId } = selection;
      if (!email || blockId === undefined) {
        return;
      }
      const command = moveCommand(
        email,
        blockId,
        direction,
        drawableEmail() ?? email
      );
      if (command && apply(command)?.ok) {
        announcements.blockMoved(blockId);
        focus.revealBlock(blockId);
      } else {
        announcements.say(text(BLOCK_CANT_MOVE[direction]));
      }
    },

    /**
     * One step, keeping the selection, and focus on the Row's tools if it was
     * there.
     */
    moveRow: (rowId: string, direction: "down" | "up") => {
      const email = current();
      if (!email) {
        return;
      }
      const command = moveRowCommand(email, rowId, direction);
      if (!command) {
        announcements.say(
          text(
            direction === "up" ? "said.rowCantMoveUp" : "said.rowCantMoveDown"
          )
        );
        return;
      }
      if (apply(command)?.ok) {
        announcements.rowMoved(rowId);
        focus.revealRow(rowId);
      }
    },

    /** Each change to the email, undo and redo too. */
    onOperations: (operations: Operation[]) => {
      lastMoves = operations.filter(
        (operation): operation is MoveOperation => operation.type === "move"
      );
    },

    /**
     * Adds what was pasted in one Command, and selects it with focus on it. A
     * Row goes after the selected Row, or the selected Block's Row, or else at
     * the end. Anything else goes after the selected Block, or else in a new
     * Row where a Row would go. Pasted in a Row's toolbar, `afterRow` is that
     * Row, which counts as selected.
     */
    paste: (
      pasted: Pasted,
      {
        afterRow,
        fromKeyboard = true,
        target,
      }: {
        afterRow?: string;
        fromKeyboard?: boolean;
        target?: PasteTarget;
      } = {}
    ): boolean => {
      const email = current();
      if (!email) {
        return false;
      }
      if (
        target === undefined &&
        afterRow === undefined &&
        selection.columnId !== undefined
      ) {
        return false;
      }
      if ("refused" in pasted) {
        const reason: PasteRefusal = `paste.${pasted.refused}`;
        announcements.say(text(reason));
        onPasteRefused?.(reason);
        return false;
      }
      const landing = pasteLanding(email, afterRow, target);
      if (!landing) {
        return false;
      }
      onPasteStart?.();
      return applyPastedContent(pasted, landing, fromKeyboard);
    },

    /** Focuses the selected Block's neighbour, if it has one that way. */
    selectNeighbour: (direction: Direction) => {
      const email = drawnEmail();
      const { blockId } = selection;
      const next =
        email &&
        blockId !== undefined &&
        neighbourBlockId(email, blockId, direction);
      if (next) {
        focus.focus({ blockId: next, on: "block" });
      }
    },

    /** The selected Block, and where it is. */
    selectedBlock,

    /** The selected Column, and where it is. */
    selectedColumn,

    /** The selected Row, and where it is. */
    selectedRow,
  };
};
