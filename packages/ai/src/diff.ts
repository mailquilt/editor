import { createEditor, loadBlocksDocument } from "@mailquilt/core";
import type {
  ApplyResult,
  Block,
  BlocksDocument,
  BlockType,
  Command,
  CustomBlockDefinition,
  Editor,
  Row,
} from "@mailquilt/core";

import {
  extractDocumentMergeTags,
  extractRichTextPlain,
  findRowIdForColumn,
  locateBlock,
} from "./inspect.js";

/** One segment of an inline word-level diff for Text/Heading Blocks. */
export interface TextDiffSegment {
  readonly kind: "equal" | "added" | "removed";
  readonly text: string;
}

export type AiDiffEntryKind = "added" | "modified" | "removed";
export type AiDiffEntryTarget = "row" | "block" | "email";

/** One user-reviewable change unit on the canvas. */
export interface AiDiffEntry {
  readonly id: string;
  readonly kind: AiDiffEntryKind;
  readonly target: AiDiffEntryTarget;
  readonly rowId?: string;
  readonly blockId?: string;
  readonly blockType?: BlockType;
  readonly summary: string;
  readonly before?: unknown;
  readonly after?: unknown;
  readonly textDiff?: readonly TextDiffSegment[];
  readonly commands: readonly Command[];
  /** Original 0-based indices of `commands` in the source batch so `applyAcceptedDiffs` preserves execution order across merged entries. */
  readonly commandIndices?: readonly number[];
}

/** Validated diff plan returned by `computeDiffPlan` and `proposeEdits`. */
export interface AiDiffPlan {
  readonly entries: readonly AiDiffEntry[];
  readonly previewDocument: BlocksDocument;
  readonly preservedMergeTags: readonly string[];
  readonly droppedMergeTags: readonly string[];
}

/** Result of `computeDiffPlan`. */
export type AiDiffPlanResult =
  | {
      readonly ok: true;
      readonly plan: AiDiffPlan;
    }
  | {
      readonly ok: false;
      readonly code: "invalid-commands";
      readonly message: string;
      readonly refusedCommand?: Command;
      readonly reason: string;
      readonly retryable: boolean;
    };

const WORD_DIFF_TOKEN = /\{\{[^{}]+\}\}|\s+|[^\s{}]+|[{}]/gu;
const MAX_LCS_TOKENS = 1200;

const BLOCK_TYPE_LABELS: Record<string, string> = {
  button: "Button",
  countdown: "Countdown",
  custom: "Custom",
  divider: "Divider",
  heading: "Heading",
  html: "HTML",
  image: "Image",
  menu: "Menu",
  social: "Social",
  spacer: "Spacer",
  table: "Table",
  text: "Text",
  video: "Video",
};

const labelForBlockType = (type: string): string =>
  Object.hasOwn(BLOCK_TYPE_LABELS, type)
    ? (BLOCK_TYPE_LABELS[type] as string)
    : `${type.slice(0, 1).toUpperCase()}${type.slice(1)}`;

const pushMergedSegment = (
  segments: TextDiffSegment[],
  kind: TextDiffSegment["kind"],
  text: string
): void => {
  if (text.length === 0) {
    return;
  }
  const previous = segments.at(-1);
  if (previous && previous.kind === kind) {
    segments[segments.length - 1] = {
      kind,
      text: previous.text + text,
    };
  } else {
    segments.push({ kind, text });
  }
};

const commonPrefixLength = (
  before: readonly string[],
  after: readonly string[]
): number => {
  let count = 0;
  const limit = Math.min(before.length, after.length);
  while (count < limit && before[count] === after[count]) {
    count += 1;
  }
  return count;
};

const commonSuffixLength = (
  before: readonly string[],
  after: readonly string[],
  prefixLen: number
): number => {
  let count = 0;
  const limit = Math.min(before.length - prefixLen, after.length - prefixLen);
  while (
    count < limit &&
    before[before.length - 1 - count] === after[after.length - 1 - count]
  ) {
    count += 1;
  }
  return count;
};

const buildLcsTable = (
  midBefore: readonly string[],
  midAfter: readonly string[]
): Uint32Array => {
  const rows = midBefore.length;
  const cols = midAfter.length;
  const stride = cols + 1;
  const dp = new Uint32Array((rows + 1) * stride);

  for (let i = rows - 1; i >= 0; i -= 1) {
    const token = midBefore[i];
    const rowOffset = i * stride;
    const nextRowOffset = (i + 1) * stride;
    for (let j = cols - 1; j >= 0; j -= 1) {
      if (token === midAfter[j]) {
        dp[rowOffset + j] = (dp[nextRowOffset + j + 1] ?? 0) + 1;
      } else {
        const down = dp[nextRowOffset + j] ?? 0;
        const right = dp[rowOffset + j + 1] ?? 0;
        dp[rowOffset + j] = Math.max(down, right);
      }
    }
  }
  return dp;
};

const appendLcsDiff = (
  segments: TextDiffSegment[],
  midBefore: readonly string[],
  midAfter: readonly string[]
): void => {
  const rows = midBefore.length;
  const cols = midAfter.length;
  const stride = cols + 1;
  const dp = buildLcsTable(midBefore, midAfter);

  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (midBefore[i] === midAfter[j]) {
      pushMergedSegment(segments, "equal", midBefore[i] ?? "");
      i += 1;
      j += 1;
    } else if (
      (dp[(i + 1) * stride + j] ?? 0) >= (dp[i * stride + j + 1] ?? 0)
    ) {
      pushMergedSegment(segments, "removed", midBefore[i] ?? "");
      i += 1;
    } else {
      pushMergedSegment(segments, "added", midAfter[j] ?? "");
      j += 1;
    }
  }
  while (i < rows) {
    pushMergedSegment(segments, "removed", midBefore[i] ?? "");
    i += 1;
  }
  while (j < cols) {
    pushMergedSegment(segments, "added", midAfter[j] ?? "");
    j += 1;
  }
};

/**
 * Computes an inline word-level diff between `before` and `after`, keeping
 * `{{merge_tag}}` tokens indivisible so UI renderers can show crisp
 * strikethrough/insertion highlights.
 */
export const computeWordDiff = (
  before: string,
  after: string
): readonly TextDiffSegment[] => {
  if (before === after) {
    return before.length === 0 ? [] : [{ kind: "equal", text: before }];
  }
  if (before.length === 0) {
    return [{ kind: "added", text: after }];
  }
  if (after.length === 0) {
    return [{ kind: "removed", text: before }];
  }

  const beforeTokens = before.match(WORD_DIFF_TOKEN) ?? [];
  const afterTokens = after.match(WORD_DIFF_TOKEN) ?? [];
  const prefixLen = commonPrefixLength(beforeTokens, afterTokens);
  const suffixLen = commonSuffixLength(beforeTokens, afterTokens, prefixLen);

  const segments: TextDiffSegment[] = [];
  if (prefixLen > 0) {
    pushMergedSegment(
      segments,
      "equal",
      beforeTokens.slice(0, prefixLen).join("")
    );
  }

  const midBefore = beforeTokens.slice(
    prefixLen,
    beforeTokens.length - suffixLen
  );
  const midAfter = afterTokens.slice(prefixLen, afterTokens.length - suffixLen);

  if (midBefore.length === 0) {
    pushMergedSegment(segments, "added", midAfter.join(""));
  } else if (midAfter.length === 0) {
    pushMergedSegment(segments, "removed", midBefore.join(""));
  } else if (
    midBefore.length > MAX_LCS_TOKENS ||
    midAfter.length > MAX_LCS_TOKENS
  ) {
    pushMergedSegment(segments, "removed", midBefore.join(""));
    pushMergedSegment(segments, "added", midAfter.join(""));
  } else {
    appendLcsDiff(segments, midBefore, midAfter);
  }

  if (suffixLen > 0) {
    pushMergedSegment(
      segments,
      "equal",
      beforeTokens.slice(beforeTokens.length - suffixLen).join("")
    );
  }

  return segments;
};

interface MutableEntry {
  id: string;
  kind: AiDiffEntryKind;
  target: AiDiffEntryTarget;
  rowId?: string;
  blockId?: string;
  blockType?: BlockType;
  summary: string;
  before?: unknown;
  after?: unknown;
  textDiff?: readonly TextDiffSegment[];
  commands: Command[];
  commandIndices: number[];
}

interface PlanBuilderState {
  readonly initialDoc: BlocksDocument;
  readonly entriesByKey: Map<string, MutableEntry>;
  readonly orderedEntries: MutableEntry[];
  addCounter: number;
}

const textDiffForBlocks = (
  beforeBlock: Block | undefined,
  afterBlock: Block | undefined
): readonly TextDiffSegment[] | undefined => {
  if (!beforeBlock || !afterBlock) {
    return undefined;
  }
  if (
    (beforeBlock.type !== "text" && beforeBlock.type !== "heading") ||
    beforeBlock.type !== afterBlock.type
  ) {
    return undefined;
  }
  const beforeText = extractRichTextPlain(beforeBlock.props.content);
  const afterText = extractRichTextPlain(afterBlock.props.content);
  return beforeText === afterText
    ? undefined
    : computeWordDiff(beforeText, afterText);
};

const findRow = (document: BlocksDocument, rowId: string): Row | undefined =>
  document.rows.find((row) => row.id === rowId);

const describeBlockUpdate = (
  blockType: BlockType,
  props: Record<string, unknown>
): string => {
  const label = labelForBlockType(blockType);
  const keys = Object.keys(props);
  if (keys.length === 1 && keys[0] === "content") {
    return `Update ${label} Block text`;
  }
  if (keys.length === 1 && keys[0] === "alt") {
    return `Update ${label} Block alt text`;
  }
  if (keys.length === 1 && keys[0] === "label") {
    return `Update ${label} Block label`;
  }
  return `Update ${label} Block`;
};

const describeEmailCommand = (command: Command): string => {
  if (command.type === "updateEmailStyle") {
    return "Update Email style";
  }
  if (command.type === "updateEmailSettings") {
    const keys = Object.keys(command.settings);
    if (keys.length === 1 && keys[0] === "preheader") {
      return "Update email preheader";
    }
    if (keys.length === 1 && keys[0] === "language") {
      return "Update email language";
    }
    return "Update email settings";
  }
  if (command.type === "setTranslation") {
    return `Update "${command.locale}" translation`;
  }
  if (command.type === "removeTranslation") {
    return `Remove "${command.locale}" translation`;
  }
  return "Update email";
};

const describeRowMutation = (
  command: Extract<
    Command,
    {
      type:
        | "updateRowProps"
        | "setRowLayout"
        | "moveRow"
        | "detachSyncedRow"
        | "syncRowFromInstance";
    }
  >
): string => {
  if (command.type === "setRowLayout") {
    return `Change Row layout to ${command.layout}`;
  }
  if (command.type === "moveRow") {
    return "Move Row";
  }
  if (command.type === "detachSyncedRow") {
    return "Detach Synced Row";
  }
  if (command.type === "syncRowFromInstance") {
    return "Sync Row updates";
  }
  return "Update Row settings";
};

const upsertEntry = (
  state: PlanBuilderState,
  key: string,
  create: () => MutableEntry,
  update: (existing: MutableEntry) => void
): void => {
  const existing = state.entriesByKey.get(key);
  if (existing) {
    update(existing);
    return;
  }
  const created = create();
  state.entriesByKey.set(key, created);
  state.orderedEntries.push(created);
};

const emailSnapshot = (doc: BlocksDocument) =>
  doc.translations === undefined
    ? structuredClone(doc.settings)
    : structuredClone({ ...doc.settings, translations: doc.translations });

const summarizeEmailCommands = (commands: readonly Command[]): string => {
  const allTranslations = commands.every(
    (cmd) => cmd.type === "setTranslation" || cmd.type === "removeTranslation"
  );
  if (allTranslations) {
    return "Update email translations";
  }
  return "Update email settings and Email style";
};

const recordEmailEntry = (
  state: PlanBuilderState,
  command: Command,
  commandIndex: number,
  stepAfter: BlocksDocument
): void => {
  upsertEntry(
    state,
    "email",
    () => ({
      after: emailSnapshot(stepAfter),
      before: emailSnapshot(state.initialDoc),
      commandIndices: [commandIndex],
      commands: [command],
      id: "email",
      kind: "modified",
      summary: describeEmailCommand(command),
      target: "email",
    }),
    (entry) => {
      entry.commands.push(command);
      entry.commandIndices.push(commandIndex);
      entry.after = emailSnapshot(stepAfter);
      entry.summary = summarizeEmailCommands(entry.commands);
    }
  );
};

const recordBlockUpdate = (
  state: PlanBuilderState,
  command: Extract<Command, { type: "updateBlockProps" }>,
  commandIndex: number,
  stepBefore: BlocksDocument,
  stepAfter: BlocksDocument
): void => {
  const beforeLocation = locateBlock(stepBefore, command.blockId);
  const afterLocation = locateBlock(stepAfter, command.blockId);
  const initialLocation = locateBlock(state.initialDoc, command.blockId);
  const blockType =
    afterLocation?.block.type ??
    beforeLocation?.block.type ??
    initialLocation?.block.type;
  const rowId = afterLocation?.rowId ?? beforeLocation?.rowId;
  const key = `block:${command.blockId}`;

  upsertEntry(
    state,
    key,
    () => {
      const beforeBlock = initialLocation?.block ?? beforeLocation?.block;
      const afterBlock = afterLocation?.block;
      return {
        after: afterBlock ? structuredClone(afterBlock) : undefined,
        before: beforeBlock ? structuredClone(beforeBlock) : undefined,
        blockId: command.blockId,
        blockType,
        commandIndices: [commandIndex],
        commands: [command],
        id: key,
        kind: "modified",
        rowId,
        summary: blockType
          ? describeBlockUpdate(blockType, command.props)
          : "Update Block",
        target: "block",
        textDiff: textDiffForBlocks(beforeBlock, afterBlock),
      };
    },
    (entry) => {
      entry.commands.push(command);
      entry.commandIndices.push(commandIndex);
      entry.after = afterLocation
        ? structuredClone(afterLocation.block)
        : entry.after;
      entry.rowId = rowId ?? entry.rowId;
      entry.textDiff = textDiffForBlocks(
        entry.before as Block | undefined,
        afterLocation?.block
      );
    }
  );
};

const recordBlockMove = (
  state: PlanBuilderState,
  command: Extract<Command, { type: "moveBlock" | "moveBlockToNewRow" }>,
  commandIndex: number,
  stepBefore: BlocksDocument,
  stepAfter: BlocksDocument
): void => {
  const beforeLocation = locateBlock(stepBefore, command.blockId);
  const afterLocation = locateBlock(stepAfter, command.blockId);
  const initialLocation = locateBlock(state.initialDoc, command.blockId);
  const blockType = afterLocation?.block.type ?? beforeLocation?.block.type;
  const rowId = afterLocation?.rowId ?? beforeLocation?.rowId;
  const originalBlock = initialLocation?.block ?? beforeLocation?.block;
  const key = `block:${command.blockId}`;

  upsertEntry(
    state,
    key,
    () => ({
      after: afterLocation ? structuredClone(afterLocation.block) : undefined,
      before: originalBlock ? structuredClone(originalBlock) : undefined,
      blockId: command.blockId,
      blockType,
      commandIndices: [commandIndex],
      commands: [command],
      id: key,
      kind: "modified",
      rowId,
      summary: blockType
        ? `Move ${labelForBlockType(blockType)} Block`
        : "Move Block",
      target: "block",
    }),
    (entry) => {
      entry.commands.push(command);
      entry.commandIndices.push(commandIndex);
      entry.rowId = rowId ?? entry.rowId;
      if (afterLocation) {
        entry.after = structuredClone(afterLocation.block);
      }
    }
  );
};

const recordBlockRemove = (
  state: PlanBuilderState,
  command: Extract<Command, { type: "removeBlock" }>,
  commandIndex: number,
  stepBefore: BlocksDocument
): void => {
  const beforeLocation = locateBlock(stepBefore, command.blockId);
  const initialLocation = locateBlock(state.initialDoc, command.blockId);
  const originalBlock = initialLocation?.block ?? beforeLocation?.block;
  const blockType = originalBlock?.type;
  const rowId = initialLocation?.rowId ?? beforeLocation?.rowId;
  const key = `block:${command.blockId}`;
  const summary = blockType
    ? `Remove ${labelForBlockType(blockType)} Block`
    : "Remove Block";

  upsertEntry(
    state,
    key,
    () => ({
      before: originalBlock ? structuredClone(originalBlock) : undefined,
      blockId: command.blockId,
      blockType,
      commandIndices: [commandIndex],
      commands: [command],
      id: key,
      kind: "removed",
      rowId,
      summary,
      target: "block",
    }),
    (entry) => {
      entry.kind = "removed";
      entry.after = undefined;
      entry.textDiff = undefined;
      entry.commands = [command];
      entry.commandIndices = [commandIndex];
      entry.summary = summary;
    }
  );
};

const recordBlockInsert = (
  state: PlanBuilderState,
  command: Extract<Command, { type: "insertBlock" }>,
  commandIndex: number,
  createdId: string | undefined,
  stepBefore: BlocksDocument,
  stepAfter: BlocksDocument
): void => {
  state.addCounter += 1;
  const afterLocation = createdId
    ? locateBlock(stepAfter, createdId)
    : undefined;
  const rowId =
    afterLocation?.rowId ?? findRowIdForColumn(stepBefore, command.columnId);
  state.orderedEntries.push({
    after: afterLocation ? structuredClone(afterLocation.block) : undefined,
    blockId: createdId,
    blockType: command.blockType,
    commandIndices: [commandIndex],
    commands: [command],
    id: `add-block-${state.addCounter}`,
    kind: "added",
    rowId,
    summary: `Add ${labelForBlockType(command.blockType)} Block`,
    target: "block",
  });
};

const recordBlockInNewRowInsert = (
  state: PlanBuilderState,
  command: Extract<Command, { type: "insertBlockInNewRow" }>,
  commandIndex: number,
  createdId: string | undefined,
  stepAfter: BlocksDocument
): void => {
  state.addCounter += 1;
  const afterLocation = createdId
    ? locateBlock(stepAfter, createdId)
    : undefined;
  const createdRow = afterLocation
    ? findRow(stepAfter, afterLocation.rowId)
    : stepAfter.rows[command.rowIndex];
  state.orderedEntries.push({
    after: createdRow ? structuredClone(createdRow) : undefined,
    blockId: createdId,
    blockType: command.blockType,
    commandIndices: [commandIndex],
    commands: [command],
    id: `add-row-${state.addCounter}`,
    kind: "added",
    rowId: createdRow?.id,
    summary: `Add Row with ${labelForBlockType(command.blockType)} Block`,
    target: "row",
  });
};

const recordRowInsert = (
  state: PlanBuilderState,
  command: Extract<Command, { type: "insertRow" }>,
  commandIndex: number,
  createdId: string | undefined,
  stepAfter: BlocksDocument
): void => {
  state.addCounter += 1;
  const createdRow = createdId
    ? findRow(stepAfter, createdId)
    : stepAfter.rows[command.index];
  state.orderedEntries.push({
    after: createdRow ? structuredClone(createdRow) : undefined,
    commandIndices: [commandIndex],
    commands: [command],
    id: `add-row-${state.addCounter}`,
    kind: "added",
    rowId: createdRow?.id,
    summary: `Add ${command.layout} Row`,
    target: "row",
  });
};

const recordRowUpdate = (
  state: PlanBuilderState,
  command: Extract<
    Command,
    {
      type:
        | "updateRowProps"
        | "setRowLayout"
        | "moveRow"
        | "detachSyncedRow"
        | "syncRowFromInstance";
    }
  >,
  commandIndex: number,
  stepBefore: BlocksDocument,
  stepAfter: BlocksDocument
): void => {
  const beforeRow =
    findRow(state.initialDoc, command.rowId) ??
    findRow(stepBefore, command.rowId);
  const afterRow = findRow(stepAfter, command.rowId);
  const key = `row:${command.rowId}`;

  upsertEntry(
    state,
    key,
    () => ({
      after: afterRow ? structuredClone(afterRow) : undefined,
      before: beforeRow ? structuredClone(beforeRow) : undefined,
      commandIndices: [commandIndex],
      commands: [command],
      id: key,
      kind: "modified",
      rowId: command.rowId,
      summary: describeRowMutation(command),
      target: "row",
    }),
    (entry) => {
      entry.commands.push(command);
      entry.commandIndices.push(commandIndex);
      entry.after = afterRow ? structuredClone(afterRow) : entry.after;
    }
  );
};

const recordColumnUpdate = (
  state: PlanBuilderState,
  command: Extract<Command, { type: "updateColumnProps" }>,
  commandIndex: number,
  stepBefore: BlocksDocument,
  stepAfter: BlocksDocument
): void => {
  const rowId = findRowIdForColumn(stepBefore, command.columnId);
  const key = rowId ? `row:${rowId}` : `column:${command.columnId}`;
  const beforeRow = rowId
    ? (findRow(state.initialDoc, rowId) ?? findRow(stepBefore, rowId))
    : undefined;
  const afterRow = rowId ? findRow(stepAfter, rowId) : undefined;

  upsertEntry(
    state,
    key,
    () => ({
      after: afterRow ? structuredClone(afterRow) : undefined,
      before: beforeRow ? structuredClone(beforeRow) : undefined,
      commandIndices: [commandIndex],
      commands: [command],
      id: key,
      kind: "modified",
      rowId,
      summary: "Update Column settings",
      target: "row",
    }),
    (entry) => {
      entry.commands.push(command);
      entry.commandIndices.push(commandIndex);
      entry.after = afterRow ? structuredClone(afterRow) : entry.after;
    }
  );
};

const recordRowRemove = (
  state: PlanBuilderState,
  command: Extract<Command, { type: "removeRow" }>,
  commandIndex: number,
  stepBefore: BlocksDocument
): void => {
  const originalRow =
    findRow(state.initialDoc, command.rowId) ??
    findRow(stepBefore, command.rowId);
  const key = `row:${command.rowId}`;

  upsertEntry(
    state,
    key,
    () => ({
      before: originalRow ? structuredClone(originalRow) : undefined,
      commandIndices: [commandIndex],
      commands: [command],
      id: key,
      kind: "removed",
      rowId: command.rowId,
      summary: "Remove Row",
      target: "row",
    }),
    (entry) => {
      entry.kind = "removed";
      entry.after = undefined;
      entry.commands = [command];
      entry.commandIndices = [commandIndex];
      entry.summary = "Remove Row";
    }
  );
};

const recordCommandEffect = (
  state: PlanBuilderState,
  command: Command,
  commandIndex: number,
  createdId: string | undefined,
  stepBefore: BlocksDocument,
  stepAfter: BlocksDocument
): void => {
  switch (command.type) {
    case "updateEmailSettings":
    case "updateEmailStyle":
    case "setTranslation":
    case "removeTranslation": {
      recordEmailEntry(state, command, commandIndex, stepAfter);
      break;
    }
    case "updateBlockProps": {
      recordBlockUpdate(state, command, commandIndex, stepBefore, stepAfter);
      break;
    }
    case "moveBlock":
    case "moveBlockToNewRow": {
      recordBlockMove(state, command, commandIndex, stepBefore, stepAfter);
      break;
    }
    case "removeBlock": {
      recordBlockRemove(state, command, commandIndex, stepBefore);
      break;
    }
    case "insertBlock": {
      recordBlockInsert(
        state,
        command,
        commandIndex,
        createdId,
        stepBefore,
        stepAfter
      );
      break;
    }
    case "insertBlockInNewRow": {
      recordBlockInNewRowInsert(
        state,
        command,
        commandIndex,
        createdId,
        stepAfter
      );
      break;
    }
    case "insertRow": {
      recordRowInsert(state, command, commandIndex, createdId, stepAfter);
      break;
    }
    case "updateRowProps":
    case "setRowLayout":
    case "moveRow":
    case "detachSyncedRow":
    case "syncRowFromInstance": {
      recordRowUpdate(state, command, commandIndex, stepBefore, stepAfter);
      break;
    }
    case "updateColumnProps": {
      recordColumnUpdate(state, command, commandIndex, stepBefore, stepAfter);
      break;
    }
    case "removeRow": {
      recordRowRemove(state, command, commandIndex, stepBefore);
      break;
    }
    default: {
      break;
    }
  }
};

const toPublicEntry = (entry: MutableEntry): AiDiffEntry => ({
  ...(entry.after === undefined ? {} : { after: entry.after }),
  ...(entry.before === undefined ? {} : { before: entry.before }),
  ...(entry.blockId === undefined ? {} : { blockId: entry.blockId }),
  ...(entry.blockType === undefined ? {} : { blockType: entry.blockType }),
  commandIndices: entry.commandIndices,
  commands: entry.commands,
  id: entry.id,
  kind: entry.kind,
  ...(entry.rowId === undefined ? {} : { rowId: entry.rowId }),
  summary: entry.summary,
  target: entry.target,
  ...(entry.textDiff === undefined ? {} : { textDiff: entry.textDiff }),
});

/**
 * Validates every Command in `commands` against a dry-run `createEditor()` and
 * computes a structured, user-reviewable `AiDiffPlan` with word-level text
 * diffs and Merge Tag tracking.
 */
export const computeDiffPlan = (
  beforeDoc: BlocksDocument,
  commands: readonly Command[],
  customBlocks?: readonly CustomBlockDefinition[]
): AiDiffPlanResult => {
  const loaded = loadBlocksDocument(beforeDoc);
  if (!loaded.ok) {
    return {
      code: "invalid-commands",
      message: `Cannot compute diff plan: ${loaded.reason}`,
      ok: false,
      reason: loaded.reason,
      retryable: false,
    };
  }

  const initialDoc = loaded.document;
  const dryRun = createEditor({
    ...(customBlocks === undefined ? {} : { customBlocks }),
    document: initialDoc,
  });
  const state: PlanBuilderState = {
    addCounter: 0,
    entriesByKey: new Map(),
    initialDoc,
    orderedEntries: [],
  };

  for (const [commandIndex, command] of commands.entries()) {
    const stepBefore = dryRun.getDocument();
    const applied = dryRun.apply(command);
    if (!applied.ok) {
      return {
        code: "invalid-commands",
        message: `Command "${command.type}" was refused: ${applied.reason}`,
        ok: false,
        reason: applied.reason,
        refusedCommand: command,
        retryable: true,
      };
    }
    const { createdId } = applied;
    recordCommandEffect(
      state,
      command,
      commandIndex,
      createdId,
      stepBefore,
      dryRun.getDocument()
    );
  }

  const previewDocument = dryRun.getDocument();
  const beforeTags = extractDocumentMergeTags(initialDoc);
  const afterTagSet = new Set(extractDocumentMergeTags(previewDocument));

  return {
    ok: true,
    plan: {
      droppedMergeTags: beforeTags.filter((tag) => !afterTagSet.has(tag)),
      entries: state.orderedEntries.map(toPublicEntry),
      preservedMergeTags: beforeTags.filter((tag) => afterTagSet.has(tag)),
      previewDocument,
    },
  };
};

const clampCommandForDocument = (
  document: BlocksDocument,
  command: Command
): Command | undefined => {
  switch (command.type) {
    case "insertRow": {
      const clamped = Math.min(command.index, document.rows.length);
      return clamped === command.index
        ? undefined
        : { ...command, index: clamped };
    }
    case "insertBlockInNewRow": {
      const clamped = Math.min(command.rowIndex, document.rows.length);
      return clamped === command.rowIndex
        ? undefined
        : { ...command, rowIndex: clamped };
    }
    case "moveBlockToNewRow": {
      const clamped = Math.min(command.rowIndex, document.rows.length);
      return clamped === command.rowIndex
        ? undefined
        : { ...command, rowIndex: clamped };
    }
    case "moveRow": {
      const maxIndex = Math.max(0, document.rows.length - 1);
      const clamped = Math.min(command.index, maxIndex);
      return clamped === command.index
        ? undefined
        : { ...command, index: clamped };
    }
    case "insertBlock": {
      const column = document.rows
        .flatMap((row) => row.columns)
        .find((candidate) => candidate.id === command.columnId);
      if (!column) {
        return undefined;
      }
      const clamped = Math.min(command.index, column.blocks.length);
      return clamped === command.index
        ? undefined
        : { ...command, index: clamped };
    }
    case "moveBlock": {
      const column = document.rows
        .flatMap((row) => row.columns)
        .find((candidate) => candidate.id === command.columnId);
      if (!column) {
        return undefined;
      }
      const location = locateBlock(document, command.blockId);
      const sameColumn = location?.columnId === command.columnId;
      const maxIndex = Math.max(0, column.blocks.length - (sameColumn ? 1 : 0));
      const clamped = Math.min(command.index, maxIndex);
      return clamped === command.index
        ? undefined
        : { ...command, index: clamped };
    }
    default: {
      return undefined;
    }
  }
};

let diffMergeKeyCounter = 0;

const orderSelectedCommands = (
  selectedEntries: readonly AiDiffEntry[]
): Command[] => {
  const ordered: { command: Command; fallback: number; order: number }[] = [];
  let fallback = 0;
  for (const entry of selectedEntries) {
    for (const [idx, command] of entry.commands.entries()) {
      const recorded = entry.commandIndices?.[idx];
      ordered.push({
        command,
        fallback,
        order:
          typeof recorded === "number" && Number.isFinite(recorded)
            ? recorded
            : Number.POSITIVE_INFINITY,
      });
      fallback += 1;
    }
  }
  ordered.sort((a, b) =>
    a.order === b.order ? a.fallback - b.fallback : a.order - b.order
  );
  return ordered.map((item) => item.command);
};

/**
 * Replays only the Commands belonging to accepted diff entries in their
 * original execution order inside a single atomic undo step (using
 * `editor.applyAll()` when available, or a shared `mergeKey` on
 * `editor.apply()`). Pre-validates against a dry-run editor (including any
 * registered `customBlocks`) so a refused partial selection leaves `editor`
 * untouched.
 */
export const applyAcceptedDiffs = (
  editor: Pick<Editor, "apply" | "getDocument"> & {
    readonly applyAll?: Editor["applyAll"];
  },
  plan: AiDiffPlan,
  acceptedIds: ReadonlySet<string> | readonly string[],
  customBlocks?: readonly CustomBlockDefinition[]
): ApplyResult => {
  const acceptedSet =
    acceptedIds instanceof Set ? acceptedIds : new Set(acceptedIds);

  const selectedEntries = plan.entries.filter((entry) =>
    acceptedSet.has(entry.id)
  );
  if (selectedEntries.length === 0) {
    return { ok: true };
  }

  const candidateCommands = orderSelectedCommands(selectedEntries);
  const dryRun = createEditor({
    ...(customBlocks === undefined ? {} : { customBlocks }),
    document: editor.getDocument(),
  });
  const resolvedCommands: Command[] = [];

  for (const command of candidateCommands) {
    let effectiveCommand = command;
    let result = dryRun.apply(effectiveCommand);

    if (!result.ok && result.code === "indexPastEnd") {
      const clamped = clampCommandForDocument(
        dryRun.getDocument(),
        effectiveCommand
      );
      if (clamped) {
        effectiveCommand = clamped;
        result = dryRun.apply(effectiveCommand);
      }
    }

    if (!result.ok) {
      if (result.code === "unchanged") {
        continue;
      }
      return result;
    }

    resolvedCommands.push(effectiveCommand);
  }

  if (resolvedCommands.length === 0) {
    return { ok: true };
  }

  if (typeof editor.applyAll === "function") {
    return editor.applyAll(resolvedCommands);
  }

  diffMergeKeyCounter += 1;
  const mergeKey = `mailquilt-ai-diff:${diffMergeKeyCounter}:${Date.now()}`;

  for (const command of resolvedCommands) {
    const result = editor.apply(command, { mergeKey });
    if (!result.ok) {
      return result;
    }
  }

  return { ok: true };
};
