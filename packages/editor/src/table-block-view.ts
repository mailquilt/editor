import type { Block, Command, EmailStyle, TableCell } from "@mailquilt/core";
import {
  fontSizeField,
  MAX_TABLE_CELL_PADDING,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  TABLE_LOOK,
} from "@mailquilt/core/internal";
import type { BlockProps, SettingsField } from "@mailquilt/core/internal";
import { css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";

import { place } from "./editor-places.js";
import { renderSwitchInput, textFieldState } from "./field-controls.js";
import { ICONS } from "./icons.js";
import { fieldTags } from "./merge-tag-picker.js";
import type { PanelApi } from "./panel-api.js";
import type { SettingsSection } from "./settings-drafts.js";
import { draftKey, fieldId, fieldWords } from "./settings-drafts.js";
import { renderField } from "./settings-panel.js";
import { styleProperties } from "./style-properties.js";
import type { Text } from "./text.js";

/**
 * Direction A (Paper-Native Direct Grid) for the Table Block:
 * - Authentic email table on the paper canvas with inline cell editing.
 * - Whisper-quiet edge `+ Row` and `+` column pills when selected on desktop.
 * - Compact `⋯` row/column quick menu on the table + full Structure & Appearance
 *   controls in the Right Inspector (and Phone bottom sheet) for 100% keyboard
 *   and touch parity.
 */

export type TableBlock = Extract<Block, { type: "table" }>;

export interface ActiveTableCell {
  blockId: string;
  col: number;
  draft: string;
  row: number;
}

export interface TableControllerHost {
  apply: (command: Command) => { ok: boolean } | undefined;
  focusBlock: (blockId: string) => void;
  focusCell: (blockId: string, row: number, col: number) => void;
  focusMenu?: (blockId: string, which: "first" | "trigger") => void;
  requestUpdate: () => void;
  say: (words: string) => void;
  selectBlock: (blockId: string) => void;
  text: Text;
}

export const CELL_PADDING_TICKS = [6, 10, 14] as const;

/** Pure row/column mutation helpers so unit tests can verify every edge case. */
export const addTableRow = (
  rows: readonly (readonly TableCell[])[],
  afterRow?: number
): TableCell[][] | undefined => {
  if (rows.length >= MAX_TABLE_ROWS) {
    return undefined;
  }
  const colCount = rows[0]?.length ?? 1;
  const templateRow = rows.at(-1) ?? rows[0] ?? [];
  const newRow: TableCell[] = Array.from({ length: colCount }, (_, col) => {
    const align = templateRow[col]?.align;
    return align ? { align, text: "" } : { text: "" };
  });
  const insertAt =
    afterRow === undefined
      ? rows.length
      : Math.min(rows.length, Math.max(0, afterRow + 1));
  return [
    ...rows.slice(0, insertAt).map((r) => r.map((c) => ({ ...c }))),
    newRow,
    ...rows.slice(insertAt).map((r) => r.map((c) => ({ ...c }))),
  ];
};

export const removeTableRow = (
  rows: readonly (readonly TableCell[])[],
  rowIndex?: number
): TableCell[][] | undefined => {
  if (rows.length <= 1) {
    return undefined;
  }
  const target =
    rowIndex === undefined
      ? rows.length - 1
      : Math.min(rows.length - 1, Math.max(0, rowIndex));
  return rows
    .filter((_, index) => index !== target)
    .map((r) => r.map((c) => ({ ...c })));
};

export const addTableColumn = (
  rows: readonly (readonly TableCell[])[],
  afterCol?: number,
  columnHeading: (number: number) => string = (number) => `Column ${number}`
): TableCell[][] | undefined => {
  const colCount = rows[0]?.length ?? 0;
  if (colCount >= MAX_TABLE_COLUMNS) {
    return undefined;
  }
  const insertAt =
    afterCol === undefined
      ? colCount
      : Math.min(colCount, Math.max(0, afterCol + 1));
  return rows.map((row, rowIndex) => {
    const next = row.map((cell) => ({ ...cell }));
    next.splice(insertAt, 0, {
      text: rowIndex === 0 ? columnHeading(insertAt + 1) : "",
    });
    return next;
  });
};

export const removeTableColumn = (
  rows: readonly (readonly TableCell[])[],
  colIndex?: number
): TableCell[][] | undefined => {
  const colCount = rows[0]?.length ?? 0;
  if (colCount <= 1) {
    return undefined;
  }
  const target =
    colIndex === undefined
      ? colCount - 1
      : Math.min(colCount - 1, Math.max(0, colIndex));
  return rows.map((row) =>
    row.filter((_, index) => index !== target).map((cell) => ({ ...cell }))
  );
};

export const updateTableCellText = (
  rows: readonly (readonly TableCell[])[],
  rowIndex: number,
  colIndex: number,
  text: string
): TableCell[][] | undefined => {
  const existing = rows[rowIndex]?.[colIndex];
  if (!existing || existing.text === text) {
    return undefined;
  }
  return rows.map((row, r) =>
    row.map((cell, c) =>
      r === rowIndex && c === colIndex ? { ...cell, text } : { ...cell }
    )
  );
};

export const createTableController = ({
  apply,
  focusBlock,
  focusCell,
  focusMenu,
  requestUpdate,
  say,
  selectBlock,
  text,
}: TableControllerHost) => {
  let activeCell: ActiveTableCell | undefined;
  let menuOpenForBlock: string | undefined;
  const lastCellByBlock = new Map<string, { col: number; row: number }>();

  const targetCellOf = (
    block: TableBlock
  ): { col: number; hasVisited: boolean; row: number } => {
    const rowCount = Math.max(1, block.props.rows.length);
    const colCount = Math.max(1, block.props.rows[0]?.length ?? 1);
    if (activeCell?.blockId === block.id) {
      return {
        col: Math.min(colCount - 1, Math.max(0, activeCell.col)),
        hasVisited: true,
        row: Math.min(rowCount - 1, Math.max(0, activeCell.row)),
      };
    }
    const last = lastCellByBlock.get(block.id);
    if (last) {
      return {
        col: Math.min(colCount - 1, Math.max(0, last.col)),
        hasVisited: true,
        row: Math.min(rowCount - 1, Math.max(0, last.row)),
      };
    }
    return { col: colCount - 1, hasVisited: false, row: rowCount - 1 };
  };

  const commit = (block: TableBlock) => {
    if (!activeCell || activeCell.blockId !== block.id) {
      return;
    }
    const nextRows = updateTableCellText(
      block.props.rows,
      activeCell.row,
      activeCell.col,
      activeCell.draft
    );
    if (nextRows) {
      apply({
        blockId: block.id,
        props: { rows: nextRows },
        type: "updateBlockProps",
      });
    }
  };

  const openCell = (block: TableBlock, row: number, col: number) => {
    const cell = block.props.rows[row]?.[col];
    if (!cell) {
      return;
    }
    if (
      activeCell &&
      activeCell.blockId === block.id &&
      (activeCell.row !== row || activeCell.col !== col)
    ) {
      commit(block);
    }
    selectBlock(block.id);
    menuOpenForBlock = undefined;
    activeCell = { blockId: block.id, col, draft: cell.text, row };
    lastCellByBlock.set(block.id, { col, row });
    requestUpdate();
    focusCell(block.id, row, col);
  };

  const closeCell = (
    block: TableBlock | undefined,
    returnToBlock: boolean,
    expectedRow?: number,
    expectedCol?: number
  ) => {
    if (!activeCell) {
      return;
    }
    if (
      expectedRow !== undefined &&
      expectedCol !== undefined &&
      (activeCell.row !== expectedRow || activeCell.col !== expectedCol)
    ) {
      return;
    }
    const { blockId } = activeCell;
    if (block && block.id === blockId) {
      commit(block);
    }
    activeCell = undefined;
    requestUpdate();
    if (returnToBlock) {
      focusBlock(blockId);
    }
  };

  return {
    get activeCell() {
      return activeCell;
    },

    addColumn(block: TableBlock, afterCol?: number, fromKeyboard = false) {
      if (activeCell?.blockId === block.id) {
        commit(block);
      }
      const nextRows = addTableColumn(block.props.rows, afterCol, (number) =>
        text("table.columnHeading", { number })
      );
      if (!nextRows) {
        return;
      }
      if (
        apply({
          blockId: block.id,
          props: { rows: nextRows },
          type: "updateBlockProps",
        })?.ok
      ) {
        const wasMenuOpen = menuOpenForBlock === block.id;
        menuOpenForBlock = undefined;
        const count = nextRows[0]?.length ?? 1;
        say(
          count === 1
            ? text("table.columnAddedOne")
            : text("table.columnAdded", { count })
        );
        requestUpdate();
        if (fromKeyboard && wasMenuOpen) {
          focusMenu?.(block.id, "trigger");
        }
      }
    },

    addRow(block: TableBlock, afterRow?: number, fromKeyboard = false) {
      if (activeCell?.blockId === block.id) {
        commit(block);
      }
      const nextRows = addTableRow(block.props.rows, afterRow);
      if (!nextRows) {
        return;
      }
      if (
        apply({
          blockId: block.id,
          props: { rows: nextRows },
          type: "updateBlockProps",
        })?.ok
      ) {
        const wasMenuOpen = menuOpenForBlock === block.id;
        menuOpenForBlock = undefined;
        const count = nextRows.length;
        say(
          count === 1
            ? text("table.rowAddedOne")
            : text("table.rowAdded", { count })
        );
        requestUpdate();
        if (fromKeyboard && wasMenuOpen) {
          focusMenu?.(block.id, "trigger");
        }
      }
    },

    clear() {
      lastCellByBlock.clear();
      if (activeCell !== undefined || menuOpenForBlock !== undefined) {
        activeCell = undefined;
        menuOpenForBlock = undefined;
        requestUpdate();
      }
    },

    closeCell,

    closeMenu(returnFocus = false) {
      const target = menuOpenForBlock;
      if (target !== undefined) {
        menuOpenForBlock = undefined;
        requestUpdate();
        if (returnFocus) {
          focusMenu?.(target, "trigger");
        }
      }
    },

    commitCell(block: TableBlock) {
      commit(block);
    },

    isMenuOpen(blockId: string) {
      return menuOpenForBlock === blockId;
    },

    onCellInput(blockId: string, value: string) {
      if (activeCell && activeCell.blockId === blockId) {
        activeCell = { ...activeCell, draft: value };
      }
    },

    onCellKeydown(block: TableBlock, event: KeyboardEvent) {
      if (!activeCell || activeCell.blockId !== block.id) {
        return;
      }
      const { col, row } = activeCell;
      const rowCount = block.props.rows.length;
      const colCount = block.props.rows[0]?.length ?? 1;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeCell(block, true);
        return;
      }
      if (event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        commit(block);
        const flat = row * colCount + col + (event.shiftKey ? -1 : 1);
        if (flat >= 0 && flat < rowCount * colCount) {
          const nextRow = Math.floor(flat / colCount);
          const nextCol = flat % colCount;
          openCell(block, nextRow, nextCol);
        } else {
          activeCell = undefined;
          requestUpdate();
          focusBlock(block.id);
        }
        return;
      }
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        commit(block);
        if (row + 1 < rowCount) {
          openCell(block, row + 1, col);
        } else {
          activeCell = undefined;
          requestUpdate();
          focusBlock(block.id);
        }
      }
    },

    onSelectionChanged(selectedBlockId: string | undefined) {
      if (activeCell && activeCell.blockId !== selectedBlockId) {
        activeCell = undefined;
      }
      if (menuOpenForBlock && menuOpenForBlock !== selectedBlockId) {
        menuOpenForBlock = undefined;
      }
    },

    openCell,

    openLastOrFirstCell(block: TableBlock) {
      const rowCount = block.props.rows.length;
      const colCount = block.props.rows[0]?.length ?? 0;
      if (rowCount === 0 || colCount === 0) {
        return;
      }
      const last = lastCellByBlock.get(block.id);
      const row = last ? Math.min(rowCount - 1, Math.max(0, last.row)) : 0;
      const col = last ? Math.min(colCount - 1, Math.max(0, last.col)) : 0;
      openCell(block, row, col);
    },

    openMenu(blockId: string) {
      menuOpenForBlock = blockId;
      requestUpdate();
      focusMenu?.(blockId, "first");
    },

    removeColumn(block: TableBlock, colIndex?: number, fromKeyboard = false) {
      if (activeCell?.blockId === block.id) {
        commit(block);
      }
      const target = targetCellOf(block);
      const targetCol = colIndex ?? target.col;
      const nextRows = removeTableColumn(block.props.rows, targetCol);
      if (!nextRows) {
        return;
      }
      if (
        apply({
          blockId: block.id,
          props: { rows: nextRows },
          type: "updateBlockProps",
        })?.ok
      ) {
        const nextColCount = nextRows[0]?.length ?? 1;
        const prevLast = lastCellByBlock.get(block.id);
        if (prevLast) {
          lastCellByBlock.set(block.id, {
            col: Math.min(nextColCount - 1, prevLast.col),
            row: Math.min(nextRows.length - 1, prevLast.row),
          });
        }
        if (activeCell?.blockId === block.id) {
          activeCell = undefined;
        }
        const wasMenuOpen = menuOpenForBlock === block.id;
        menuOpenForBlock = undefined;
        say(
          nextColCount === 1
            ? text("table.columnRemovedAtOne", { column: targetCol + 1 })
            : text("table.columnRemovedAtMany", {
                column: targetCol + 1,
                count: nextColCount,
              })
        );
        requestUpdate();
        if (fromKeyboard && wasMenuOpen) {
          focusMenu?.(block.id, "trigger");
        }
      }
    },

    removeRow(block: TableBlock, rowIndex?: number, fromKeyboard = false) {
      if (activeCell?.blockId === block.id) {
        commit(block);
      }
      const target = targetCellOf(block);
      const targetRow = rowIndex ?? target.row;
      const nextRows = removeTableRow(block.props.rows, targetRow);
      if (!nextRows) {
        return;
      }
      if (
        apply({
          blockId: block.id,
          props: { rows: nextRows },
          type: "updateBlockProps",
        })?.ok
      ) {
        const nextRowCount = nextRows.length;
        const nextColCount = nextRows[0]?.length ?? 1;
        const prevLast = lastCellByBlock.get(block.id);
        if (prevLast) {
          lastCellByBlock.set(block.id, {
            col: Math.min(nextColCount - 1, prevLast.col),
            row: Math.min(nextRowCount - 1, prevLast.row),
          });
        }
        if (activeCell?.blockId === block.id) {
          activeCell = undefined;
        }
        const wasMenuOpen = menuOpenForBlock === block.id;
        menuOpenForBlock = undefined;
        say(
          nextRowCount === 1
            ? text("table.rowRemovedAtOne", { row: targetRow + 1 })
            : text("table.rowRemovedAtMany", {
                count: nextRowCount,
                row: targetRow + 1,
              })
        );
        requestUpdate();
        if (fromKeyboard && wasMenuOpen) {
          focusMenu?.(block.id, "trigger");
        }
      }
    },

    targetCellOf,

    toggleMenu(blockId: string) {
      const opening = menuOpenForBlock !== blockId;
      menuOpenForBlock = opening ? blockId : undefined;
      requestUpdate();
      if (opening) {
        focusMenu?.(blockId, "first");
      }
    },
  };
};

export type TableController = ReturnType<typeof createTableController>;

export const tableBlockStyles = css`
  .table-canvas-wrap {
    position: relative;
  }

  .table-scroll {
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }

  .mq-email-table {
    border-collapse: collapse;
    table-layout: auto;
    width: 100%;
  }

  .mq-email-table th,
  .mq-email-table td {
    cursor: text;
    min-width: 76px;
    overflow-wrap: break-word;
    position: relative;
    vertical-align: top;
    word-break: normal;
  }

  .mq-email-table [data-active-cell] {
    box-shadow: inset 0 0 0 2px var(--mq-color-accent);
  }

  .table-cell-input {
    background: transparent;
    border: 0;
    color: inherit;
    display: block;
    font: inherit;
    letter-spacing: inherit;
    line-height: inherit;
    margin: 0;
    min-width: 48px;
    outline: none;
    padding: 0;
    text-align: inherit;
    width: 100%;
  }

  .mq-email-table input.table-cell-input:focus-visible {
    box-shadow: none;
    outline: none;
  }

  /* Prevent iOS Safari zoom on inline table cell inputs below 640px. */
  .app[data-phone] .table-cell-input {
    font-size: 16px;
  }

  .table-cell-text {
    display: block;
    min-height: 1.2em;
    white-space: pre-wrap;
  }

  /* Whisper-quiet edge pills when selected on desktop. */
  .table-edge-row,
  .table-edge-col {
    align-items: center;
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border-strong);
    border-radius: var(--_mq-radius-pill);
    box-shadow: var(--mq-shadow-small);
    color: var(--mq-color-text-muted);
    cursor: pointer;
    display: inline-flex;
    font:
      500 var(--_mq-font-size-tag) / 1 var(--mq-font-family),
      sans-serif;
    gap: 3px;
    justify-content: center;
    position: absolute;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform var(--_mq-dur-press) var(--_mq-ease-out);
    z-index: var(--_mq-layer-block-tools);
  }

  .table-edge-row {
    height: 24px;
    inset-block-start: calc(100% + 4px);
    left: 50%;
    padding: 0 10px;
    transform: translateX(-50%);
  }

  .table-edge-col {
    height: 24px;
    inset-block-start: 50%;
    inset-inline-end: -12px;
    padding: 0;
    transform: translateY(-50%);
    width: 24px;
  }

  .table-edge-row:active:not([aria-disabled="true"]) {
    transform: translateX(-50%) scale(var(--_mq-press-scale));
  }

  .table-edge-col:active:not([aria-disabled="true"]) {
    transform: translateY(-50%) scale(var(--_mq-press-scale));
  }

  .table-edge-row .icon,
  .table-edge-col .icon {
    height: 12px;
    width: 12px;
  }

  @media (hover: hover) and (pointer: fine) {
    .table-edge-row:hover:not([aria-disabled="true"]),
    .table-edge-col:hover:not([aria-disabled="true"]) {
      background: var(--mq-color-surface-hover);
      border-color: var(--mq-color-accent);
      color: var(--mq-color-accent-strong);
    }
  }

  .table-menu-anchor {
    inset-block-start: 4px;
    inset-inline-end: 4px;
    position: absolute;
    z-index: var(--_mq-layer-block-tools);
  }

  .table-menu-trigger {
    background: var(--mq-color-surface);
    border: 1px solid var(--mq-color-border-strong);
    border-radius: var(--mq-radius-small);
    box-shadow: var(--mq-shadow-small);
    height: 24px;
    width: 24px;
  }

  .table-menu-popover {
    background: var(--_mq-surface-raised);
    border: 0;
    border-radius: var(--mq-radius);
    box-shadow: var(--_mq-float-shadow);
    display: flex;
    flex-direction: column;
    gap: 2px;
    inset-block-start: calc(100% + 4px);
    inset-inline-end: 0;
    min-width: 156px;
    padding: 4px;
    position: absolute;
    transform-origin: top var(--_mq-origin-end, right);
    transition:
      opacity var(--_mq-dur-pop) var(--_mq-ease-out),
      transform var(--_mq-dur-pop) var(--_mq-ease-out);
    z-index: var(--_mq-layer-popover);
  }

  @starting-style {
    .table-menu-popover {
      opacity: 0;
      transform: scale(var(--_mq-pop-scale));
    }
  }

  .table-menu-item {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: var(--mq-radius-small);
    color: var(--mq-color-text);
    cursor: pointer;
    display: flex;
    font:
      500 var(--mq-font-size-small) / 1.3 var(--mq-font-family),
      sans-serif;
    gap: 8px;
    min-height: 28px;
    padding: 4px 8px;
    text-align: start;
    transition: background-color 140ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .table-menu-item:hover:not([aria-disabled="true"]) {
      background: var(--mq-color-surface-hover);
    }

    .table-menu-item.danger:hover:not([aria-disabled="true"]) {
      color: var(--mq-color-danger);
    }
  }

  .table-menu-item[aria-disabled="true"] {
    color: var(--mq-color-text-muted);
    cursor: default;
    opacity: 0.5;
  }

  .table-menu-item .icon {
    height: 14px;
    width: 14px;
  }

  /* Inspector Structure & Appearance controls */
  .table-ins-actions {
    display: grid;
    gap: 6px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-block-start: 4px;
  }

  .table-ins-btn {
    align-items: center;
    display: inline-flex;
    font-size: var(--_mq-font-size-tag);
    gap: 4px;
    height: var(--_mq-ctrl-h-input);
    justify-content: center;
    padding: 0 6px;
    white-space: nowrap;
  }

  .app[data-phone] .table-ins-btn {
    font-size: var(--mq-font-size-small);
    min-height: 40px;
  }

  .table-ins-btn .icon {
    height: 13px;
    width: 13px;
  }

  .table-ins-btn.danger:not([aria-disabled="true"]) {
    color: var(--mq-color-danger);
  }

  .table-ins-btn[aria-disabled="true"] {
    cursor: default;
    opacity: 0.5;
  }

  .table-padding-row {
    align-items: center;
    display: grid;
    gap: 6px;
    grid-template-columns: 74px minmax(0, 1fr);
  }

  .app[data-phone] .table-padding-row {
    grid-template-columns: 88px minmax(0, 1fr);
  }

  .table-padding-row .ins-ticks,
  .app[data-phone] .table-padding-row .ins-ticks {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    height: var(--_mq-ctrl-h-input, 30px);
    width: 100%;
  }

  .table-padding-row .ins-tick {
    min-width: 0;
  }
`;

export interface TableDrawContext {
  block: TableBlock;
  controller: TableController | undefined;
  lang: string;
  phone: boolean;
  selected: boolean;
  style: EmailStyle;
  styles: Record<string, string>;
  text: Text;
}

const onTableMenuKeydown = (
  controller: TableController,
  event: KeyboardEvent
) => {
  const menu = event.currentTarget as HTMLElement;
  const items = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  if (items.length === 0) {
    return;
  }
  const currentIndex = items.indexOf(event.target as HTMLElement);
  switch (event.key) {
    case "Escape": {
      event.preventDefault();
      event.stopPropagation();
      controller.closeMenu(true);
      return;
    }
    case "ArrowDown": {
      event.preventDefault();
      event.stopPropagation();
      const next = items[(currentIndex + 1 + items.length) % items.length];
      next?.focus();
      return;
    }
    case "ArrowUp": {
      event.preventDefault();
      event.stopPropagation();
      const prev = items[(currentIndex - 1 + items.length) % items.length];
      prev?.focus();
      return;
    }
    case "Home": {
      event.preventDefault();
      event.stopPropagation();
      items[0]?.focus();
      return;
    }
    case "End": {
      event.preventDefault();
      event.stopPropagation();
      items.at(-1)?.focus();
      return;
    }
    case "Tab": {
      controller.closeMenu(false);
      break;
    }
    default: {
      break;
    }
  }
};

const renderTableMenuPopover = ({
  block,
  canAddCol,
  canAddRow,
  canRemoveCol,
  canRemoveRow,
  controller,
  text,
}: {
  block: TableBlock;
  canAddCol: boolean;
  canAddRow: boolean;
  canRemoveCol: boolean;
  canRemoveRow: boolean;
  controller: TableController;
  text: Text;
}) => {
  const target = controller.targetCellOf(block);
  const removeRowLabel = target.hasVisited
    ? text("table.removeRowAt", { row: target.row + 1 })
    : text("table.removeRow");
  const removeColLabel = target.hasVisited
    ? text("table.removeColumnAt", { column: target.col + 1 })
    : text("table.removeColumn");
  return html`
    <div
      aria-label=${text("table.cellActions")}
      class="table-menu-popover"
      data-testid="table-menu-popover"
      role="menu"
      @keydown=${(event: KeyboardEvent) =>
        onTableMenuKeydown(controller, event)}
    >
      <button
        aria-disabled=${canAddRow ? nothing : "true"}
        class="table-menu-item"
        data-tooltip=${
          canAddRow ? nothing : text("table.maxRows", { max: MAX_TABLE_ROWS })
        }
        role="menuitem"
        type="button"
        @click=${(event: MouseEvent) => {
          if (canAddRow) {
            controller.addRow(
              block,
              target.hasVisited ? target.row : undefined,
              event.detail === 0
            );
          }
        }}
      >
        ${ICONS.plus}<span>${text("table.addRow")}</span>
      </button>
      <button
        aria-disabled=${canAddCol ? nothing : "true"}
        class="table-menu-item"
        data-tooltip=${
          canAddCol
            ? nothing
            : text("table.maxColumns", { max: MAX_TABLE_COLUMNS })
        }
        role="menuitem"
        type="button"
        @click=${(event: MouseEvent) => {
          if (canAddCol) {
            controller.addColumn(
              block,
              target.hasVisited ? target.col : undefined,
              event.detail === 0
            );
          }
        }}
      >
        ${ICONS.plus}<span>${text("table.addColumn")}</span>
      </button>
      <button
        aria-disabled=${canRemoveRow ? nothing : "true"}
        class="table-menu-item danger"
        data-tooltip=${canRemoveRow ? nothing : text("table.minCell")}
        role="menuitem"
        type="button"
        @click=${(event: MouseEvent) => {
          if (canRemoveRow) {
            controller.removeRow(block, target.row, event.detail === 0);
          }
        }}
      >
        ${ICONS.minus}<span>${removeRowLabel}</span>
      </button>
      <button
        aria-disabled=${canRemoveCol ? nothing : "true"}
        class="table-menu-item danger"
        data-tooltip=${canRemoveCol ? nothing : text("table.minCell")}
        role="menuitem"
        type="button"
        @click=${(event: MouseEvent) => {
          if (canRemoveCol) {
            controller.removeColumn(block, target.col, event.detail === 0);
          }
        }}
      >
        ${ICONS.minus}<span>${removeColLabel}</span>
      </button>
    </div>
  `;
};

const renderTableEdgeTools = ({
  block,
  canAddCol,
  canAddRow,
  canRemoveCol,
  canRemoveRow,
  controller,
  menuOpen,
  text,
}: {
  block: TableBlock;
  canAddCol: boolean;
  canAddRow: boolean;
  canRemoveCol: boolean;
  canRemoveRow: boolean;
  controller: TableController;
  menuOpen: boolean;
  text: Text;
}) => html`
  ${
    canAddRow
      ? html`<button
          aria-label=${text("table.addRow")}
          class="ui table-edge-row"
          data-action="table-add-row"
          data-place=${place("controls")}
          data-testid="table-add-row-pill"
          type="button"
          @click=${(event: MouseEvent) => {
            event.stopPropagation();
            controller.addRow(block);
          }}
        >
          ${text("table.addRowShort")}
        </button>`
      : nothing
  }
  ${
    canAddCol
      ? html`<button
          aria-label=${text("table.addColumn")}
          class="ui table-edge-col"
          data-action="table-add-col"
          data-place=${place("controls")}
          data-testid="table-add-col-pill"
          data-tooltip=${text("table.addColumn")}
          type="button"
          @click=${(event: MouseEvent) => {
            event.stopPropagation();
            controller.addColumn(block);
          }}
        >
          ${ICONS.plus}
        </button>`
      : nothing
  }
  <div
    class="ui table-menu-anchor"
    data-place=${place("controls")}
    @click=${(event: MouseEvent) => event.stopPropagation()}
  >
    <button
      aria-expanded=${menuOpen ? "true" : "false"}
      aria-haspopup="menu"
      aria-label=${text("table.cellActions")}
      class="icon-button table-menu-trigger"
      data-action="table-menu"
      data-testid="table-menu-trigger"
      data-tooltip=${text("table.cellActions")}
      type="button"
      @click=${() => controller.toggleMenu(block.id)}
      @keydown=${(event: KeyboardEvent) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          event.stopPropagation();
          controller.openMenu(block.id);
        } else if (event.key === "Escape" && menuOpen) {
          event.preventDefault();
          event.stopPropagation();
          controller.closeMenu(true);
        }
      }}
    >
      ${ICONS.more}
    </button>
    ${
      menuOpen
        ? renderTableMenuPopover({
            block,
            canAddCol,
            canAddRow,
            canRemoveCol,
            canRemoveRow,
            controller,
            text,
          })
        : nothing
    }
  </div>
`;

interface TableCellRenderHelpers {
  active: ActiveTableCell | undefined;
  baseCell: Record<string, string | undefined>;
  onCellClick: (event: MouseEvent, rIdx: number, cIdx: number) => void;
  renderCellContent: (
    cell: TableCell,
    rowIndex: number,
    colIndex: number
  ) => unknown;
}

const renderTableHead = (
  headRows: readonly (readonly TableCell[])[],
  headerBackgroundColor: string,
  headerTextColor: string,
  { active, baseCell, onCellClick, renderCellContent }: TableCellRenderHelpers
) =>
  headRows.length > 0
    ? html`
        <thead>
          ${headRows.map(
            (row, rIdx) => html`
              <tr>
                ${row.map(
                  (cell, cIdx) => html`
                    <th
                      ?data-active-cell=${active?.row === rIdx && active?.col === cIdx}
                      data-cell=${`${rIdx}-${cIdx}`}
                      scope="col"
                      style=${styleProperties({
                        ...baseCell,
                        "background-color": headerBackgroundColor,
                        color: headerTextColor,
                        "font-weight": "700",
                        "text-align": cell.align ?? "left",
                      })}
                      @click=${(event: MouseEvent) =>
                        onCellClick(event, rIdx, cIdx)}
                    >
                      ${renderCellContent(cell, rIdx, cIdx)}
                    </th>
                  `
                )}
              </tr>
            `
          )}
        </thead>
      `
    : nothing;

const renderTableBody = (
  bodyRows: readonly (readonly TableCell[])[],
  bodyOffset: number,
  striped: boolean,
  textColor: string | undefined,
  { active, baseCell, onCellClick, renderCellContent }: TableCellRenderHelpers
) =>
  bodyRows.length > 0
    ? html`
        <tbody>
          ${bodyRows.map((row, localIdx) => {
            const rIdx = localIdx + bodyOffset;
            const stripeBg =
              striped && localIdx % 2 === 1
                ? { "background-color": TABLE_LOOK.stripeBackgroundColor }
                : {};
            return html`
              <tr>
                ${row.map(
                  (cell, cIdx) => html`
                    <td
                      ?data-active-cell=${active?.row === rIdx && active?.col === cIdx}
                      data-cell=${`${rIdx}-${cIdx}`}
                      style=${styleProperties({
                        ...baseCell,
                        ...stripeBg,
                        color: textColor,
                        "text-align": cell.align ?? "left",
                      })}
                      @click=${(event: MouseEvent) =>
                        onCellClick(event, rIdx, cIdx)}
                    >
                      ${renderCellContent(cell, rIdx, cIdx)}
                    </td>
                  `
                )}
              </tr>
            `;
          })}
        </tbody>
      `
    : nothing;

const renderTableCellContent = (
  block: TableBlock,
  cell: TableCell,
  rowIndex: number,
  colIndex: number,
  active: ActiveTableCell | undefined,
  controller: TableController | undefined,
  text: Text
) => {
  const isActive =
    active !== undefined && active.row === rowIndex && active.col === colIndex;
  if (isActive && controller) {
    return html`<input
      aria-label=${text("table.cellLabel", {
        column: colIndex + 1,
        row: rowIndex + 1,
      })}
      class="table-cell-input"
      data-block-id=${block.id}
      data-cell-col=${colIndex}
      data-cell-row=${rowIndex}
      data-place=${place("tableCell")}
      data-testid="table-cell-input"
      type="text"
      .value=${live(active.draft)}
      @blur=${() => controller.closeCell(block, false, rowIndex, colIndex)}
      @click=${(event: MouseEvent) => event.stopPropagation()}
      @input=${(event: InputEvent) =>
        controller.onCellInput(
          block.id,
          (event.currentTarget as HTMLInputElement).value
        )}
      @keydown=${(event: KeyboardEvent) =>
        controller.onCellKeydown(block, event)}
    />`;
  }
  return html`<span class="table-cell-text">${cell.text}</span>`;
};

const resolveTableVisualProps = (
  props: BlockProps["table"],
  style: EmailStyle
) => ({
  borderColor: props.borderColor ?? TABLE_LOOK.borderColor,
  cellPadding: props.cellPadding ?? TABLE_LOOK.cellPadding,
  headerBackgroundColor:
    props.headerBackgroundColor ?? TABLE_LOOK.headerBackgroundColor,
  headerRow: props.headerRow ?? TABLE_LOOK.headerRow,
  headerTextColor:
    props.headerTextColor ?? style.textColor ?? TABLE_LOOK.headerTextColor,
  rows: props.rows,
  striped: props.striped ?? TABLE_LOOK.striped,
});

export const renderTableCanvas = ({
  block,
  controller,
  lang,
  phone,
  selected,
  style,
  styles,
  text,
}: TableDrawContext) => {
  const {
    borderColor,
    cellPadding,
    headerBackgroundColor,
    headerRow,
    headerTextColor,
    rows,
    striped,
  } = resolveTableVisualProps(block.props, style);

  const active =
    controller?.activeCell?.blockId === block.id
      ? controller.activeCell
      : undefined;
  const rowCount = rows.length;
  const colCount = rows[0]?.length ?? 0;
  const menuOpen = selected && Boolean(controller?.isMenuOpen(block.id));

  const baseCell = {
    border: `1px solid ${borderColor}`,
    "font-size": styles["font-size"],
    "line-height": styles["line-height"],
    padding: `${cellPadding}px`,
  };

  const renderCellContent = (
    cell: TableCell,
    rowIndex: number,
    colIndex: number
  ) =>
    renderTableCellContent(
      block,
      cell,
      rowIndex,
      colIndex,
      active,
      controller,
      text
    );

  const onCellClick = (event: MouseEvent, rIdx: number, cIdx: number) => {
    if (!controller) {
      return;
    }
    event.stopPropagation();
    controller.openCell(block, rIdx, cIdx);
  };

  const headRows = headerRow ? rows.slice(0, 1) : [];
  const bodyRows = headerRow ? rows.slice(1) : rows;
  const bodyOffset = headerRow ? 1 : 0;
  const helpers: TableCellRenderHelpers = {
    active,
    baseCell,
    onCellClick,
    renderCellContent,
  };

  return html`
    <div class="padded-block table-canvas-wrap" data-testid="table-block">
      <div class="table-scroll thin-scrollbar" lang=${lang}>
        <table class="mq-email-table" role="table">
          ${renderTableHead(
            headRows,
            headerBackgroundColor,
            headerTextColor,
            helpers
          )}
          ${renderTableBody(
            bodyRows,
            bodyOffset,
            striped,
            styles.color,
            helpers
          )}
        </table>
      </div>
      ${
        selected && controller && !phone
          ? renderTableEdgeTools({
              block,
              canAddCol: colCount < MAX_TABLE_COLUMNS,
              canAddRow: rowCount < MAX_TABLE_ROWS,
              canRemoveCol: colCount > 1,
              canRemoveRow: rowCount > 1,
              controller,
              menuOpen,
              text,
            })
          : nothing
      }
    </div>
  `;
};

const TABLE_HEADER_ROW_FIELD: SettingsField = {
  default: TABLE_LOOK.headerRow,
  invalidMessageId: "invalid.toggle",
  key: "headerRow",
  labelId: "table.headerRow",
  type: "toggle",
};

const TABLE_STRIPED_FIELD: SettingsField = {
  default: TABLE_LOOK.striped,
  invalidMessageId: "invalid.toggle",
  key: "striped",
  labelId: "table.striped",
  type: "toggle",
};

const TABLE_CELL_PADDING_FIELD: Extract<SettingsField, { type: "number" }> = {
  default: TABLE_LOOK.cellPadding,
  invalidMessageId: "invalid.pixelsBetween",
  key: "cellPadding",
  labelId: "table.cellPadding",
  max: MAX_TABLE_CELL_PADDING,
  min: 0,
  type: "number",
  unit: "px",
};

const tableAppearanceFields = (style: EmailStyle): readonly SettingsField[] => [
  {
    default: TABLE_LOOK.headerBackgroundColor,
    invalidMessageId: "invalid.color",
    key: "headerBackgroundColor",
    labelId: "table.headerFill",
    type: "color",
  },
  {
    default: style.textColor ?? TABLE_LOOK.headerTextColor,
    invalidMessageId: "invalid.color",
    key: "headerTextColor",
    labelId: "table.headerText",
    type: "color",
  },
  {
    default: style.textColor ?? TABLE_LOOK.color,
    invalidMessageId: "invalid.color",
    key: "color",
    labelId: "field.textColor",
    type: "color",
  },
  {
    default: TABLE_LOOK.borderColor,
    invalidMessageId: "invalid.color",
    key: "borderColor",
    labelId: "table.borders",
    type: "color",
  },
];

const renderTableStructureActions = (
  block: TableBlock,
  table: TableController,
  text: Text
) => {
  const rowCount = block.props.rows.length;
  const colCount = block.props.rows[0]?.length ?? 1;
  const canAddRow = rowCount < MAX_TABLE_ROWS;
  const canAddCol = colCount < MAX_TABLE_COLUMNS;
  const canRemoveRow = rowCount > 1;
  const canRemoveCol = colCount > 1;
  const target = table.targetCellOf(block);
  const removeRowLabel = target.hasVisited
    ? text("table.removeRowAt", { row: target.row + 1 })
    : text("table.removeRow");
  const removeColLabel = target.hasVisited
    ? text("table.removeColumnAt", { column: target.col + 1 })
    : text("table.removeColumn");
  const minTip = text("table.minCell");
  const maxRowsTip = text("table.maxRows", { max: MAX_TABLE_ROWS });
  const maxColsTip = text("table.maxColumns", { max: MAX_TABLE_COLUMNS });
  return html`<div
    aria-label=${text("table.cellActions")}
    class="table-ins-actions"
    role="group"
  >
    <button
      aria-disabled=${canAddRow ? nothing : "true"}
      class="text-button table-ins-btn"
      data-action="table-ins-add-row"
      data-tooltip=${canAddRow ? nothing : maxRowsTip}
      type="button"
      @click=${() => {
        if (canAddRow) {
          table.addRow(block, target.hasVisited ? target.row : undefined);
        }
      }}
    >
      ${ICONS.plus}<span>${text("table.addRow")}</span>
    </button>
    <button
      aria-disabled=${canAddCol ? nothing : "true"}
      class="text-button table-ins-btn"
      data-action="table-ins-add-col"
      data-tooltip=${canAddCol ? nothing : maxColsTip}
      type="button"
      @click=${() => {
        if (canAddCol) {
          table.addColumn(block, target.hasVisited ? target.col : undefined);
        }
      }}
    >
      ${ICONS.plus}<span>${text("table.addColumn")}</span>
    </button>
    <button
      aria-disabled=${canRemoveRow ? nothing : "true"}
      class="text-button table-ins-btn danger"
      data-action="table-ins-remove-row"
      data-tooltip=${canRemoveRow ? nothing : minTip}
      type="button"
      @click=${() => {
        if (canRemoveRow) {
          table.removeRow(block, target.row);
        }
      }}
    >
      ${ICONS.minus}<span>${removeRowLabel}</span>
    </button>
    <button
      aria-disabled=${canRemoveCol ? nothing : "true"}
      class="text-button table-ins-btn danger"
      data-action="table-ins-remove-col"
      data-tooltip=${canRemoveCol ? nothing : minTip}
      type="button"
      @click=${() => {
        if (canRemoveCol) {
          table.removeColumn(block, target.col);
        }
      }}
    >
      ${ICONS.minus}<span>${removeColLabel}</span>
    </button>
  </div>`;
};

/** Renders Table Block Structure & Appearance sections in the Right Inspector. */
export const renderTableInspector = (
  block: TableBlock,
  section: SettingsSection,
  api: PanelApi
) => {
  const { drafts, table, text } = api;
  const props = block.props as BlockProps["table"];
  const style = api.email.settings.style ?? {};
  const colorFields = tableAppearanceFields(style);
  const sizeField = fontSizeField(style.textFontSize ?? TABLE_LOOK.fontSize);

  const paddingId = fieldId(section, TABLE_CELL_PADDING_FIELD);
  const paddingState = textFieldState(
    section,
    TABLE_CELL_PADDING_FIELD,
    drafts,
    fieldTags(api),
    text,
    { id: paddingId }
  );
  const currentPadding = Number(
    paddingState.draft?.text ?? props.cellPadding ?? TABLE_LOOK.cellPadding
  );

  const headerChecked = props.headerRow ?? TABLE_LOOK.headerRow;
  const stripedChecked = props.striped ?? TABLE_LOOK.striped;

  return html`
    <div
      class="settings"
      data-place=${place("settings")}
      data-testid="table-inspector"
    >
      <div class="section">
        <fieldset>
          <legend>${text("table.structure")}</legend>
          <div class="field inline">
            <label for=${fieldId(section, TABLE_HEADER_ROW_FIELD)}
              >${text("table.headerRow")}</label
            >
            ${renderSwitchInput({
              checked: headerChecked,
              draft: false,
              draftKeyValue: draftKey(section, TABLE_HEADER_ROW_FIELD),
              draftPlace: "settingsDraft",
              field: TABLE_HEADER_ROW_FIELD,
              id: fieldId(section, TABLE_HEADER_ROW_FIELD),
              onCommit: (checked) =>
                drafts.onCommit(section, TABLE_HEADER_ROW_FIELD, {
                  badInput: false,
                  text: String(checked),
                }),
              refused: false,
            })}
          </div>
          <div class="field inline">
            <label for=${fieldId(section, TABLE_STRIPED_FIELD)}
              >${text("table.striped")}</label
            >
            ${renderSwitchInput({
              checked: stripedChecked,
              draft: false,
              draftKeyValue: draftKey(section, TABLE_STRIPED_FIELD),
              draftPlace: "settingsDraft",
              field: TABLE_STRIPED_FIELD,
              id: fieldId(section, TABLE_STRIPED_FIELD),
              onCommit: (checked) =>
                drafts.onCommit(section, TABLE_STRIPED_FIELD, {
                  badInput: false,
                  text: String(checked),
                }),
              refused: false,
            })}
          </div>
          ${table ? renderTableStructureActions(block, table, text) : nothing}
        </fieldset>
      </div>
    </div>

    <div class="settings" data-place=${place("settings")}>
      <div class="section">
        <fieldset>
          <legend>${text("table.appearance")}</legend>
          ${colorFields.map((field) =>
            renderField(
              section,
              field,
              drafts,
              fieldTags(api),
              text,
              api.colorPicker
            )
          )}
          <div class="field">
            <label for=${paddingId}>${text("table.cellPadding")}</label>
            <div class="table-padding-row">
              <div class="unit-field">
                <input
                  aria-invalid=${paddingState.refused ? "true" : "false"}
                  aria-label=${text("settings.numberLabel", {
                    label: text("table.cellPadding"),
                    unit: text("unit.px"),
                  })}
                  data-draft-key=${paddingState.key}
                  data-place=${paddingState.draft ? place("settingsDraft") : nothing}
                  id=${paddingId}
                  max=${MAX_TABLE_CELL_PADDING}
                  min="0"
                  step="1"
                  type="number"
                  .value=${live(paddingState.draft?.text ?? paddingState.text)}
                  @change=${paddingState.onCommit}
                  @input=${paddingState.onInput}
                />
                <span aria-hidden="true" class="unit">${text("unit.px")}</span>
              </div>
              <div
                class="ins-ticks"
                role="group"
                aria-label=${text("table.cellPadding")}
              >
                ${CELL_PADDING_TICKS.map(
                  (tick) => html`
                    <button
                      aria-pressed=${currentPadding === tick ? "true" : "false"}
                      class="ins-tick"
                      data-action=${`table-pad-${tick}`}
                      type="button"
                      @click=${() =>
                        drafts.onCommit(section, TABLE_CELL_PADDING_FIELD, {
                          badInput: false,
                          text: String(tick),
                        })}
                    >
                      ${tick}
                    </button>
                  `
                )}
              </div>
            </div>
            ${
              paddingState.refused
                ? html`<p class="error" role="alert">
                    ${fieldWords(
                      TABLE_CELL_PADDING_FIELD.invalidMessageId,
                      text,
                      {
                        max: TABLE_CELL_PADDING_FIELD.max,
                        min: TABLE_CELL_PADDING_FIELD.min,
                      }
                    )}
                  </p>`
                : nothing
            }
          </div>
          ${renderField(section, sizeField, drafts, fieldTags(api), text, api.colorPicker)}
        </fieldset>
      </div>
    </div>
  `;
};
