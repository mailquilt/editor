import type { Block, BlocksDocument, Column, Row } from "./document.js";
import { createId } from "./document.js";
import { CONTENT_PROP_KEYS, effectiveLock } from "./dynamic.js";
import type { LockConfig } from "./dynamic.js";
import { isSameDocument } from "./is-same-document.js";
import type {
  BlockTranslationOverride,
  TranslationVariant,
} from "./translations.js";

/** Normalized protection mode of a locked Row or Block. */
export type LockedRegionMode = "content" | "design" | "all";

/** Summary entry returned by `listLockedRegions()`. */
export interface LockedRegionSummary {
  readonly kind: "row" | "block";
  readonly rowId: string;
  readonly rowIndex: number;
  readonly columnId?: string | undefined;
  readonly blockId?: string | undefined;
  readonly mode: LockedRegionMode;
  readonly lock: LockConfig;
  readonly syncedRowId?: string | undefined;
  readonly syncedRowName?: string | undefined;
}

/** Machine-readable violation codes returned by `validateLockedRegions()`. */
export type LockedRegionViolationCode =
  | "row-deleted"
  | "row-reordered"
  | "row-props-modified"
  | "column-structure-modified"
  | "column-props-modified"
  | "block-deleted"
  | "block-added"
  | "block-moved"
  | "block-reordered"
  | "block-type-changed"
  | "block-content-modified"
  | "block-design-modified"
  | "lock-modified"
  | "lock-removed"
  | "lock-escalated"
  | "translation-modified";

/** One server-side locked-region governance violation. */
export interface LockedRegionViolation {
  readonly code: LockedRegionViolationCode;
  readonly rowId: string;
  readonly columnId?: string | undefined;
  readonly blockId?: string | undefined;
  readonly locale?: string | undefined;
  readonly prop?: string | undefined;
  readonly message: string;
}

/** Discriminated result returned by `validateLockedRegions()`. */
export type ValidateLockedRegionsResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly violations: readonly LockedRegionViolation[];
    };

interface IndexedBlock {
  readonly block: Block;
  readonly blockIndex: number;
  readonly column: Column;
  readonly columnIndex: number;
  readonly row: Row;
  readonly rowIndex: number;
}

interface IndexedRow {
  readonly row: Row;
  readonly rowIndex: number;
}

interface DocumentIndex {
  readonly blocksById: Map<string, IndexedBlock>;
  readonly duplicateIds: Set<string>;
  readonly rowsById: Map<string, IndexedRow>;
}

const lockModeOf = (lock?: LockConfig): LockedRegionMode | undefined => {
  const content = Boolean(lock?.content);
  const design = Boolean(lock?.design);
  if (content && design) {
    return "all";
  }
  if (content) {
    return "content";
  }
  if (design) {
    return "design";
  }
  return undefined;
};

const hasActiveLock = (lock?: LockConfig): boolean =>
  Boolean(lock?.content || lock?.design);

const sameLock = (a?: LockConfig, b?: LockConfig): boolean =>
  Boolean(a?.content) === Boolean(b?.content) &&
  Boolean(a?.design) === Boolean(b?.design);

const indexDocument = (document: BlocksDocument): DocumentIndex => {
  const rowsById = new Map<string, IndexedRow>();
  const blocksById = new Map<string, IndexedBlock>();
  const seenIds = new Set<string>();
  const duplicateIds = new Set<string>();
  const recordId = (id: string): void => {
    if (seenIds.has(id)) {
      duplicateIds.add(id);
    } else {
      seenIds.add(id);
    }
  };
  for (const [rowIndex, row] of document.rows.entries()) {
    recordId(row.id);
    if (!rowsById.has(row.id)) {
      rowsById.set(row.id, { row, rowIndex });
    }
    for (const [columnIndex, column] of row.columns.entries()) {
      recordId(column.id);
      for (const [blockIndex, block] of column.blocks.entries()) {
        recordId(block.id);
        if (!blocksById.has(block.id)) {
          blocksById.set(block.id, {
            block,
            blockIndex,
            column,
            columnIndex,
            row,
            rowIndex,
          });
        }
      }
    }
  }
  return { blocksById, duplicateIds, rowsById };
};

const syncedFieldsOf = (
  row: Row
): Pick<LockedRegionSummary, "syncedRowId" | "syncedRowName"> => ({
  ...(row.props.syncedRowId === undefined
    ? {}
    : { syncedRowId: row.props.syncedRowId }),
  ...(row.props.syncedRowName === undefined
    ? {}
    : { syncedRowName: row.props.syncedRowName }),
});

/**
 * Lists every explicitly locked Row and Block in document order.
 *
 * Rows with `lock.content` or `lock.design` set appear as `kind: "row"`.
 * Blocks with their own explicit `block.props.lock` (`content: true` or
 * `design: true`) appear as `kind: "block"`, whether inside an unlocked or
 * locked parent Row.
 */
export const listLockedRegions = (
  document: BlocksDocument
): readonly LockedRegionSummary[] => {
  const regions: LockedRegionSummary[] = [];
  for (const [rowIndex, row] of document.rows.entries()) {
    const rowMode = lockModeOf(row.props.lock);
    const synced = syncedFieldsOf(row);
    if (rowMode !== undefined) {
      regions.push({
        kind: "row",
        lock: structuredClone(row.props.lock as LockConfig),
        mode: rowMode,
        rowId: row.id,
        rowIndex,
        ...synced,
      });
    }
    for (const column of row.columns) {
      for (const block of column.blocks) {
        const blockMode = lockModeOf(block.props.lock);
        if (blockMode !== undefined) {
          regions.push({
            blockId: block.id,
            columnId: column.id,
            kind: "block",
            lock: structuredClone(block.props.lock as LockConfig),
            mode: blockMode,
            rowId: row.id,
            rowIndex,
            ...synced,
          });
        }
      }
    }
  }
  return regions;
};

const ownProp = (object: object, key: string): unknown =>
  Object.hasOwn(object, key)
    ? (object as Record<string, unknown>)[key]
    : undefined;

const checkLockTamper = (
  violations: LockedRegionViolation[],
  storedLock: LockConfig | undefined,
  incomingLock: LockConfig | undefined,
  target: {
    readonly rowId: string;
    readonly columnId?: string | undefined;
    readonly blockId?: string | undefined;
    readonly label: string;
  }
): void => {
  if (sameLock(storedLock, incomingLock)) {
    return;
  }
  const removed = !hasActiveLock(incomingLock);
  violations.push({
    ...(target.blockId === undefined ? {} : { blockId: target.blockId }),
    code: removed ? "lock-removed" : "lock-modified",
    ...(target.columnId === undefined ? {} : { columnId: target.columnId }),
    message: removed
      ? `Lock was removed from ${target.label}`
      : `Lock configuration was modified on ${target.label}`,
    prop: "lock",
    rowId: target.rowId,
  });
};

const checkEscalatedLocks = (
  violations: LockedRegionViolation[],
  incoming: BlocksDocument,
  storedIndex: DocumentIndex | undefined
): void => {
  for (const row of incoming.rows) {
    const storedRow = storedIndex?.rowsById.get(row.id)?.row;
    if (
      (!storedRow || !hasActiveLock(storedRow.props.lock)) &&
      hasActiveLock(row.props.lock)
    ) {
      violations.push({
        code: "lock-escalated",
        message: `Row "${row.id}" cannot add a new lock without admin privileges`,
        prop: "lock",
        rowId: row.id,
      });
    }
    for (const column of row.columns) {
      for (const block of column.blocks) {
        const storedBlock = storedIndex?.blocksById.get(block.id)?.block;
        if (
          (!storedBlock || !hasActiveLock(storedBlock.props.lock)) &&
          hasActiveLock(block.props.lock)
        ) {
          violations.push({
            blockId: block.id,
            code: "lock-escalated",
            columnId: column.id,
            message: `Block "${block.id}" cannot add a new lock without admin privileges`,
            prop: "lock",
            rowId: row.id,
          });
        }
      }
    }
  }
};

const checkLockedRowPropsAndColumns = (
  violations: LockedRegionViolation[],
  storedRow: Row,
  incomingRow: Row,
  incomingIndex: DocumentIndex
): void => {
  const rowKeys = new Set([
    ...Object.keys(storedRow.props),
    ...Object.keys(incomingRow.props),
  ]);
  for (const key of rowKeys) {
    if (key === "lock") {
      continue;
    }
    if (
      !isSameDocument(
        ownProp(storedRow.props, key),
        ownProp(incomingRow.props, key)
      )
    ) {
      violations.push({
        code: "row-props-modified",
        message: `Locked Row "${storedRow.id}" property "${key}" was modified`,
        prop: key,
        rowId: storedRow.id,
      });
    }
  }

  const structureChanged =
    incomingRow.columns.length !== storedRow.columns.length ||
    storedRow.columns.some((storedCol, idx) => {
      const incomingCol = incomingRow.columns[idx];
      return (
        !incomingCol ||
        incomingCol.id !== storedCol.id ||
        incomingCol.width !== storedCol.width
      );
    });
  if (structureChanged) {
    violations.push({
      code: "column-structure-modified",
      message: `Locked Row "${storedRow.id}" column structure was modified`,
      rowId: storedRow.id,
    });
    return;
  }

  for (const [colIdx, storedCol] of storedRow.columns.entries()) {
    const incomingCol = incomingRow.columns[colIdx] as Column;
    if (!isSameDocument(storedCol.props, incomingCol.props)) {
      violations.push({
        code: "column-props-modified",
        columnId: storedCol.id,
        message: `Column "${storedCol.id}" properties in locked Row "${storedRow.id}" were modified`,
        rowId: storedRow.id,
      });
    }

    const storedBlockIds = new Set(storedCol.blocks.map((block) => block.id));
    for (const incomingBlock of incomingCol.blocks) {
      if (!storedBlockIds.has(incomingBlock.id)) {
        violations.push({
          blockId: incomingBlock.id,
          code: "block-added",
          columnId: storedCol.id,
          message: `Block "${incomingBlock.id}" cannot be added to locked Row "${storedRow.id}"`,
          rowId: storedRow.id,
        });
      }
    }

    let prevIncomingIdx = -1;
    for (const storedBlock of storedCol.blocks) {
      const located = incomingIndex.blocksById.get(storedBlock.id);
      if (
        !located ||
        located.row.id !== storedRow.id ||
        located.column.id !== storedCol.id
      ) {
        continue;
      }
      if (located.blockIndex < prevIncomingIdx) {
        violations.push({
          blockId: storedBlock.id,
          code: "block-reordered",
          columnId: storedCol.id,
          message: `Block "${storedBlock.id}" was reordered inside locked Row "${storedRow.id}"`,
          rowId: storedRow.id,
        });
      } else {
        prevIncomingIdx = located.blockIndex;
      }
    }
  }
};

const isAllowedVideoPlayReset = (
  storedBlock: Block,
  incomingBlock: Block,
  effLock: { readonly content: boolean; readonly design: boolean }
): boolean =>
  storedBlock.type === "video" &&
  incomingBlock.type === "video" &&
  !effLock.content &&
  storedBlock.props.play === "on" &&
  incomingBlock.props.play === "below" &&
  !isSameDocument(
    ownProp(storedBlock.props, "thumbnail"),
    ownProp(incomingBlock.props, "thumbnail")
  ) &&
  ownProp(incomingBlock.props, "playThumbnail") === undefined;

const checkLockedBlockContentAndDesign = (
  violations: LockedRegionViolation[],
  storedEntry: IndexedBlock,
  incomingEntry: IndexedBlock,
  effLock: { readonly content: boolean; readonly design: boolean }
): void => {
  const { block: storedBlock, column: storedCol, row: storedRow } = storedEntry;
  const { block: incomingBlock } = incomingEntry;

  if (hasActiveLock(storedBlock.props.lock)) {
    checkLockTamper(
      violations,
      storedBlock.props.lock,
      incomingBlock.props.lock,
      {
        blockId: storedBlock.id,
        columnId: storedCol.id,
        label: `Block "${storedBlock.id}"`,
        rowId: storedRow.id,
      }
    );
  }

  if (incomingBlock.type !== storedBlock.type) {
    violations.push({
      blockId: storedBlock.id,
      code: "block-type-changed",
      columnId: storedCol.id,
      message: `Locked Block "${storedBlock.id}" type changed from "${storedBlock.type}" to "${incomingBlock.type}"`,
      rowId: storedRow.id,
    });
    return;
  }

  const propKeys = new Set([
    ...Object.keys(storedBlock.props),
    ...Object.keys(incomingBlock.props),
  ]);
  for (const key of propKeys) {
    if (key === "lock") {
      continue;
    }
    if (
      isSameDocument(
        ownProp(storedBlock.props, key),
        ownProp(incomingBlock.props, key)
      )
    ) {
      continue;
    }
    const isContent = CONTENT_PROP_KEYS.has(key);
    if (isContent && effLock.content) {
      violations.push({
        blockId: storedBlock.id,
        code: "block-content-modified",
        columnId: storedCol.id,
        message: `Content-locked Block "${storedBlock.id}" property "${key}" was modified`,
        prop: key,
        rowId: storedRow.id,
      });
    } else if (!isContent && effLock.design) {
      if (
        key === "play" &&
        isAllowedVideoPlayReset(storedBlock, incomingBlock, effLock)
      ) {
        continue;
      }
      violations.push({
        blockId: storedBlock.id,
        code: "block-design-modified",
        columnId: storedCol.id,
        message: `Design-locked Block "${storedBlock.id}" property "${key}" was modified`,
        prop: key,
        rowId: storedRow.id,
      });
    }
  }
};

const getBlockOverride = (
  translations: Record<string, TranslationVariant> | undefined,
  locale: string,
  blockId: string
): BlockTranslationOverride | undefined => {
  if (!translations || !Object.hasOwn(translations, locale)) {
    return undefined;
  }
  const blocks = translations[locale]?.blocks;
  if (!blocks || !Object.hasOwn(blocks, blockId)) {
    return undefined;
  }
  return blocks[blockId];
};

const checkLockedTranslations = (
  violations: LockedRegionViolation[],
  stored: BlocksDocument,
  incoming: BlocksDocument
): void => {
  const locales = new Set([
    ...Object.keys(stored.translations ?? {}),
    ...Object.keys(incoming.translations ?? {}),
  ]);
  if (locales.size === 0) {
    return;
  }
  for (const row of stored.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        const effLock = effectiveLock(row.props.lock, block.props.lock);
        if (!effLock.content) {
          continue;
        }
        for (const locale of locales) {
          const prevOverride = getBlockOverride(
            stored.translations,
            locale,
            block.id
          );
          const nextOverride = getBlockOverride(
            incoming.translations,
            locale,
            block.id
          );
          if (!isSameDocument(prevOverride, nextOverride)) {
            violations.push({
              blockId: block.id,
              code: "translation-modified",
              columnId: column.id,
              locale,
              message: `Translation override for content-locked Block "${block.id}" in locale "${locale}" was modified`,
              rowId: row.id,
            });
          }
        }
      }
    }
  }
};

const validateStoredRowBlocks = (
  violations: LockedRegionViolation[],
  storedRow: Row,
  storedCol: Column,
  rowLocked: boolean,
  storedIndex: DocumentIndex,
  incomingIndex: DocumentIndex
): void => {
  let prevLockedBlockIncomingIdx = -1;
  for (const storedBlock of storedCol.blocks) {
    const effLock = effectiveLock(storedRow.props.lock, storedBlock.props.lock);
    if (!effLock.content && !effLock.design) {
      continue;
    }
    if (incomingIndex.duplicateIds.has(storedBlock.id)) {
      violations.push({
        blockId: storedBlock.id,
        code: "block-added",
        columnId: storedCol.id,
        message: `Locked Block "${storedBlock.id}" ID is duplicated`,
        rowId: storedRow.id,
      });
    }
    const storedEntry = storedIndex.blocksById.get(
      storedBlock.id
    ) as IndexedBlock;
    const incomingEntry = incomingIndex.blocksById.get(storedBlock.id);
    if (!incomingEntry) {
      if (!rowLocked || incomingIndex.rowsById.has(storedRow.id)) {
        violations.push({
          blockId: storedBlock.id,
          code: "block-deleted",
          columnId: storedCol.id,
          message: `Locked Block "${storedBlock.id}" was deleted`,
          rowId: storedRow.id,
        });
      }
      continue;
    }
    const sameParent =
      incomingEntry.row.id === storedRow.id &&
      incomingEntry.column.id === storedCol.id;
    if (!sameParent) {
      violations.push({
        blockId: storedBlock.id,
        code: "block-moved",
        columnId: storedCol.id,
        message: `Locked Block "${storedBlock.id}" was moved from Row "${storedRow.id}", Column "${storedCol.id}"`,
        rowId: storedRow.id,
      });
    } else if (!rowLocked) {
      if (incomingEntry.blockIndex < prevLockedBlockIncomingIdx) {
        violations.push({
          blockId: storedBlock.id,
          code: "block-reordered",
          columnId: storedCol.id,
          message: `Locked Block "${storedBlock.id}" was reordered relative to other locked Blocks in Column "${storedCol.id}"`,
          rowId: storedRow.id,
        });
      } else {
        prevLockedBlockIncomingIdx = incomingEntry.blockIndex;
      }
    }
    checkLockedBlockContentAndDesign(
      violations,
      storedEntry,
      incomingEntry,
      effLock
    );
  }
};

const validateStoredRowColumns = (
  violations: LockedRegionViolation[],
  storedRow: Row,
  rowLocked: boolean,
  incomingRowEntry: IndexedRow | undefined,
  storedIndex: DocumentIndex,
  incomingIndex: DocumentIndex
): void => {
  let prevLockedColIncomingIdx = -1;
  for (const storedCol of storedRow.columns) {
    const colHasLockedBlock = storedCol.blocks.some((block) =>
      hasActiveLock(block.props.lock)
    );
    if (
      (rowLocked || colHasLockedBlock) &&
      incomingIndex.duplicateIds.has(storedCol.id)
    ) {
      violations.push({
        code: "column-structure-modified",
        columnId: storedCol.id,
        message: `Protected Column "${storedCol.id}" ID is duplicated`,
        rowId: storedRow.id,
      });
    }
    if (!rowLocked && colHasLockedBlock && incomingRowEntry) {
      const incomingColIdx = incomingRowEntry.row.columns.findIndex(
        (col) => col.id === storedCol.id
      );
      if (incomingColIdx !== -1) {
        if (incomingColIdx < prevLockedColIncomingIdx) {
          violations.push({
            code: "column-structure-modified",
            columnId: storedCol.id,
            message: `Column "${storedCol.id}" holding locked Blocks in Row "${storedRow.id}" was reordered relative to other protected Columns`,
            rowId: storedRow.id,
          });
        } else {
          prevLockedColIncomingIdx = incomingColIdx;
        }
      }
    }
    validateStoredRowBlocks(
      violations,
      storedRow,
      storedCol,
      rowLocked,
      storedIndex,
      incomingIndex
    );
  }
};

/**
 * Validates that `incoming` preserves every locked Row, locked Block, lock
 * configuration, relative ordering, and content-locked translation override
 * from `stored`, and rejects new lock escalations on unlocked items.
 */
export const validateLockedRegions = (
  stored: BlocksDocument | null | undefined,
  incoming: BlocksDocument
): ValidateLockedRegionsResult => {
  const violations: LockedRegionViolation[] = [];
  if (stored === null || stored === undefined) {
    checkEscalatedLocks(violations, incoming, undefined);
    return violations.length === 0 ? { ok: true } : { ok: false, violations };
  }

  const storedIndex = indexDocument(stored);
  const incomingIndex = indexDocument(incoming);

  checkEscalatedLocks(violations, incoming, storedIndex);

  let prevLockedRowIncomingIdx = -1;
  for (const storedRow of stored.rows) {
    const rowLocked = hasActiveLock(storedRow.props.lock);
    const rowHasLockedChild =
      !rowLocked &&
      storedRow.columns.some((col) =>
        col.blocks.some((block) => hasActiveLock(block.props.lock))
      );
    const incomingRowEntry = incomingIndex.rowsById.get(storedRow.id);
    if (
      (rowLocked || rowHasLockedChild) &&
      incomingIndex.duplicateIds.has(storedRow.id)
    ) {
      violations.push({
        code: "row-props-modified",
        message: `Protected Row "${storedRow.id}" ID is duplicated`,
        rowId: storedRow.id,
      });
    }
    if (rowLocked) {
      if (incomingRowEntry) {
        if (incomingRowEntry.rowIndex < prevLockedRowIncomingIdx) {
          violations.push({
            code: "row-reordered",
            message: `Locked Row "${storedRow.id}" was reordered relative to other locked Rows`,
            rowId: storedRow.id,
          });
        } else {
          prevLockedRowIncomingIdx = incomingRowEntry.rowIndex;
        }
        checkLockTamper(
          violations,
          storedRow.props.lock,
          incomingRowEntry.row.props.lock,
          {
            label: `Row "${storedRow.id}"`,
            rowId: storedRow.id,
          }
        );
        checkLockedRowPropsAndColumns(
          violations,
          storedRow,
          incomingRowEntry.row,
          incomingIndex
        );
      } else {
        violations.push({
          code: "row-deleted",
          message: `Locked Row "${storedRow.id}" was deleted`,
          rowId: storedRow.id,
        });
      }
    }

    validateStoredRowColumns(
      violations,
      storedRow,
      rowLocked,
      incomingRowEntry,
      storedIndex,
      incomingIndex
    );
  }

  checkLockedTranslations(violations, stored, incoming);

  return violations.length === 0 ? { ok: true } : { ok: false, violations };
};

const uniqueId = (usedIds: Set<string>): string => {
  let candidate = createId();
  while (usedIds.has(candidate)) {
    candidate = createId();
  }
  usedIds.add(candidate);
  return candidate;
};

const stripActiveLockProp = <Props extends { lock?: LockConfig }>(
  props: Props,
  storedProps?: Props
): Props => {
  const next = structuredClone(props);
  if (hasActiveLock(next.lock)) {
    if (storedProps && Object.hasOwn(storedProps, "lock")) {
      next.lock = structuredClone(storedProps.lock);
    } else {
      delete next.lock;
    }
  }
  return next;
};

const mergeLockedBlock = (
  storedBlock: Block,
  incomingBlock: Block | undefined,
  effLock: { readonly content: boolean; readonly design: boolean }
): Block => {
  if (!incomingBlock || incomingBlock.type !== storedBlock.type) {
    return structuredClone(storedBlock);
  }
  if (effLock.content && effLock.design) {
    return structuredClone(storedBlock);
  }
  const merged = new Map<string, unknown>(
    Object.entries(structuredClone(storedBlock.props))
  );
  const allKeys = new Set([
    ...Object.keys(storedBlock.props),
    ...Object.keys(incomingBlock.props),
  ]);
  for (const key of allKeys) {
    if (key === "lock") {
      continue;
    }
    const allowed = CONTENT_PROP_KEYS.has(key)
      ? !effLock.content
      : !effLock.design ||
        (key === "play" &&
          isAllowedVideoPlayReset(storedBlock, incomingBlock, effLock));
    if (!allowed) {
      continue;
    }
    const incomingVal = ownProp(incomingBlock.props, key);
    if (incomingVal === undefined) {
      merged.delete(key);
    } else {
      merged.set(key, structuredClone(incomingVal));
    }
  }
  return {
    id: storedBlock.id,
    props: Object.fromEntries(merged),
    type: storedBlock.type,
  } as Block;
};

const restoreLockedRow = (
  storedRow: Row,
  incomingIndex: DocumentIndex
): Row => ({
  columns: storedRow.columns.map((storedCol) => ({
    blocks: storedCol.blocks.map((storedBlock) => {
      const effLock = effectiveLock(
        storedRow.props.lock,
        storedBlock.props.lock
      );
      const incomingBlock = incomingIndex.blocksById.get(storedBlock.id)?.block;
      return mergeLockedBlock(storedBlock, incomingBlock, effLock);
    }),
    id: storedCol.id,
    props: structuredClone(storedCol.props),
    width: storedCol.width,
  })),
  id: storedRow.id,
  props: structuredClone(storedRow.props),
});

const sanitizeUnlockedBlocks = (
  blocks: readonly Block[],
  allProtectedBlockIds: Set<string>,
  usedIds: Set<string>
): Block[] => {
  const result: Block[] = [];
  for (const block of blocks) {
    if (allProtectedBlockIds.has(block.id)) {
      continue;
    }
    const nextBlock = structuredClone(block);
    nextBlock.props = stripActiveLockProp(nextBlock.props);
    if (usedIds.has(nextBlock.id)) {
      nextBlock.id = uniqueId(usedIds);
    } else {
      usedIds.add(nextBlock.id);
    }
    result.push(nextBlock);
  }
  return result;
};

const restoreEmptyLockedColumn = (
  storedCol: Column,
  incomingCol: Column | undefined,
  allProtectedBlockIds: Set<string>,
  usedIds: Set<string>,
  useStoredWidth: boolean
): Column => {
  if (!incomingCol) {
    const colId = usedIds.has(storedCol.id) ? uniqueId(usedIds) : storedCol.id;
    usedIds.add(colId);
    return {
      blocks: [],
      id: colId,
      props: structuredClone(storedCol.props),
      width: storedCol.width,
    };
  }
  const colId = usedIds.has(incomingCol.id)
    ? uniqueId(usedIds)
    : incomingCol.id;
  usedIds.add(colId);
  return {
    blocks: sanitizeUnlockedBlocks(
      incomingCol.blocks,
      allProtectedBlockIds,
      usedIds
    ),
    id: colId,
    props: structuredClone(incomingCol.props),
    width: useStoredWidth ? storedCol.width : incomingCol.width,
  };
};

type BlockSlot =
  | { readonly kind: "locked"; readonly blockId?: string }
  | { readonly kind: "unlocked"; readonly block: Block };

const buildBlockSlots = (
  incomingBlocks: readonly Block[],
  storedLockedById: Map<string, Block>,
  allProtectedBlockIds: Set<string>,
  usedIds: Set<string>
): { readonly presentIds: Set<string>; readonly slots: BlockSlot[] } => {
  const presentIds = new Set<string>();
  const slots: BlockSlot[] = [];
  for (const block of incomingBlocks) {
    if (storedLockedById.has(block.id)) {
      if (!presentIds.has(block.id)) {
        presentIds.add(block.id);
        slots.push({ kind: "locked" });
      }
      continue;
    }
    const [sanitized] = sanitizeUnlockedBlocks(
      [block],
      allProtectedBlockIds,
      usedIds
    );
    if (sanitized) {
      slots.push({ block: sanitized, kind: "unlocked" });
    }
  }
  return { presentIds, slots };
};

const placeOrderedSlots = <
  Slot extends { readonly kind: "locked" | "unlocked" },
>(
  slots: Slot[],
  storedOrder: readonly string[],
  storedIdxById: Map<string, number>,
  presentIds: Set<string>,
  getId: (slot: Slot) => string | undefined,
  makeLockedSlot: (id: string) => Slot
): void => {
  const presentOrder = storedOrder.filter((id) => presentIds.has(id));
  let presentCursor = 0;
  for (let i = 0; i < slots.length; i += 1) {
    if (slots[i]?.kind === "locked") {
      slots[i] = makeLockedSlot(presentOrder[presentCursor] as string);
      presentCursor += 1;
    }
  }

  const placedIndexOf = (id: string): number =>
    slots.findIndex((slot) => getId(slot) === id);

  let prevPlacedPos = -1;
  for (const [orderIdx, id] of storedOrder.entries()) {
    const existingPos = placedIndexOf(id);
    if (existingPos !== -1) {
      prevPlacedPos = existingPos;
      continue;
    }
    let nextPlacedPos = slots.length;
    for (let j = orderIdx + 1; j < storedOrder.length; j += 1) {
      const pos = placedIndexOf(storedOrder[j] as string);
      if (pos !== -1) {
        nextPlacedPos = pos;
        break;
      }
    }
    const desiredIdx = storedIdxById.get(id) ?? 0;
    const insertAt = Math.max(
      prevPlacedPos + 1,
      Math.min(desiredIdx, nextPlacedPos)
    );
    slots.splice(insertAt, 0, makeLockedSlot(id));
    prevPlacedPos = insertAt;
  }
};

const restoreColumnWithLockedBlocks = (
  storedCol: Column,
  incomingCol: Column | undefined,
  incomingIndex: DocumentIndex,
  allProtectedBlockIds: Set<string>,
  usedIds: Set<string>,
  options: {
    readonly canKeepIncomingBlocks: boolean;
    readonly useStoredWidth: boolean;
  }
): Column => {
  const lockedStoredBlocks = storedCol.blocks.filter((block) =>
    hasActiveLock(block.props.lock)
  );
  if (lockedStoredBlocks.length === 0) {
    return restoreEmptyLockedColumn(
      storedCol,
      incomingCol,
      allProtectedBlockIds,
      usedIds,
      options.useStoredWidth
    );
  }

  const storedLockedById = new Map(
    lockedStoredBlocks.map((block) => [block.id, block])
  );
  if (!options.canKeepIncomingBlocks || !incomingCol) {
    return {
      blocks: lockedStoredBlocks.map((storedBlock) =>
        mergeLockedBlock(
          storedBlock,
          incomingIndex.blocksById.get(storedBlock.id)?.block,
          effectiveLock(undefined, storedBlock.props.lock)
        )
      ),
      id: storedCol.id,
      props: structuredClone(incomingCol?.props ?? storedCol.props),
      width: options.useStoredWidth
        ? storedCol.width
        : (incomingCol?.width ?? storedCol.width),
    };
  }

  const storedLockedOrder = lockedStoredBlocks.map((block) => block.id);
  const storedLockedIdxById = new Map(
    storedCol.blocks.map((block, idx) => [block.id, idx])
  );
  const { presentIds, slots } = buildBlockSlots(
    incomingCol.blocks,
    storedLockedById,
    allProtectedBlockIds,
    usedIds
  );

  placeOrderedSlots(
    slots,
    storedLockedOrder,
    storedLockedIdxById,
    presentIds,
    (slot) => (slot.kind === "locked" ? slot.blockId : undefined),
    (blockId) => ({ blockId, kind: "locked" })
  );

  const blocks = slots.map((slot) => {
    if (slot.kind === "unlocked") {
      return slot.block;
    }
    const storedBlock = storedLockedById.get(slot.blockId as string) as Block;
    return mergeLockedBlock(
      storedBlock,
      incomingIndex.blocksById.get(storedBlock.id)?.block,
      effectiveLock(undefined, storedBlock.props.lock)
    );
  });

  return {
    blocks,
    id: storedCol.id,
    props: structuredClone(incomingCol.props),
    width: options.useStoredWidth ? storedCol.width : incomingCol.width,
  };
};

const restoreUnlockedParentRow = (
  storedRow: Row,
  incomingRow: Row | undefined,
  incomingIndex: DocumentIndex,
  allProtectedBlockIds: Set<string>,
  usedIds: Set<string>
): Row => {
  if (!incomingRow) {
    return {
      columns: storedRow.columns.map((storedCol) => {
        const hasLockedBlock = storedCol.blocks.some((block) =>
          hasActiveLock(block.props.lock)
        );
        const colId =
          !hasLockedBlock && usedIds.has(storedCol.id)
            ? uniqueId(usedIds)
            : storedCol.id;
        usedIds.add(colId);
        return {
          blocks: storedCol.blocks
            .filter((block) => hasActiveLock(block.props.lock))
            .map((storedBlock) => {
              const incomingBlock = incomingIndex.blocksById.get(
                storedBlock.id
              )?.block;
              return mergeLockedBlock(
                storedBlock,
                incomingBlock,
                effectiveLock(undefined, storedBlock.props.lock)
              );
            }),
          id: colId,
          props: structuredClone(storedCol.props),
          width: storedCol.width,
        };
      }),
      id: storedRow.id,
      props: stripActiveLockProp(storedRow.props),
    };
  }

  const storedLockedColIds = storedRow.columns
    .filter((col) =>
      col.blocks.some((block) => hasActiveLock(block.props.lock))
    )
    .map((col) => col.id);
  const incomingColsById = new Map<string, Column>();
  for (const col of incomingRow.columns) {
    if (!incomingColsById.has(col.id)) {
      incomingColsById.set(col.id, col);
    }
  }
  const allLockedColsPresent = storedLockedColIds.every((colId) =>
    incomingColsById.has(colId)
  );

  if (!allLockedColsPresent) {
    // Column layout removed a column holding locked blocks: restore stored
    // column layout and widths so every locked block returns to its exact
    // columnId and column widths still sum to 100.
    return {
      columns: storedRow.columns.map((storedCol) => {
        const incomingCol = incomingColsById.get(storedCol.id);
        return restoreColumnWithLockedBlocks(
          storedCol,
          incomingCol,
          incomingIndex,
          allProtectedBlockIds,
          usedIds,
          {
            canKeepIncomingBlocks: Boolean(incomingCol),
            useStoredWidth: true,
          }
        );
      }),
      id: storedRow.id,
      props: stripActiveLockProp(incomingRow.props, storedRow.props),
    };
  }

  const storedLockedColById = new Map(
    storedRow.columns
      .filter((col) =>
        col.blocks.some((block) => hasActiveLock(block.props.lock))
      )
      .map((col) => [col.id, col])
  );
  const seenLockedColIds = new Set<string>();
  const lockedSlotIndices: number[] = [];
  for (const [idx, incomingCol] of incomingRow.columns.entries()) {
    if (
      storedLockedColById.has(incomingCol.id) &&
      !seenLockedColIds.has(incomingCol.id)
    ) {
      seenLockedColIds.add(incomingCol.id);
      lockedSlotIndices.push(idx);
    }
  }
  const assignedLockedColIdByIdx = new Map<number, string>();
  for (const [cursor, slotIdx] of lockedSlotIndices.entries()) {
    const colId = storedLockedColIds[cursor];
    if (colId !== undefined) {
      assignedLockedColIdByIdx.set(slotIdx, colId);
    }
  }

  return {
    columns: incomingRow.columns.map((incomingCol, idx) => {
      const assignedLockedColId = assignedLockedColIdByIdx.get(idx);
      if (assignedLockedColId !== undefined) {
        const storedLockedCol = storedLockedColById.get(
          assignedLockedColId
        ) as Column;
        const matchedIncomingCol = incomingColsById.get(
          assignedLockedColId
        ) as Column;
        return restoreColumnWithLockedBlocks(
          storedLockedCol,
          matchedIncomingCol,
          incomingIndex,
          allProtectedBlockIds,
          usedIds,
          {
            canKeepIncomingBlocks: true,
            useStoredWidth: false,
          }
        );
      }
      const colId = usedIds.has(incomingCol.id)
        ? uniqueId(usedIds)
        : incomingCol.id;
      usedIds.add(colId);
      const blocks: Block[] = [];
      for (const block of incomingCol.blocks) {
        if (allProtectedBlockIds.has(block.id)) {
          continue;
        }
        const nextBlock = structuredClone(block);
        nextBlock.props = stripActiveLockProp(nextBlock.props);
        if (usedIds.has(nextBlock.id)) {
          nextBlock.id = uniqueId(usedIds);
        } else {
          usedIds.add(nextBlock.id);
        }
        blocks.push(nextBlock);
      }
      return {
        blocks,
        id: colId,
        props: structuredClone(incomingCol.props),
        width: incomingCol.width,
      };
    }),
    id: storedRow.id,
    props: stripActiveLockProp(incomingRow.props, storedRow.props),
  };
};

const restorePlainUnlockedRow = (
  incomingRow: Row,
  allProtectedBlockIds: Set<string>,
  usedIds: Set<string>
): Row => {
  const rowId = usedIds.has(incomingRow.id)
    ? uniqueId(usedIds)
    : incomingRow.id;
  usedIds.add(rowId);
  return {
    columns: incomingRow.columns.map((col) => {
      const colId = usedIds.has(col.id) ? uniqueId(usedIds) : col.id;
      usedIds.add(colId);
      const blocks: Block[] = [];
      for (const block of col.blocks) {
        if (allProtectedBlockIds.has(block.id)) {
          continue;
        }
        const nextBlock = structuredClone(block);
        nextBlock.props = stripActiveLockProp(nextBlock.props);
        if (usedIds.has(nextBlock.id)) {
          nextBlock.id = uniqueId(usedIds);
        } else {
          usedIds.add(nextBlock.id);
        }
        blocks.push(nextBlock);
      }
      return {
        blocks,
        id: colId,
        props: structuredClone(col.props),
        width: col.width,
      };
    }),
    id: rowId,
    props: stripActiveLockProp(incomingRow.props),
  };
};

const collectContentLockedBlockIds = (
  document: BlocksDocument
): Set<string> => {
  const ids = new Set<string>();
  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (effectiveLock(row.props.lock, block.props.lock).content) {
          ids.add(block.id);
        }
      }
    }
  }
  return ids;
};

const restoreLocaleVariant = (
  locale: string,
  stored: BlocksDocument,
  incoming: BlocksDocument,
  contentLockedBlockIds: Set<string>
): TranslationVariant | undefined => {
  const incomingHasLocale = Boolean(
    incoming.translations && Object.hasOwn(incoming.translations, locale)
  );
  const incomingVariant = incomingHasLocale
    ? incoming.translations?.[locale]
    : undefined;
  const storedVariant =
    stored.translations && Object.hasOwn(stored.translations, locale)
      ? stored.translations[locale]
      : undefined;

  const nextBlocks = new Map<string, BlockTranslationOverride>(
    Object.entries(structuredClone(incomingVariant?.blocks ?? {}))
  );
  let restoredAnyLockedOverride = false;
  let strippedLockedOverride = false;
  for (const blockId of contentLockedBlockIds) {
    const storedOverride = getBlockOverride(
      stored.translations,
      locale,
      blockId
    );
    if (storedOverride === undefined) {
      if (nextBlocks.delete(blockId)) {
        strippedLockedOverride = true;
      }
    } else {
      nextBlocks.set(blockId, structuredClone(storedOverride));
      restoredAnyLockedOverride = true;
    }
  }

  if (!incomingHasLocale && !restoredAnyLockedOverride) {
    return undefined;
  }

  const variantEntries = new Map<string, unknown>(
    Object.entries(structuredClone(incomingVariant ?? {}))
  );
  if (nextBlocks.size > 0) {
    variantEntries.set("blocks", Object.fromEntries(nextBlocks));
  } else {
    variantEntries.delete("blocks");
  }

  if (variantEntries.size === 0 && !storedVariant && strippedLockedOverride) {
    return undefined;
  }
  return Object.fromEntries(variantEntries) as TranslationVariant;
};

const restoreTranslations = (
  stored: BlocksDocument,
  incoming: BlocksDocument
): Record<string, TranslationVariant> | undefined => {
  const contentLockedBlockIds = collectContentLockedBlockIds(stored);
  const locales = new Set([
    ...Object.keys(stored.translations ?? {}),
    ...Object.keys(incoming.translations ?? {}),
  ]);
  if (locales.size === 0) {
    return undefined;
  }

  const nextTranslations = new Map<string, TranslationVariant>();
  for (const locale of locales) {
    const variant = restoreLocaleVariant(
      locale,
      stored,
      incoming,
      contentLockedBlockIds
    );
    if (variant) {
      nextTranslations.set(locale, variant);
    }
  }

  return nextTranslations.size > 0
    ? Object.fromEntries(nextTranslations)
    : undefined;
};

interface ProtectedState {
  readonly allProtectedBlockIds: Set<string>;
  readonly lockedRowOrder: string[];
  readonly lockedRowsById: Map<string, Row>;
  readonly lockedRowStoredIdx: Map<string, number>;
  readonly reservedIds: Set<string>;
  readonly unlockedParentRowsById: Map<string, Row>;
  readonly unlockedParentStoredIdx: Map<string, number>;
}

const collectProtectedState = (stored: BlocksDocument): ProtectedState => {
  const lockedRowsById = new Map<string, Row>();
  const lockedRowOrder: string[] = [];
  const lockedRowStoredIdx = new Map<string, number>();
  const unlockedParentRowsById = new Map<string, Row>();
  const unlockedParentStoredIdx = new Map<string, number>();
  const allProtectedBlockIds = new Set<string>();
  const reservedIds = new Set<string>();

  for (const [rowIndex, row] of stored.rows.entries()) {
    if (hasActiveLock(row.props.lock)) {
      lockedRowsById.set(row.id, row);
      lockedRowOrder.push(row.id);
      lockedRowStoredIdx.set(row.id, rowIndex);
      reservedIds.add(row.id);
      for (const col of row.columns) {
        reservedIds.add(col.id);
        for (const block of col.blocks) {
          reservedIds.add(block.id);
          allProtectedBlockIds.add(block.id);
        }
      }
      continue;
    }
    const hasLockedChild = row.columns.some((col) =>
      col.blocks.some((block) => hasActiveLock(block.props.lock))
    );
    if (!hasLockedChild) {
      continue;
    }
    unlockedParentRowsById.set(row.id, row);
    unlockedParentStoredIdx.set(row.id, rowIndex);
    reservedIds.add(row.id);
    for (const col of row.columns) {
      if (col.blocks.some((block) => hasActiveLock(block.props.lock))) {
        reservedIds.add(col.id);
      }
      for (const block of col.blocks) {
        if (hasActiveLock(block.props.lock)) {
          reservedIds.add(block.id);
          allProtectedBlockIds.add(block.id);
        }
      }
    }
  }

  return {
    allProtectedBlockIds,
    lockedRowOrder,
    lockedRowsById,
    lockedRowStoredIdx,
    reservedIds,
    unlockedParentRowsById,
    unlockedParentStoredIdx,
  };
};

type RowSlot =
  | { readonly kind: "locked"; readonly rowId?: string }
  | { readonly kind: "unlocked"; readonly row: Row };

const buildRowSlots = (
  incoming: BlocksDocument,
  incomingIndex: DocumentIndex,
  state: ProtectedState,
  usedIds: Set<string>
): {
  readonly presentLockedIds: Set<string>;
  readonly seenUnlockedParents: Set<string>;
  readonly slots: RowSlot[];
} => {
  const presentLockedIds = new Set<string>();
  const seenUnlockedParents = new Set<string>();
  const slots: RowSlot[] = [];

  for (const row of incoming.rows) {
    if (state.lockedRowsById.has(row.id)) {
      if (!presentLockedIds.has(row.id)) {
        presentLockedIds.add(row.id);
        slots.push({ kind: "locked" });
      }
      continue;
    }
    const storedParent = state.unlockedParentRowsById.get(row.id);
    if (storedParent && !seenUnlockedParents.has(row.id)) {
      seenUnlockedParents.add(row.id);
      slots.push({
        kind: "unlocked",
        row: restoreUnlockedParentRow(
          storedParent,
          row,
          incomingIndex,
          state.allProtectedBlockIds,
          usedIds
        ),
      });
      continue;
    }
    slots.push({
      kind: "unlocked",
      row: restorePlainUnlockedRow(row, state.allProtectedBlockIds, usedIds),
    });
  }

  return { presentLockedIds, seenUnlockedParents, slots };
};

/**
 * Restores all locked Rows, locked Blocks, lock configs, relative ordering, and
 * content-locked translation overrides from `stored` while preserving unlocked
 * edits from `incoming` (including allowed content edits under `design`-only
 * locks and allowed design edits under `content`-only locks) and stripping any
 * unauthorized lock escalations.
 *
 * Pure function: never mutates `stored` or `incoming`.
 */
export const restoreLockedRegions = (
  stored: BlocksDocument | null | undefined,
  incoming: BlocksDocument
): BlocksDocument => {
  if (stored === null || stored === undefined) {
    const next = structuredClone(incoming);
    for (const row of next.rows) {
      row.props = stripActiveLockProp(row.props);
      for (const column of row.columns) {
        for (const block of column.blocks) {
          block.props = stripActiveLockProp(block.props);
        }
      }
    }
    return next;
  }

  const incomingIndex = indexDocument(incoming);
  const state = collectProtectedState(stored);
  const usedIds = new Set<string>(state.reservedIds);
  const { presentLockedIds, seenUnlockedParents, slots } = buildRowSlots(
    incoming,
    incomingIndex,
    state,
    usedIds
  );

  placeOrderedSlots(
    slots,
    state.lockedRowOrder,
    state.lockedRowStoredIdx,
    presentLockedIds,
    (slot) => (slot.kind === "locked" ? slot.rowId : undefined),
    (rowId) => ({ kind: "locked", rowId })
  );

  const rows: Row[] = slots.map((slot) =>
    slot.kind === "unlocked"
      ? slot.row
      : restoreLockedRow(
          state.lockedRowsById.get(slot.rowId as string) as Row,
          incomingIndex
        )
  );

  for (const [parentId, storedParent] of state.unlockedParentRowsById) {
    if (seenUnlockedParents.has(parentId)) {
      continue;
    }
    const desiredIdx = Math.min(
      state.unlockedParentStoredIdx.get(parentId) ?? rows.length,
      rows.length
    );
    rows.splice(
      desiredIdx,
      0,
      restoreUnlockedParentRow(
        storedParent,
        undefined,
        incomingIndex,
        state.allProtectedBlockIds,
        usedIds
      )
    );
  }

  const nextTranslations = restoreTranslations(stored, incoming);
  return {
    kind: "blocks",
    rows,
    settings: structuredClone(incoming.settings),
    ...(nextTranslations === undefined
      ? {}
      : { translations: nextTranslations }),
    version: incoming.version,
  };
};
