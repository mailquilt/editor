import * as v from "valibot";

import { blockChanges, blockDefinitions, validateProps } from "./blocks.js";
import { columnPropsSchema } from "./column-settings.js";
import { commandSchema } from "./command-schema.js";
import type { ParsedCommand } from "./command-schema.js";
import { BUILTIN_CUSTOM_BLOCKS } from "./countdown-block.js";
import { resolveCustomBlockMap } from "./custom-blocks.js";
import type { CustomBlockDefinition } from "./custom-blocks.js";
import { createId } from "./document.js";
import type { Block, BlocksDocument, Column, Row } from "./document.js";
import {
  cloneRowColumnsWithFreshIds,
  CONTENT_PROP_KEYS,
  effectiveLock,
} from "./dynamic.js";
import {
  emailSettingsSchema,
  emailStyleSchema,
  newLanguageSettingsSchema,
  withUsedFonts,
} from "./email-settings.js";
import { isSameDocument } from "./is-same-document.js";
import {
  findBlock,
  findBlockPosition,
  findColumn,
  findRow,
  findRowByColumn,
  findRowIndex,
  noSuchItem,
} from "./operations.js";
import type { Operation, SetPropsOperation } from "./operations.js";
import { LAYOUT_WIDTHS, rowLayoutOf } from "./row-layouts.js";
import type { RowLayout } from "./row-layouts.js";
import { rowPropsSchema } from "./row-settings.js";
import { overlayBlockTranslationProps } from "./translations.js";
import type { TranslationVariant } from "./translations.js";
import { describeIssues, parseProps } from "./validation.js";

/** Why a Command was refused, for a host to tell one refusal from another. */
export type RefusalCode =
  /** It isn't a Command, or one of its fields isn't what that Command takes. */
  | "invalidCommand"
  /** The changed props or settings aren't ones that can be saved. */
  | "invalidProps"
  /** The Row or Block is locked against this kind of edit. */
  | "locked"
  | "noSuchBlock"
  | "noSuchColumn"
  | "noSuchRow"
  | "unknownBlockType"
  /** An index past the end of the Column or the email. */
  | "indexPastEnd"
  /** The email is already as the Command asks. */
  | "unchanged";

/** What an accepted Command does to the document. */
type CommandPlan =
  | { ok: true; operations: Operation[]; createdId?: string }
  | { ok: false; code: RefusalCode; reason: string };

const refused = (code: RefusalCode, reason: string) => ({
  code,
  ok: false as const,
  reason,
});

const noSuch = (kind: "Block" | "Column" | "Row", id: string) =>
  refused(`noSuch${kind}`, noSuchItem(kind, id));

/**
 * Merges top-level `changes` onto `current`, mapping `null` to `undefined` so
 * strict schemas still refuse unknown keys set to `null` while optional keys
 * clear to `undefined`.
 */
const mergeChanges = (
  current: object | undefined,
  changes: Record<string, unknown>
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries({ ...current, ...changes }).map(([key, value]) => [
      key,
      value === null ? undefined : value,
    ])
  );

/** Drops keys set to `undefined` after validation, so cleared fields aren't stored. */
const stripUndefined = <Props extends object>(props: Props): Props =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined)
  ) as Props;

/**
 * Plans what `changes` makes of `current`. Only the top-level keys merge, so a
 * nested value is replaced whole. A null removes a property, so that a Command
 * stays plain JSON, and the schema decides whether that property can go.
 */
const planProps = <Props extends object>(
  current: Props,
  changes: Record<string, unknown>,
  validate: (
    props: Record<string, unknown>
  ) => { ok: true; props: Props } | { ok: false; reason: string },
  toOperation: (props: Props, previousProps: Props) => SetPropsOperation
): CommandPlan => {
  const validated = validate(mergeChanges(current, changes));
  if (!validated.ok) {
    return refused("invalidProps", validated.reason);
  }
  const next = stripUndefined(validated.props);
  if (isSameDocument(next, current)) {
    return refused("unchanged", "Nothing would change");
  }
  return {
    ok: true,
    operations: [toOperation(structuredClone(next), structuredClone(current))],
  };
};

type CustomBlockMap = ReadonlyMap<string, CustomBlockDefinition>;

const validateCustomData = (
  props: Record<string, unknown>,
  owner: string,
  customBlocks: CustomBlockMap
):
  | { ok: true; props: Record<string, unknown> }
  | { ok: false; reason: string } => {
  const { customType } = props;
  if (typeof customType !== "string") {
    return { ok: true, props };
  }
  const definition = customBlocks.get(customType);
  if (!definition?.validate) {
    return { ok: true, props };
  }
  const data = (props.data ?? {}) as Record<string, unknown>;
  const checked = definition.validate(data);
  if (!checked.ok) {
    return {
      ok: false,
      reason: `Invalid props for ${owner}: ${checked.reason}`,
    };
  }
  return {
    ok: true,
    props: { ...props, data: checked.value },
  };
};

const checkBlockPropLocks = (
  document: BlocksDocument,
  blockId: string,
  props: Record<string, unknown>,
  bypassLocks: boolean
): CommandPlan | undefined => {
  if (bypassLocks) {
    return undefined;
  }
  const position = findBlockPosition(document, blockId);
  if (!position) {
    return undefined;
  }
  const row = document.rows[position.rowIndex];
  const lock = effectiveLock(row?.props.lock, position.block.props.lock);
  if (!lock.content && !lock.design) {
    return undefined;
  }
  if (Object.hasOwn(props, "lock") && props.lock !== undefined) {
    return refused(
      "locked",
      `Block "${blockId}" is locked against lock changes (pass { bypassLocks: true } to override)`
    );
  }
  const keys = Object.keys(props);
  const touchesContent = keys.some((key) => CONTENT_PROP_KEYS.has(key));
  const touchesDesign = keys.some((key) => !CONTENT_PROP_KEYS.has(key));
  if (lock.content && touchesContent) {
    return refused(
      "locked",
      `Block "${blockId}" is locked against content edits (pass { bypassLocks: true } to override)`
    );
  }
  if (lock.design && touchesDesign) {
    return refused(
      "locked",
      `Block "${blockId}" is locked against design edits (pass { bypassLocks: true } to override)`
    );
  }
  return undefined;
};

const checkRowDesignLock = (
  row: Row | undefined,
  bypassLocks: boolean,
  action: string
): CommandPlan | undefined => {
  if (bypassLocks || !row) {
    return undefined;
  }
  const lock = effectiveLock(row.props.lock);
  if (lock.design || lock.content) {
    return refused(
      "locked",
      `Row "${row.id}" is locked against ${action} (pass { bypassLocks: true } to override)`
    );
  }
  return undefined;
};

const checkRowChildBlockLocks = (
  row: Row | undefined,
  bypassLocks: boolean,
  action: string,
  columns: readonly Column[] | undefined = row?.columns
): CommandPlan | undefined => {
  if (bypassLocks || !row || !columns) {
    return undefined;
  }
  for (const column of columns) {
    for (const block of column.blocks) {
      const lock = effectiveLock(row.props.lock, block.props.lock);
      if (lock.design || lock.content) {
        return refused(
          "locked",
          `Row "${row.id}" contains locked Block "${block.id}" and cannot undergo ${action} (pass { bypassLocks: true } to override)`
        );
      }
    }
  }
  return undefined;
};

const planUpdateBlockProps = (
  document: BlocksDocument,
  blockId: string,
  props: Record<string, unknown>,
  customBlocks: CustomBlockMap,
  bypassLocks = false
): CommandPlan => {
  const block = findBlock(document, blockId);
  if (!block) {
    return noSuch("Block", blockId);
  }
  const lockRefusal = checkBlockPropLocks(
    document,
    blockId,
    props,
    bypassLocks
  );
  if (lockRefusal) {
    return lockRefusal;
  }
  return planProps(
    block.props,
    blockChanges(block, props),
    (merged) => {
      const parsed = validateProps(block, merged);
      if (!parsed.ok || block.type !== "custom") {
        return parsed;
      }
      const checked = validateCustomData(
        parsed.props as Record<string, unknown>,
        `Block "${blockId}"`,
        customBlocks
      );
      return checked.ok
        ? { ok: true as const, props: checked.props as Block["props"] }
        : checked;
    },
    (next, previousProps) => ({
      blockId,
      previousProps,
      props: next,
      type: "setProps",
    })
  );
};

const planUpdateRowProps = (
  document: BlocksDocument,
  rowId: string,
  props: Record<string, unknown>,
  bypassLocks = false
): CommandPlan => {
  const row = findRow(document, rowId);
  if (!row) {
    return noSuch("Row", rowId);
  }
  const lockRefusal = checkRowDesignLock(
    row,
    bypassLocks,
    "row property edits"
  );
  if (lockRefusal) {
    return lockRefusal;
  }
  return planProps(
    row.props,
    props,
    (merged) => parseProps(rowPropsSchema, merged, `Row "${rowId}"`),
    (next, previousProps) => ({
      previousProps,
      props: next,
      rowId,
      type: "setProps",
    })
  );
};

const planUpdateColumnProps = (
  document: BlocksDocument,
  columnId: string,
  props: Record<string, unknown>,
  bypassLocks = false
): CommandPlan => {
  const column = findColumn(document, columnId);
  if (!column) {
    return noSuch("Column", columnId);
  }
  const parentRow = findRowByColumn(document, columnId);
  const lockRefusal = checkRowDesignLock(
    parentRow,
    bypassLocks,
    "column property edits"
  );
  if (lockRefusal) {
    return lockRefusal;
  }
  return planProps(
    column.props,
    props,
    (merged) => parseProps(columnPropsSchema, merged, `Column "${columnId}"`),
    (next, previousProps) => ({
      columnId,
      previousProps,
      props: next,
      type: "setProps",
    })
  );
};

const planUpdateEmailSettings = (
  document: BlocksDocument,
  settings: Record<string, unknown>
): CommandPlan =>
  planProps(
    document.settings,
    settings,
    (merged) => {
      const parsed = parseProps(
        // A saved language sent back unchanged keeps its pass.
        "language" in settings &&
          settings.language !== document.settings.language
          ? newLanguageSettingsSchema
          : emailSettingsSchema,
        merged,
        "the email's settings"
      );
      // Settings sent back unchanged are refused as unchanged, even with a font
      // nothing names, which only a change drops.
      return parsed.ok && !isSameDocument(parsed.props, document.settings)
        ? { ...parsed, props: withUsedFonts(parsed.props) }
        : parsed;
    },
    (next, previousProps) => ({
      emailSettings: true,
      previousProps,
      props: next,
      type: "setProps",
    })
  );

/**
 * Merges `style` into the Email style as `planProps` merges props, and leaves
 * no Email style once every field is cleared, so the email is as it was before
 * it had one.
 */
const planUpdateEmailStyle = (
  document: BlocksDocument,
  style: Record<string, unknown>
): CommandPlan => {
  const merged = mergeChanges(document.settings.style, style);
  const cleaned = stripUndefined(merged);
  if (
    Object.entries(merged).some(
      ([key, value]) =>
        value === undefined && !Object.hasOwn(emailStyleSchema.entries, key)
    )
  ) {
    return planUpdateEmailSettings(document, { style: merged });
  }
  return planUpdateEmailSettings(document, {
    style: Object.keys(cleaned).length > 0 ? cleaned : null,
  });
};

/**
 * A new Block of a type, with a new ID, and `props` or else the type's
 * defaults. Not a copy of either, as inserting the Block copies it. `owner`
 * names it in a refusal, as it has no ID yet that a host would know.
 */
const newBlock = (
  blockType: string,
  props: Record<string, unknown> | undefined,
  owner: string,
  customBlocks: CustomBlockMap
) => {
  const definition = blockDefinitions.get(blockType);
  if (!definition) {
    const valid = [...blockDefinitions.keys()].join(", ");
    return refused(
      "unknownBlockType",
      `Unknown Block type "${blockType}". Valid Block types: ${valid}`
    );
  }
  let inputProps = props;
  if (blockType === "custom" && inputProps !== undefined) {
    const { customType } = inputProps;
    if (
      typeof customType === "string" &&
      inputProps.data === undefined &&
      customBlocks.has(customType)
    ) {
      const customDef = customBlocks.get(customType);
      if (customDef) {
        inputProps = {
          ...inputProps,
          data: structuredClone(customDef.defaults),
        };
      }
    }
  }
  const validated =
    inputProps === undefined
      ? { ok: true as const, props: structuredClone(definition.defaults) }
      : parseProps(definition.schema, inputProps, owner);
  if (!validated.ok) {
    return refused("invalidProps", validated.reason);
  }
  let finalProps = validated.props;
  if (blockType === "custom") {
    const checked = validateCustomData(
      validated.props as Record<string, unknown>,
      owner,
      customBlocks
    );
    if (!checked.ok) {
      return refused("invalidProps", checked.reason);
    }
    finalProps = checked.props;
  }
  // The cast is safe, as the definition was found by this type.
  const block = {
    id: createId(),
    props: structuredClone(finalProps),
    type: blockType,
  };
  return { block: block as Block, ok: true as const };
};

const planInsertBlock = (
  document: BlocksDocument,
  block: Block,
  columnId: string,
  index: number,
  bypassLocks = false
): CommandPlan => {
  const column = findColumn(document, columnId);
  if (!column) {
    return noSuch("Column", columnId);
  }
  const lockRefusal = checkRowDesignLock(
    findRowByColumn(document, columnId),
    bypassLocks,
    "inserting Blocks"
  );
  if (lockRefusal) {
    return lockRefusal;
  }
  if (index > column.blocks.length) {
    return refused(
      "indexPastEnd",
      `Index ${index} is past the end of Column "${columnId}", which has ${column.blocks.length} Blocks`
    );
  }
  return {
    createdId: block.id,
    ok: true,
    operations: [{ at: { columnId, index }, block, type: "insert" }],
  };
};

const planRemoveBlock = (
  document: BlocksDocument,
  blockId: string,
  bypassLocks = false
): CommandPlan => {
  const position = findBlockPosition(document, blockId);
  if (!position) {
    return noSuch("Block", blockId);
  }
  const row = document.rows[position.rowIndex];
  const lock = effectiveLock(row?.props.lock, position.block.props.lock);
  if (!bypassLocks && (lock.design || lock.content)) {
    return refused("locked", `Block "${blockId}" is locked against removal`);
  }
  const { block, columnId, index } = position;
  return {
    ok: true,
    operations: [{ at: { columnId, index }, block, type: "remove" }],
  };
};

const planMoveBlock = (
  document: BlocksDocument,
  blockId: string,
  columnId: string,
  index: number,
  bypassLocks = false
): CommandPlan => {
  const position = findBlockPosition(document, blockId);
  if (!position) {
    return noSuch("Block", blockId);
  }
  const column = findColumn(document, columnId);
  if (!column) {
    return noSuch("Column", columnId);
  }
  const sourceRow = document.rows[position.rowIndex];
  const lock = effectiveLock(sourceRow?.props.lock, position.block.props.lock);
  if (!bypassLocks && (lock.design || lock.content)) {
    return refused("locked", `Block "${blockId}" is locked against moving`);
  }
  const targetRowRefusal = checkRowDesignLock(
    findRowByColumn(document, columnId),
    bypassLocks,
    "moving Blocks into it"
  );
  if (targetRowRefusal) {
    return targetRowRefusal;
  }
  const from = { columnId: position.columnId, index: position.index };
  const sameColumn = from.columnId === columnId;
  const length = column.blocks.length - (sameColumn ? 1 : 0);
  if (index > length) {
    return refused(
      "indexPastEnd",
      `Index ${index} is past the end of Column "${columnId}", which would have ${length} other Blocks`
    );
  }
  if (sameColumn && from.index === index) {
    return refused(
      "unchanged",
      `Block "${blockId}" is already at index ${index}`
    );
  }
  return {
    ok: true,
    operations: [{ blockId, from, to: { columnId, index }, type: "move" }],
  };
};

const newColumn = (width: number): Column => ({
  blocks: [],
  id: createId(),
  props: {},
  width,
});

const newRow = (columns: Column[]): Row => ({
  columns,
  id: createId(),
  props: {},
});

/**
 * A new Row with a layout's Columns, each holding the Blocks `columns` gives
 * it, and `props` or else none. Every ID in it is new.
 */
const planNewRow = (
  layout: RowLayout,
  props: Record<string, unknown> | undefined,
  columns: Extract<ParsedCommand, { type: "insertRow" }>["columns"],
  customBlocks: CustomBlockMap
) => {
  const widths = LAYOUT_WIDTHS[layout];
  if (columns !== undefined && columns.length !== widths.length) {
    return refused(
      "invalidCommand",
      `Invalid Command: the layout "${layout}" has ${widths.length} Columns, not ${columns.length}`
    );
  }
  const validated =
    props === undefined
      ? { ok: true as const, props: {} }
      : parseProps(rowPropsSchema, props, "the new Row");
  if (!validated.ok) {
    return refused("invalidProps", validated.reason);
  }
  const row: Row = { ...newRow([]), props: validated.props };
  for (const [columnIndex, width] of widths.entries()) {
    const column = newColumn(width);
    const given = columns?.[columnIndex];
    if (given?.props !== undefined) {
      const checked = parseProps(
        columnPropsSchema,
        given.props,
        `Column ${columnIndex + 1} in the new Row`
      );
      if (!checked.ok) {
        return refused("invalidProps", checked.reason);
      }
      column.props = checked.props;
    }
    for (const [index, block] of (given?.blocks ?? []).entries()) {
      const made = newBlock(
        block.type,
        block.props,
        `Block ${index + 1} of Column ${columnIndex + 1} in the new Row`,
        customBlocks
      );
      if (!made.ok) {
        return made;
      }
      column.blocks.push(made.block);
    }
    row.columns.push(column);
  }
  return { ok: true as const, row };
};

const planInsertRow = (
  document: BlocksDocument,
  row: Row,
  index: number
): CommandPlan =>
  index > document.rows.length
    ? refused(
        "indexPastEnd",
        `Index ${index} is past the end of the email, which has ${document.rows.length} Rows`
      )
    : {
        createdId: row.id,
        ok: true,
        operations: [{ at: { index }, row, type: "insert" }],
      };

/**
 * Plans a new single-Column Row and what `planBlock` puts in its Column, as one
 * step, so a refused Block leaves no empty Row behind.
 */
const planInNewRow = (
  document: BlocksDocument,
  rowIndex: number,
  planBlock: (withRow: BlocksDocument, columnId: string) => CommandPlan
): CommandPlan => {
  const column = newColumn(100);
  const row = newRow([column]);
  const rowPlan = planInsertRow(document, row, rowIndex);
  if (!rowPlan.ok) {
    return rowPlan;
  }
  // Not a copy, as planning only reads the email.
  const withRow = {
    ...document,
    rows: document.rows.toSpliced(rowIndex, 0, row),
  };
  const blockPlan = planBlock(withRow, column.id);
  return blockPlan.ok
    ? {
        ...blockPlan,
        operations: [...rowPlan.operations, ...blockPlan.operations],
      }
    : blockPlan;
};

/**
 * A Block alone in a one-Column Row already has a Row of its own, so a new Row
 * right before or after that one would only leave it empty.
 */
const planMoveBlockToNewRow = (
  document: BlocksDocument,
  blockId: string,
  rowIndex: number,
  bypassLocks = false
): CommandPlan => {
  const from = findBlockPosition(document, blockId);
  // Before the new Row's place, so a missing Block is named as that.
  if (!from) {
    return noSuch("Block", blockId);
  }
  const row = document.rows[from.rowIndex];
  const lock = effectiveLock(row?.props.lock, from.block.props.lock);
  if (!bypassLocks && (lock.design || lock.content)) {
    return refused("locked", `Block "${blockId}" is locked against moving`);
  }
  if (
    row?.columns.length === 1 &&
    row.columns[0]?.blocks.length === 1 &&
    (rowIndex === from.rowIndex || rowIndex === from.rowIndex + 1)
  ) {
    return refused(
      "unchanged",
      `Block "${blockId}" is already alone in its Row`
    );
  }
  return planInNewRow(document, rowIndex, (withRow, columnId) =>
    planMoveBlock(withRow, blockId, columnId, 0, bypassLocks)
  );
};

const planRemoveRow = (
  document: BlocksDocument,
  rowId: string,
  bypassLocks = false
): CommandPlan => {
  const index = findRowIndex(document, rowId);
  const row = document.rows[index];
  if (!row) {
    return noSuch("Row", rowId);
  }
  const lockRefusal =
    checkRowDesignLock(row, bypassLocks, "removal") ??
    checkRowChildBlockLocks(row, bypassLocks, "removal");
  if (lockRefusal) {
    return lockRefusal;
  }
  return { ok: true, operations: [{ at: { index }, row, type: "remove" }] };
};

const planMoveRow = (
  document: BlocksDocument,
  rowId: string,
  index: number,
  bypassLocks = false
): CommandPlan => {
  const from = findRowIndex(document, rowId);
  if (from === -1) {
    return noSuch("Row", rowId);
  }
  const lockRefusal = checkRowDesignLock(
    document.rows[from],
    bypassLocks,
    "moving"
  );
  if (lockRefusal) {
    return lockRefusal;
  }
  const length = document.rows.length - 1;
  if (index > length) {
    return refused(
      "indexPastEnd",
      `Index ${index} is past the end of the email, which would have ${length} other Rows`
    );
  }
  if (from === index) {
    return refused("unchanged", `Row "${rowId}" is already at index ${index}`);
  }
  return {
    ok: true,
    operations: [{ from: { index: from }, rowId, to: { index }, type: "move" }],
  };
};

/**
 * Empties each removed Column into the last one that stays, so no content is
 * lost. Undo runs these in reverse, so each Block returns to where it was.
 */
const planSetRowLayout = (
  document: BlocksDocument,
  layout: RowLayout,
  rowId: string,
  bypassLocks = false
): CommandPlan => {
  const row = findRow(document, rowId);
  if (!row) {
    return noSuch("Row", rowId);
  }
  const lockRefusal = checkRowDesignLock(row, bypassLocks, "layout changes");
  if (lockRefusal) {
    return lockRefusal;
  }
  if (rowLayoutOf(row) === layout) {
    return refused(
      "unchanged",
      `Row "${rowId}" already has the layout "${layout}"`
    );
  }

  const widths = LAYOUT_WIDTHS[layout];
  const childLockRefusal = checkRowChildBlockLocks(
    row,
    bypassLocks,
    "layout changes",
    row.columns.slice(widths.length)
  );
  if (childLockRefusal) {
    return childLockRefusal;
  }
  const operations: Operation[] = [];
  const kept = row.columns.slice(0, widths.length);
  const lastKept = kept.at(-1) as Column;
  let nextIndex = lastKept.blocks.length;

  for (const column of row.columns.slice(widths.length)) {
    for (const block of column.blocks) {
      operations.push({
        blockId: block.id,
        from: { columnId: column.id, index: 0 },
        to: { columnId: lastKept.id, index: nextIndex },
        type: "move",
      });
      nextIndex += 1;
    }
    operations.push({
      at: { index: widths.length, rowId },
      column: { ...column, blocks: [] },
      type: "remove",
    });
  }

  for (const [index, width] of widths.entries()) {
    const column = kept[index];
    if (!column) {
      operations.push({
        at: { index, rowId },
        column: newColumn(width),
        type: "insert",
      });
    } else if (column.width !== width) {
      operations.push({
        columnId: column.id,
        previousWidth: column.width,
        type: "setColumnWidth",
        width,
      });
    }
  }

  return { ok: true, operations };
};

const planDetachSyncedRow = (
  document: BlocksDocument,
  rowId: string,
  bypassLocks = false
): CommandPlan => {
  const row = findRow(document, rowId);
  if (!row) {
    return noSuch("Row", rowId);
  }
  const lockRefusal = checkRowDesignLock(row, bypassLocks, "detaching");
  if (lockRefusal) {
    return lockRefusal;
  }
  if (
    row.props.syncedRowId === undefined &&
    row.props.syncedRowName === undefined
  ) {
    return refused("unchanged", `Row "${rowId}" is not synced`);
  }
  return planUpdateRowProps(
    document,
    rowId,
    { syncedRowId: null, syncedRowName: null },
    bypassLocks
  );
};

const planSyncRowFromInstance = (
  document: BlocksDocument,
  rowId: string,
  bypassLocks = false
): CommandPlan => {
  const sourceRow = findRow(document, rowId);
  if (!sourceRow) {
    return noSuch("Row", rowId);
  }
  const { syncedRowId } = sourceRow.props;
  if (!syncedRowId) {
    return refused("unchanged", `Row "${rowId}" is not a synced Row`);
  }
  const operations: Operation[] = [];
  for (const [index, targetRow] of document.rows.entries()) {
    if (
      targetRow.id === sourceRow.id ||
      targetRow.props.syncedRowId !== syncedRowId
    ) {
      continue;
    }
    const lockRefusal =
      checkRowDesignLock(targetRow, bypassLocks, "synced row updates") ??
      checkRowChildBlockLocks(targetRow, bypassLocks, "synced row updates");
    if (lockRefusal) {
      return lockRefusal;
    }
    const replacement: Row = {
      columns: cloneRowColumnsWithFreshIds(sourceRow),
      id: targetRow.id,
      props: structuredClone(sourceRow.props),
    };
    operations.push(
      { at: { index }, row: structuredClone(targetRow), type: "remove" },
      { at: { index }, row: replacement, type: "insert" }
    );
  }
  if (operations.length === 0) {
    return refused(
      "unchanged",
      `No other Rows share syncedRowId "${syncedRowId}"`
    );
  }
  return { ok: true, operations };
};

const checkTranslationBlockLock = (
  document: BlocksDocument,
  blockId: string,
  bypassLocks: boolean
): CommandPlan | undefined => {
  if (bypassLocks) {
    return undefined;
  }
  const position = findBlockPosition(document, blockId);
  if (!position) {
    return undefined;
  }
  const row = document.rows[position.rowIndex];
  const lock = effectiveLock(row?.props.lock, position.block.props.lock);
  if (lock.content) {
    return refused(
      "locked",
      `Block "${blockId}" is locked against content edits (pass { bypassLocks: true } to override)`
    );
  }
  return undefined;
};

const planSetTranslation = (
  document: BlocksDocument,
  locale: string,
  variant: TranslationVariant,
  bypassLocks = false
): CommandPlan => {
  const prevVariant =
    document.translations && Object.hasOwn(document.translations, locale)
      ? document.translations[locale]
      : undefined;
  const prevBlocks = prevVariant?.blocks ?? {};
  const nextBlocks = variant.blocks ?? {};

  // Check content locks on every added, modified, or removed block override.
  for (const blockId of new Set([
    ...Object.keys(prevBlocks),
    ...Object.keys(nextBlocks),
  ])) {
    const prevOverride = Object.hasOwn(prevBlocks, blockId)
      ? prevBlocks[blockId]
      : undefined;
    const nextOverride = Object.hasOwn(nextBlocks, blockId)
      ? nextBlocks[blockId]
      : undefined;
    if (!isSameDocument(prevOverride, nextOverride)) {
      const lockRefusal = checkTranslationBlockLock(
        document,
        blockId,
        bypassLocks
      );
      if (lockRefusal) {
        return lockRefusal;
      }
    }
  }

  // Validate each added or modified block override against its target Block's schema
  // (leaving untouched legacy/stale overrides alone so unrelated edits aren't blocked).
  for (const [blockId, override] of Object.entries(nextBlocks)) {
    const prevOverride = Object.hasOwn(prevBlocks, blockId)
      ? prevBlocks[blockId]
      : undefined;
    if (isSameDocument(prevOverride, override)) {
      continue;
    }
    const block = findBlock(document, blockId);
    if (!block) {
      continue;
    }
    const candidateProps = overlayBlockTranslationProps(block, override);
    const checked = validateProps(block, candidateProps);
    if (!checked.ok) {
      return refused("invalidProps", checked.reason);
    }
  }

  const previousTranslations = document.translations
    ? structuredClone(document.translations)
    : undefined;
  const nextTranslations: Record<string, TranslationVariant> = {
    ...previousTranslations,
    [locale]: structuredClone(variant),
  };
  if (isSameDocument(nextTranslations, previousTranslations)) {
    return refused("unchanged", `Translation "${locale}" is unchanged`);
  }
  return {
    ok: true,
    operations: [
      {
        previousTranslations,
        translations: nextTranslations,
        type: "setTranslations",
      },
    ],
  };
};

const planRemoveTranslation = (
  document: BlocksDocument,
  locale: string,
  bypassLocks = false
): CommandPlan => {
  if (!document.translations || !Object.hasOwn(document.translations, locale)) {
    return refused("unchanged", `No translation for locale "${locale}"`);
  }
  const existingBlocks = document.translations[locale]?.blocks ?? {};
  for (const [blockId, override] of Object.entries(existingBlocks)) {
    if (Object.keys(override).length === 0) {
      continue;
    }
    const lockRefusal = checkTranslationBlockLock(
      document,
      blockId,
      bypassLocks
    );
    if (lockRefusal) {
      return lockRefusal;
    }
  }
  const previousTranslations = structuredClone(document.translations);
  const { [locale]: _removed, ...rest } = previousTranslations;
  const nextTranslations = Object.keys(rest).length > 0 ? rest : undefined;
  return {
    ok: true,
    operations: [
      {
        previousTranslations,
        translations: nextTranslations,
        type: "setTranslations",
      },
    ],
  };
};

const planGovernanceOrLayoutCommand = (
  document: BlocksDocument,
  output: ParsedCommand,
  customBlockMap: CustomBlockMap,
  bypassLocks: boolean
): CommandPlan => {
  switch (output.type) {
    case "insertRow": {
      const made = planNewRow(
        output.layout,
        output.props,
        output.columns,
        customBlockMap
      );
      return made.ok ? planInsertRow(document, made.row, output.index) : made;
    }
    case "removeRow": {
      return planRemoveRow(document, output.rowId, bypassLocks);
    }
    case "moveRow": {
      return planMoveRow(document, output.rowId, output.index, bypassLocks);
    }
    case "setRowLayout": {
      return planSetRowLayout(
        document,
        output.layout,
        output.rowId,
        bypassLocks
      );
    }
    case "detachSyncedRow": {
      return planDetachSyncedRow(document, output.rowId, bypassLocks);
    }
    case "syncRowFromInstance": {
      return planSyncRowFromInstance(document, output.rowId, bypassLocks);
    }
    case "setTranslation": {
      return planSetTranslation(
        document,
        output.locale,
        output.variant,
        bypassLocks
      );
    }
    case "removeTranslation": {
      return planRemoveTranslation(document, output.locale, bypassLocks);
    }
    default: {
      throw new Error("Unknown Command");
    }
  }
};

/** Checks a Command against `document` and works out its Operations. */
export const planCommand = (
  document: BlocksDocument,
  command: unknown,
  customBlocks?: readonly CustomBlockDefinition[],
  options: { bypassLocks?: boolean | undefined } = {}
): CommandPlan => {
  const bypassLocks = options.bypassLocks ?? false;
  const customBlockMap = resolveCustomBlockMap(
    customBlocks,
    BUILTIN_CUSTOM_BLOCKS
  );
  const parsed = v.safeParse(commandSchema, command);
  if (!parsed.success) {
    return refused(
      "invalidCommand",
      `Invalid Command: ${describeIssues(parsed.issues)}`
    );
  }
  const { output } = parsed;
  switch (output.type) {
    case "updateBlockProps": {
      return planUpdateBlockProps(
        document,
        output.blockId,
        output.props,
        customBlockMap,
        bypassLocks
      );
    }
    case "updateRowProps": {
      return planUpdateRowProps(
        document,
        output.rowId,
        output.props,
        bypassLocks
      );
    }
    case "updateColumnProps": {
      return planUpdateColumnProps(
        document,
        output.columnId,
        output.props,
        bypassLocks
      );
    }
    case "updateEmailSettings": {
      return planUpdateEmailSettings(document, output.settings);
    }
    case "updateEmailStyle": {
      return planUpdateEmailStyle(document, output.style);
    }
    case "insertBlock": {
      const made = newBlock(
        output.blockType,
        output.props,
        "the new Block",
        customBlockMap
      );
      return made.ok
        ? planInsertBlock(
            document,
            made.block,
            output.columnId,
            output.index,
            bypassLocks
          )
        : made;
    }
    case "removeBlock": {
      return planRemoveBlock(document, output.blockId, bypassLocks);
    }
    case "moveBlock": {
      return planMoveBlock(
        document,
        output.blockId,
        output.columnId,
        output.index,
        bypassLocks
      );
    }
    case "moveBlockToNewRow": {
      return planMoveBlockToNewRow(
        document,
        output.blockId,
        output.rowIndex,
        bypassLocks
      );
    }
    case "insertBlockInNewRow": {
      // Before the new Row's place, as moveBlockToNewRow checks its Block.
      const made = newBlock(
        output.blockType,
        output.props,
        "the new Block",
        customBlockMap
      );
      return made.ok
        ? planInNewRow(document, output.rowIndex, (withRow, columnId) =>
            planInsertBlock(withRow, made.block, columnId, 0, bypassLocks)
          )
        : made;
    }
    default: {
      return planGovernanceOrLayoutCommand(
        document,
        output,
        customBlockMap,
        bypassLocks
      );
    }
  }
};
