import type {
  BlocksDocument,
  BlockType,
  Command,
  RowLayout,
} from "@mailquilt/core";
import { findBlockPosition } from "@mailquilt/core/internal";

import type { OfferedSavedRow } from "./saved-rows.js";

/**
 * Where Blocks and Rows are in an email, how the editor says it in words, and
 * the Commands that move them from one position to another.
 */

/** A way to go in the email, as the arrow keys go. */
export type Direction = "down" | "left" | "right" | "up";

/** Every Block in the email, in reading order. */
export const blocksIn = (email: BlocksDocument) =>
  email.rows.flatMap((row) => row.columns.flatMap(({ blocks }) => blocks));

/** A Block, and its Column and Row with their indexes. */
export const locate = (email: BlocksDocument, blockId: string) => {
  const position = findBlockPosition(email, blockId);
  const row = position && email.rows[position.rowIndex];
  if (!(position && row)) {
    return;
  }
  const columnIndex = row.columns.findIndex(
    ({ id }) => id === position.columnId
  );
  const column = row.columns[columnIndex];
  return column && { ...position, column, columnIndex, row };
};

export type BlockPosition = NonNullable<ReturnType<typeof locate>>;

/** A Row, and its index. */
export const locateRow = (email: BlocksDocument, rowId: string) => {
  const rowIndex = email.rows.findIndex(({ id }) => id === rowId);
  const row = email.rows[rowIndex];
  return row && { row, rowIndex };
};

export type RowPosition = NonNullable<ReturnType<typeof locateRow>>;

/** A Column, and its Row with their indexes. */
export const locateColumn = (email: BlocksDocument, columnId: string) => {
  for (const [rowIndex, row] of email.rows.entries()) {
    const columnIndex = row.columns.findIndex(({ id }) => id === columnId);
    const column = row.columns[columnIndex];
    if (column) {
      return { column, columnIndex, row, rowIndex };
    }
  }
};

export type ColumnPosition = NonNullable<ReturnType<typeof locateColumn>>;

/**
 * The Row of what's selected: the selected Row, or the selected Column's or
 * Block's Row, checked in that order against `email`.
 */
export const selectedRowPosition = (
  email: BlocksDocument,
  {
    blockId,
    columnId,
    rowId,
  }: {
    blockId?: string | undefined;
    columnId?: string | undefined;
    rowId?: string | undefined;
  }
): RowPosition | undefined => {
  if (rowId !== undefined) {
    const found = locateRow(email, rowId);
    if (found) {
      return found;
    }
  }
  if (columnId !== undefined) {
    const found = locateColumn(email, columnId);
    if (found) {
      return { row: found.row, rowIndex: found.rowIndex };
    }
  }
  if (blockId !== undefined) {
    const found = locate(email, blockId);
    if (found) {
      return { row: found.row, rowIndex: found.rowIndex };
    }
  }
};

/**
 * What a drag brings: a Block or Row on the canvas, or a new Block or Row from
 * the Add panel, an empty one or a Saved Row.
 */
export type DragSource =
  | { blockId: string }
  | { blockType: BlockType; props?: Record<string, unknown> }
  | { rowId: string }
  | { rowLayout: RowLayout }
  | { savedRow: OfferedSavedRow };

/** Where a drop lands: in a Column, or in a new Row of its own. */
export type DropPosition =
  | { columnId: string; index: number }
  | { rowIndex: number };

/** A Column's place, as its texts' `{row}` and `{column}` count from 1. */
export const columnPlace = (rowIndex: number, columnIndex: number) => ({
  column: columnIndex + 1,
  row: rowIndex + 1,
});

/** A place in a list, as its texts' `{position} of {count}` count from 1. */
export const placeIn = (index: number, count: number) => ({
  count,
  position: index + 1,
});

/**
 * Where a Block is, as the `{row}`, `{column}`, `{position}` and `{count}` of
 * the texts that say so.
 */
export const blockPlace = (email: BlocksDocument, blockId: string) => {
  const position = locate(email, blockId);
  return (
    position && {
      ...columnPlace(position.rowIndex, position.columnIndex),
      ...placeIn(position.index, position.column.blocks.length),
    }
  );
};

/**
 * The Block that arrow keys select next. Up and down follow reading order, which
 * reaches every Block. Left and right go to the nearest Column with Blocks in it,
 * as close as it has to the same position.
 */
export const neighbourBlockId = (
  email: BlocksDocument,
  blockId: string,
  direction: Direction
) => {
  if (direction === "up" || direction === "down") {
    const ids = blocksIn(email).map(({ id }) => id);
    const index = ids.indexOf(blockId);
    return index === -1
      ? undefined
      : ids[index + (direction === "down" ? 1 : -1)];
  }
  const position = locate(email, blockId);
  if (!position) {
    return;
  }
  const { columnIndex, row } = position;
  const columns =
    direction === "right"
      ? row.columns.slice(columnIndex + 1)
      : row.columns.slice(0, columnIndex).toReversed();
  const blocks = columns.find((column) => column.blocks.length > 0)?.blocks;
  return blocks?.[Math.min(position.index, blocks.length - 1)]?.id;
};

const moveSideways = (
  blockId: string,
  position: NonNullable<ReturnType<typeof locate>>,
  visiblePosition: NonNullable<ReturnType<typeof locate>>,
  direction: "left" | "right"
): Command | undefined => {
  const step = direction === "right" ? 1 : -1;
  const target = position.row.columns[position.columnIndex + step];
  if (!target) {
    return;
  }
  const aligned =
    visiblePosition.row.columns[position.columnIndex + step]?.blocks[
      visiblePosition.index
    ];
  const alignedIndex = aligned
    ? target.blocks.findIndex(({ id }) => id === aligned.id)
    : -1;
  return {
    blockId,
    columnId: target.id,
    index: alignedIndex === -1 ? target.blocks.length : alignedIndex,
    type: "moveBlock",
  };
};

const moveVertically = (
  email: BlocksDocument,
  visible: BlocksDocument,
  blockId: string,
  position: NonNullable<ReturnType<typeof locate>>,
  visiblePosition: NonNullable<ReturnType<typeof locate>>,
  direction: "down" | "up"
): Command | undefined => {
  const down = direction === "down";
  const step = down ? 1 : -1;
  const nextVisible =
    visiblePosition.column.blocks[visiblePosition.index + step];
  if (nextVisible) {
    const nextIndex = position.column.blocks.findIndex(
      ({ id }) => id === nextVisible.id
    );
    if (nextIndex !== -1) {
      return {
        blockId,
        columnId: position.column.id,
        index: nextIndex,
        type: "moveBlock",
      };
    }
  }
  const nextVisibleRow = visible.rows[visiblePosition.rowIndex + step];
  if (nextVisibleRow) {
    const nextRow = locateRow(email, nextVisibleRow.id)?.row;
    const target =
      nextRow?.columns[
        Math.min(position.columnIndex, nextRow.columns.length - 1)
      ];
    return (
      target && {
        blockId,
        columnId: target.id,
        index: down ? 0 : target.blocks.length,
        type: "moveBlock",
      }
    );
  }
  if (
    position.row.columns.length === 1 &&
    visiblePosition.column.blocks.length === 1
  ) {
    return;
  }
  return {
    blockId,
    rowIndex: down ? position.rowIndex + 1 : position.rowIndex,
    type: "moveBlockToNewRow",
  };
};

/**
 * The Command that moves a Block one step in what the Canvas draws (`visible`,
 * or else all of `email`), or nothing if it can't go further. Up and down
 * leave a Column's end for the next visible Row beyond, then a Row of its own
 * past the top or bottom of what's shown. Stops if the Block is already alone
 * in its visible 1-Column Row, as every press would add an empty Row.
 */
export const moveCommand = (
  email: BlocksDocument,
  blockId: string,
  direction: Direction,
  visible = email
): Command | undefined => {
  const position = locate(email, blockId);
  const visiblePosition = locate(visible, blockId);
  if (!(position && visiblePosition)) {
    return;
  }
  if (direction === "left" || direction === "right") {
    return moveSideways(blockId, position, visiblePosition, direction);
  }
  return moveVertically(
    email,
    visible,
    blockId,
    position,
    visiblePosition,
    direction
  );
};

/** The Command that moves a Row one step, or nothing at either end. */
export const moveRowCommand = (
  email: BlocksDocument,
  rowId: string,
  direction: "down" | "up"
): Command | undefined => {
  const position = locateRow(email, rowId);
  const to = position && position.rowIndex + (direction === "up" ? -1 : 1);
  return to === undefined || to < 0 || to >= email.rows.length
    ? undefined
    : { index: to, rowId, type: "moveRow" };
};

/** A Row, new or on the canvas, which only ever lands between Rows. */
export const isRowSource = (
  source: DragSource
): source is
  | { rowId: string }
  | { rowLayout: RowLayout }
  | { savedRow: OfferedSavedRow } =>
  "rowLayout" in source || "rowId" in source || "savedRow" in source;

/**
 * The Command for a drop, which adds a Row if it landed outside any. A Saved
 * Row's is `copyRowCommand`'s, as its Row is the editor's.
 */
export const dropCommand = (
  source: Exclude<DragSource, { savedRow: OfferedSavedRow }>,
  position: DropPosition
): Command => {
  if (isRowSource(source)) {
    // A Row only lands between Rows, as dragging finds no Column for one.
    const { rowIndex: index } = position as { rowIndex: number };
    return "rowId" in source
      ? { index, rowId: source.rowId, type: "moveRow" }
      : { index, layout: source.rowLayout, type: "insertRow" };
  }
  if ("blockId" in source) {
    return "columnId" in position
      ? { ...source, ...position, type: "moveBlock" }
      : { ...source, ...position, type: "moveBlockToNewRow" };
  }
  return (
    "columnId" in position
      ? { ...source, ...position, type: "insertBlock" }
      : { ...source, ...position, type: "insertBlockInNewRow" }
  ) as Command;
};
