import { isSameDocument } from "@mailquilt/core";
import type { Block, BlocksDocument, Command, Row } from "@mailquilt/core";
import { MERGE_TAG } from "@mailquilt/core/internal";

import type {
  EditorAiCheckProblem,
  EditorAiDiffEntry,
  EditorAiDiffPlan,
} from "./ai-types.js";
import { copyRowCommand } from "./editing-actions.js";
import { locate, locateColumn, locateRow } from "./positions.js";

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
  generatedDoc: BlocksDocument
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
      summary: "Apply generated email settings and Email style",
      target: "email",
    });
  }

  for (const [index, row] of generatedDoc.rows.entries()) {
    const insertIndex = beforeDoc.rows.length + index;
    const blockCount = row.columns.reduce(
      (sum, column) => sum + column.blocks.length,
      0
    );
    const summary =
      blockCount === 1
        ? `Add Row ${index + 1} (1 Block)`
        : `Add Row ${index + 1} (${blockCount} Blocks)`;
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

/**
 * Reconciles a batch of Commands in order so sequential inserts into the same
 * document/column track growing lengths safely.
 */
export const collectReconciledCommands = (
  currentDoc: BlocksDocument,
  entries: readonly EditorAiDiffEntry[]
): Command[] => {
  let rowCount = currentDoc.rows.length;
  const columnLengths = new Map<string, number>();
  for (const row of currentDoc.rows) {
    for (const column of row.columns) {
      columnLengths.set(column.id, column.blocks.length);
    }
  }

  const result: Command[] = [];
  for (const entry of entries) {
    for (const command of entry.commands) {
      if (command.type === "insertRow") {
        const clamped = Math.max(0, Math.min(command.index, rowCount));
        rowCount += 1;
        result.push(
          clamped === command.index ? command : { ...command, index: clamped }
        );
      } else if (command.type === "insertBlockInNewRow") {
        const clamped = Math.max(0, Math.min(command.rowIndex, rowCount));
        rowCount += 1;
        result.push(
          clamped === command.rowIndex
            ? command
            : { ...command, rowIndex: clamped }
        );
      } else if (command.type === "insertBlock") {
        const currentLen = columnLengths.get(command.columnId);
        if (currentLen === undefined) {
          result.push(command);
        } else {
          const clamped = Math.max(0, Math.min(command.index, currentLen));
          columnLengths.set(command.columnId, currentLen + 1);
          result.push(
            clamped === command.index ? command : { ...command, index: clamped }
          );
        }
      } else if (command.type === "removeRow") {
        rowCount = Math.max(0, rowCount - 1);
        result.push(command);
      } else if (command.type === "removeBlock") {
        const loc = locate(currentDoc, command.blockId);
        if (loc) {
          const len = columnLengths.get(loc.column.id);
          if (len !== undefined) {
            columnLengths.set(loc.column.id, Math.max(0, len - 1));
          }
        }
        result.push(command);
      } else {
        result.push(command);
      }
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

/** Indexes a pending diff plan against `currentDoc` for surgical Canvas rendering. */
export const indexAiDiffPlan = (
  currentDoc: BlocksDocument,
  plan: EditorAiDiffPlan
): IndexedAiDiff => {
  const emailEntries: EditorAiDiffEntry[] = [];
  const blockEntries = new Map<string, EditorAiDiffEntry>();
  const rowEntries = new Map<string, EditorAiDiffEntry>();
  const addedBlocksByColumn = new Map<string, AddedBlockPreview[]>();
  const addedRows: AddedRowPreview[] = [];
  const unplacedEntries: EditorAiDiffEntry[] = [];

  for (const entry of plan.entries) {
    if (entry.target === "email") {
      emailEntries.push(entry);
      continue;
    }
    if (entry.kind === "added" && entry.target === "block") {
      const added = resolveAddedBlock(entry, plan.previewDocument);
      if (added && locateColumn(currentDoc, added.columnId)) {
        const list = addedBlocksByColumn.get(added.columnId) ?? [];
        list.push({
          entry,
          index: added.index,
          previewBlock: added.previewBlock,
        });
        addedBlocksByColumn.set(added.columnId, list);
      } else {
        unplacedEntries.push(entry);
      }
      continue;
    }
    if (entry.kind === "added" && entry.target === "row") {
      const added = resolveAddedRow(entry, plan.previewDocument);
      if (added) {
        addedRows.push({
          entry,
          index: added.index,
          previewRow: added.previewRow,
        });
      } else {
        unplacedEntries.push(entry);
      }
      continue;
    }
    if (entry.target === "block" && entry.blockId !== undefined) {
      if (locate(currentDoc, entry.blockId)) {
        blockEntries.set(entry.blockId, entry);
      } else {
        unplacedEntries.push(entry);
      }
      continue;
    }
    if (entry.target === "row" && entry.rowId !== undefined) {
      if (locateRow(currentDoc, entry.rowId)) {
        rowEntries.set(entry.rowId, entry);
      } else {
        unplacedEntries.push(entry);
      }
      continue;
    }
    unplacedEntries.push(entry);
  }

  for (const list of addedBlocksByColumn.values()) {
    list.sort((left, right) => left.index - right.index);
  }
  addedRows.sort((left, right) => left.index - right.index);

  return {
    addedBlocksByColumn,
    addedRows,
    blockEntries,
    emailEntries,
    rowEntries,
    unplacedEntries,
  };
};
