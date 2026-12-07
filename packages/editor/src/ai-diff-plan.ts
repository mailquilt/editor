import { isSameDocument } from "@mailquilt/core";
import type { Block, BlocksDocument, Command, Row } from "@mailquilt/core";
import { isHiddenOn, MERGE_TAG } from "@mailquilt/core/internal";

import type {
  EditorAiCheckProblem,
  EditorAiDiffEntry,
  EditorAiDiffPlan,
} from "./ai-types.js";
import { copyRowCommand } from "./editing-actions.js";
import { locate, locateColumn, locateRow } from "./positions.js";
import type { Text } from "./text.js";

/**
 * Pure helpers for Visual Canvas Diffs, generated-email staging, command index
 * reconciliation, Merge Tag token splitting, and Check Problem AI fixability.
 */

const MERGE_TAG_SPLIT = new RegExp(`(${MERGE_TAG.source})`, "gu");

/** Exact Problem codes supported by `@mailquilt/ai`'s `PROBLEM_CODE_MAP`. */
export const AI_FIXABLE_PROBLEM_CODES: ReadonlySet<string> = new Set([
  "empty-preheader",
  "image-without-alt",
  "low-button-contrast",
  "low-contrast",
  "low-link-contrast",
  "low-text-contrast",
  "missing-alt-text",
  "missing-language",
  "missing-preheader",
  "no-language",
  "vague-link-text",
]);

/** Whether a Check Problem can be auto-fixed via `ai.fixProblem()`. */
export const isAiFixableProblem = (
  problem: Pick<EditorAiCheckProblem, "code">
): boolean => AI_FIXABLE_PROBLEM_CODES.has(problem.code);

/** Stable lookup key for tracking per-Problem AI auto-fix UI state. */
export const aiProblemKey = (problem: EditorAiCheckProblem): string =>
  [
    problem.code,
    problem.rowId ?? "",
    problem.columnId ?? "",
    problem.blockId ?? "",
    problem.field ?? "",
    problem.linkText ?? "",
    problem.mergeTag ?? "",
  ].join("|");

export interface TextRunPart {
  readonly isMergeTag: boolean;
  readonly text: string;
}

/** Splits text into plain runs and intact `{{merge_tag}}` tokens for crisp rendering. */
export const splitMergeTagRuns = (text: string): readonly TextRunPart[] => {
  if (!text.includes("{{")) {
    return text.length > 0 ? [{ isMergeTag: false, text }] : [];
  }
  const parts: TextRunPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(MERGE_TAG_SPLIT)) {
    const start = match.index;
    const [token] = match;
    if (start > cursor) {
      parts.push({ isMergeTag: false, text: text.slice(cursor, start) });
    }
    parts.push({ isMergeTag: true, text: token });
    cursor = start + token.length;
  }
  if (cursor < text.length) {
    parts.push({ isMergeTag: false, text: text.slice(cursor) });
  }
  return parts;
};

/**
 * Stages a `generateEmail` document against `beforeDoc` as a reviewable
 * `EditorAiDiffPlan` so generated Rows and Email settings can be inspected
 * visually on the canvas, accepted/rejected per Row, and undone in 1 step.
 */
export const buildGeneratedEmailDiffPlan = (
  beforeDoc: BlocksDocument,
  generatedDoc: BlocksDocument,
  text?: Text
): EditorAiDiffPlan => {
  const entries: EditorAiDiffEntry[] = [];
  const hasSettingsDiff = !isSameDocument(
    beforeDoc.settings,
    generatedDoc.settings
  );

  if (hasSettingsDiff) {
    const settingsPatch: Record<string, unknown> = {
      ...generatedDoc.settings,
    };
    const settingsCommand: Command = {
      settings: settingsPatch,
      type: "updateEmailSettings",
    };
    entries.push({
      after: structuredClone(generatedDoc.settings),
      before: structuredClone(beforeDoc.settings),
      commands: [settingsCommand],
      id: "generated-email-settings",
      kind: "modified",
      summary: text
        ? text("ai.generatedSettingsSummary")
        : "Apply generated email settings and Email style",
      target: "email",
    });
  }

  for (const [index, row] of generatedDoc.rows.entries()) {
    const insertIndex = beforeDoc.rows.length + index;
    const blockCount = row.columns.reduce(
      (sum, column) => sum + column.blocks.length,
      0
    );
    const rowNumber = index + 1;
    let summary: string;
    if (text) {
      summary =
        blockCount === 1
          ? text("ai.generatedRowSummaryOne", { row: rowNumber })
          : text("ai.generatedRowSummaryMany", {
              blocks: blockCount,
              row: rowNumber,
            });
    } else {
      summary =
        blockCount === 1
          ? `Add Row ${rowNumber} (1 Block)`
          : `Add Row ${rowNumber} (${blockCount} Blocks)`;
    }
    entries.push({
      after: structuredClone(row),
      commands: [copyRowCommand(row, insertIndex)],
      id: `generated-row-${index + 1}`,
      kind: "added",
      rowId: row.id,
      summary,
      target: "row",
    });
  }

  const previewRows = [...beforeDoc.rows, ...generatedDoc.rows];
  return {
    droppedMergeTags: [],
    entries,
    preservedMergeTags: [],
    previewDocument: {
      ...generatedDoc,
      rows: previewRows,
    },
  };
};

/**
 * Adjusts insert indices against `currentDoc` so accepting a subset of entries
 * (e.g. after rejecting an earlier added Row or Block) never fails with an
 * out-of-bounds index.
 */
export const reconcileCommandForDocument = (
  currentDoc: BlocksDocument,
  command: Command
): Command => {
  if (command.type === "insertRow") {
    const clamped = Math.max(
      0,
      Math.min(command.index, currentDoc.rows.length)
    );
    return clamped === command.index ? command : { ...command, index: clamped };
  }
  if (command.type === "insertBlockInNewRow") {
    const clamped = Math.max(
      0,
      Math.min(command.rowIndex, currentDoc.rows.length)
    );
    return clamped === command.rowIndex
      ? command
      : { ...command, rowIndex: clamped };
  }
  if (command.type === "insertBlock") {
    const located = locateColumn(currentDoc, command.columnId);
    if (!located) {
      return command;
    }
    const clamped = Math.max(
      0,
      Math.min(command.index, located.column.blocks.length)
    );
    return clamped === command.index ? command : { ...command, index: clamped };
  }
  return command;
};

interface ReconcileState {
  blockColumns: Map<string, string>;
  columnLengths: Map<string, number>;
  rowCount: number;
}

const clampIndex = (value: number, max: number) =>
  Math.max(0, Math.min(value, Math.max(0, max)));

const reconcileMoveBlock = (
  command: Extract<Command, { type: "moveBlock" }>,
  state: ReconcileState
): Command => {
  const fromColumnId = state.blockColumns.get(command.blockId);
  const toLen = state.columnLengths.get(command.columnId);
  if (toLen === undefined) {
    return command;
  }
  const sameColumn = fromColumnId === command.columnId;
  const maxIndex = sameColumn ? Math.max(0, toLen - 1) : toLen;
  const clamped = clampIndex(command.index, maxIndex);
  if (!sameColumn && fromColumnId !== undefined) {
    const fromLen = state.columnLengths.get(fromColumnId);
    if (fromLen !== undefined) {
      state.columnLengths.set(fromColumnId, Math.max(0, fromLen - 1));
    }
    state.columnLengths.set(command.columnId, toLen + 1);
    state.blockColumns.set(command.blockId, command.columnId);
  }
  return clamped === command.index ? command : { ...command, index: clamped };
};

const reconcileOneCommand = (
  command: Command,
  state: ReconcileState
): Command => {
  switch (command.type) {
    case "insertRow": {
      const clamped = clampIndex(command.index, state.rowCount);
      state.rowCount += 1;
      return clamped === command.index
        ? command
        : { ...command, index: clamped };
    }
    case "insertBlockInNewRow": {
      const clamped = clampIndex(command.rowIndex, state.rowCount);
      state.rowCount += 1;
      return clamped === command.rowIndex
        ? command
        : { ...command, rowIndex: clamped };
    }
    case "insertBlock": {
      const len = state.columnLengths.get(command.columnId);
      if (len === undefined) {
        return command;
      }
      const clamped = clampIndex(command.index, len);
      state.columnLengths.set(command.columnId, len + 1);
      return clamped === command.index
        ? command
        : { ...command, index: clamped };
    }
    case "removeRow": {
      state.rowCount = Math.max(0, state.rowCount - 1);
      return command;
    }
    case "removeBlock": {
      const columnId = state.blockColumns.get(command.blockId);
      if (columnId !== undefined) {
        const len = state.columnLengths.get(columnId);
        if (len !== undefined) {
          state.columnLengths.set(columnId, Math.max(0, len - 1));
        }
        state.blockColumns.delete(command.blockId);
      }
      return command;
    }
    case "moveRow": {
      const clamped = clampIndex(command.index, state.rowCount - 1);
      return clamped === command.index
        ? command
        : { ...command, index: clamped };
    }
    case "moveBlock": {
      return reconcileMoveBlock(command, state);
    }
    case "moveBlockToNewRow": {
      const clamped = clampIndex(command.rowIndex, state.rowCount);
      const fromColumnId = state.blockColumns.get(command.blockId);
      if (fromColumnId !== undefined) {
        const fromLen = state.columnLengths.get(fromColumnId);
        if (fromLen !== undefined) {
          state.columnLengths.set(fromColumnId, Math.max(0, fromLen - 1));
        }
        state.blockColumns.delete(command.blockId);
      }
      state.rowCount += 1;
      return clamped === command.rowIndex
        ? command
        : { ...command, rowIndex: clamped };
    }
    default: {
      return command;
    }
  }
};

/**
 * Reconciles a batch of Commands in order so sequential inserts, removals, and
 * moves track live row/column lengths safely without `indexPastEnd` rejections.
 */
export const collectReconciledCommands = (
  currentDoc: BlocksDocument,
  entries: readonly EditorAiDiffEntry[]
): Command[] => {
  const columnLengths = new Map<string, number>();
  const blockColumns = new Map<string, string>();
  for (const row of currentDoc.rows) {
    for (const column of row.columns) {
      columnLengths.set(column.id, column.blocks.length);
      for (const block of column.blocks) {
        blockColumns.set(block.id, column.id);
      }
    }
  }
  const state: ReconcileState = {
    blockColumns,
    columnLengths,
    rowCount: currentDoc.rows.length,
  };
  const result: Command[] = [];
  for (const entry of entries) {
    for (const command of entry.commands) {
      result.push(reconcileOneCommand(command, state));
    }
  }
  return result;
};

export interface AddedBlockPreview {
  readonly entry: EditorAiDiffEntry;
  readonly index: number;
  readonly previewBlock: Block;
}

export interface AddedRowPreview {
  readonly entry: EditorAiDiffEntry;
  readonly index: number;
  readonly previewRow: Row;
}

/** Indexed view of an active diff plan for fast O(1) Canvas lookups. */
export interface IndexedAiDiff {
  readonly addedBlocksByColumn: ReadonlyMap<
    string,
    readonly AddedBlockPreview[]
  >;
  readonly addedRows: readonly AddedRowPreview[];
  readonly blockEntries: ReadonlyMap<string, EditorAiDiffEntry>;
  readonly emailEntries: readonly EditorAiDiffEntry[];
  readonly rowEntries: ReadonlyMap<string, EditorAiDiffEntry>;
  readonly unplacedEntries: readonly EditorAiDiffEntry[];
}

const isBlockObject = (value: unknown): value is Block =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { id?: unknown }).id === "string" &&
  typeof (value as { type?: unknown }).type === "string" &&
  typeof (value as { props?: unknown }).props === "object";

const isRowObject = (value: unknown): value is Row =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { id?: unknown }).id === "string" &&
  Array.isArray((value as { columns?: unknown }).columns);

const resolveAddedBlock = (
  entry: EditorAiDiffEntry,
  previewDoc: BlocksDocument
): { columnId: string; index: number; previewBlock: Block } | undefined => {
  const insertCmd = entry.commands.find(
    (cmd): cmd is Extract<Command, { type: "insertBlock" }> =>
      cmd.type === "insertBlock"
  );
  if (!insertCmd) {
    return undefined;
  }
  const fromAfter = isBlockObject(entry.after) ? entry.after : undefined;
  const fromPreview =
    entry.blockId === undefined
      ? undefined
      : locate(previewDoc, entry.blockId)?.block;
  const previewBlock = fromAfter ?? fromPreview;
  if (!previewBlock) {
    return undefined;
  }
  return {
    columnId: insertCmd.columnId,
    index: insertCmd.index,
    previewBlock,
  };
};

const resolveAddedRow = (
  entry: EditorAiDiffEntry,
  previewDoc: BlocksDocument
): { index: number; previewRow: Row } | undefined => {
  const insertRowCmd = entry.commands.find(
    (cmd): cmd is Extract<Command, { type: "insertRow" }> =>
      cmd.type === "insertRow"
  );
  const insertInNewRowCmd = entry.commands.find(
    (cmd): cmd is Extract<Command, { type: "insertBlockInNewRow" }> =>
      cmd.type === "insertBlockInNewRow"
  );
  const index = insertRowCmd?.index ?? insertInNewRowCmd?.rowIndex;
  if (index === undefined) {
    return undefined;
  }
  const fromAfter = isRowObject(entry.after) ? entry.after : undefined;
  const fromPreview =
    entry.rowId === undefined
      ? undefined
      : locateRow(previewDoc, entry.rowId)?.row;
  const previewRow = fromAfter ?? fromPreview;
  if (!previewRow) {
    return undefined;
  }
  return { index, previewRow };
};

export interface DiffVisibilityOptions {
  readonly device: "desktop" | "phone";
  readonly notOnDevice: "fade" | "fold" | "hide";
}

const isItemDrawnOnCanvas = (
  item: { props: object },
  visibility: DiffVisibilityOptions | undefined
): boolean => {
  if (!visibility || visibility.notOnDevice === "fade") {
    return true;
  }
  return !isHiddenOn(item, visibility.device);
};

interface DiffIndexBuckets {
  readonly addedBlocksByColumn: Map<string, AddedBlockPreview[]>;
  readonly addedRows: AddedRowPreview[];
  readonly blockEntries: Map<string, EditorAiDiffEntry>;
  readonly columnSlots: Map<string, number[]>;
  readonly emailEntries: EditorAiDiffEntry[];
  readonly rowEntries: Map<string, EditorAiDiffEntry>;
  readonly unplacedEntries: EditorAiDiffEntry[];
}

const mapInsertedBlockSlot = (
  columnId: string,
  originalLength: number,
  rawIndex: number,
  columnSlots: Map<string, number[]>
): number => {
  let slots = columnSlots.get(columnId);
  if (!slots) {
    slots = Array.from({ length: originalLength }, (_, i) => i);
    columnSlots.set(columnId, slots);
  }
  const safeIndex = Math.max(0, Math.min(rawIndex, slots.length));
  const mappedSlot =
    safeIndex < slots.length
      ? (slots[safeIndex] ?? originalLength)
      : originalLength;
  slots.splice(safeIndex, 0, mappedSlot);
  return mappedSlot;
};

const placeAddedEntry = (
  entry: EditorAiDiffEntry,
  currentDoc: BlocksDocument,
  previewDocument: BlocksDocument,
  visibility: DiffVisibilityOptions | undefined,
  buckets: DiffIndexBuckets
): void => {
  if (entry.target === "block") {
    const added = resolveAddedBlock(entry, previewDocument);
    const targetColumn = added && locateColumn(currentDoc, added.columnId);
    if (
      added &&
      targetColumn &&
      isItemDrawnOnCanvas(targetColumn.row, visibility)
    ) {
      const slotIndex = mapInsertedBlockSlot(
        added.columnId,
        targetColumn.column.blocks.length,
        added.index,
        buckets.columnSlots
      );
      const list = buckets.addedBlocksByColumn.get(added.columnId) ?? [];
      list.push({
        entry,
        index: slotIndex,
        previewBlock: added.previewBlock,
      });
      buckets.addedBlocksByColumn.set(added.columnId, list);
      return;
    }
    buckets.unplacedEntries.push(entry);
    return;
  }
  if (entry.target === "row") {
    const added = resolveAddedRow(entry, previewDocument);
    if (added) {
      buckets.addedRows.push({
        entry,
        index: added.index,
        previewRow: added.previewRow,
      });
      return;
    }
  }
  buckets.unplacedEntries.push(entry);
};

const placeDiffEntry = (
  entry: EditorAiDiffEntry,
  currentDoc: BlocksDocument,
  previewDocument: BlocksDocument,
  visibility: DiffVisibilityOptions | undefined,
  buckets: DiffIndexBuckets
): void => {
  if (entry.target === "email") {
    buckets.emailEntries.push(entry);
    return;
  }
  if (entry.kind === "added") {
    placeAddedEntry(entry, currentDoc, previewDocument, visibility, buckets);
    return;
  }
  if (entry.target === "block" && entry.blockId !== undefined) {
    const located = locate(currentDoc, entry.blockId);
    if (
      located &&
      isItemDrawnOnCanvas(located.row, visibility) &&
      isItemDrawnOnCanvas(located.block, visibility)
    ) {
      buckets.blockEntries.set(entry.blockId, entry);
      return;
    }
    buckets.unplacedEntries.push(entry);
    return;
  }
  if (entry.target === "row" && entry.rowId !== undefined) {
    const located = locateRow(currentDoc, entry.rowId);
    if (located && isItemDrawnOnCanvas(located.row, visibility)) {
      buckets.rowEntries.set(entry.rowId, entry);
      return;
    }
  }
  buckets.unplacedEntries.push(entry);
};

/** Indexes a pending diff plan against `currentDoc` for surgical Canvas rendering. */
export const indexAiDiffPlan = (
  currentDoc: BlocksDocument,
  plan: EditorAiDiffPlan,
  visibility?: DiffVisibilityOptions
): IndexedAiDiff => {
  const buckets: DiffIndexBuckets = {
    addedBlocksByColumn: new Map<string, AddedBlockPreview[]>(),
    addedRows: [],
    blockEntries: new Map<string, EditorAiDiffEntry>(),
    columnSlots: new Map<string, number[]>(),
    emailEntries: [],
    rowEntries: new Map<string, EditorAiDiffEntry>(),
    unplacedEntries: [],
  };

  for (const entry of plan.entries) {
    placeDiffEntry(
      entry,
      currentDoc,
      plan.previewDocument,
      visibility,
      buckets
    );
  }

  for (const list of buckets.addedBlocksByColumn.values()) {
    list.sort((left, right) => left.index - right.index);
  }
  buckets.addedRows.sort((left, right) => left.index - right.index);

  return buckets;
};
