import {
  loadOperations,
  validateBlockPropsForDocument,
} from "./collaboration.js";
import type {
  ApplyRemoteResult,
  ChangeMeta,
  ChangeOrigin,
} from "./collaboration.js";
import type { Command } from "./command-schema.js";
import { planCommand } from "./commands.js";
import type { RefusalCode } from "./commands.js";
import type { CustomBlockDefinition } from "./custom-blocks.js";
import type { BlocksDocument } from "./document.js";
import { MailquiltError } from "./errors.js";
import { isSameDocument } from "./is-same-document.js";
import { loadBlocksDocument } from "./load-document.js";
import type { LoadBlocksResult } from "./load-document.js";
import { applyOperation, reverseOperation } from "./operations.js";
import type { Operation, SetPropsOperation } from "./operations.js";

/** Discriminated result returned by `Editor.apply()` and `Editor.applyAll()`. */
export type ApplyResult =
  | {
      ok: true;
      /**
       * The new Block's ID from `insertBlock` and `insertBlockInNewRow`, or the
       * new Row's from `insertRow`. Other Commands, including
       * `moveBlockToNewRow`, have none.
       */
      createdId?: string;
    }
  | {
      ok: false;
      /** What kind of refusal this is, for code to match on. */
      code: RefusalCode;
      /** Why, in English, for developers (use `code` to show your own message to users). */
      reason: string;
    };

/** Optional execution flags for `Editor.apply()` and `Editor.applyAll()`. */
export interface ApplyOptions {
  /**
   * Joins this Command to the undo step made by the last accepted Command
   * with the same key. A refused Command in between doesn't end the step,
   * while undo and redo do, so a step can't be joined after either. Property
   * changes that end where they started leave no step, and the next Command
   * with the key starts a new one. That holds when changes to several things
   * take turns, too.
   */
  mergeKey?: string;
  /**
   * Allows modifying or unlocking locked Rows and Blocks when the host grants
   * unlock/admin privileges. Defaults to `false`.
   */
  bypassLocks?: boolean;
}

/**
 * Headless Format `v7` `BlocksDocument` editor returned by `createEditor()`.
 * Validates every Command, records Operations, and maintains undo/redo history.
 */
export interface Editor {
  /**
   * Validates and executes a `Command`, recording one undo step on success
   * (or coalescing into the open step when `options.mergeKey` matches).
   * Returns `{ ok: false, code, reason }` without mutating the email if refused.
   */
  apply: (command: Command, options?: ApplyOptions) => ApplyResult;
  /**
   * Validates and applies multiple `Command`s atomically as a single undo step.
   * If any Command is refused, rolls back the entire batch and returns that
   * refusal without mutating the email or notifying subscribers.
   */
  applyAll: (
    commands: readonly Command[],
    options?: Pick<ApplyOptions, "bypassLocks">
  ) => ApplyResult;
  /**
   * Validates and applies a batch of remote `Operation`s atomically without
   * adding them to the local undo stack or clearing local redo.
   */
  applyRemote: (operations: readonly Operation[]) => ApplyRemoteResult;
  /** Undoes the last local step. Returns `false` when there is nothing to undo. */
  undo: () => boolean;
  /** Redoes the last undone step. Returns `false` when there is nothing to redo. */
  redo: () => boolean;
  /** Whether there is a step to undo. */
  canUndo: () => boolean;
  /** Whether there is a step to redo. */
  canRedo: () => boolean;
  /** Returns the current immutable Format `v7` `BlocksDocument` snapshot. */
  getDocument: () => BlocksDocument;
  /**
   * Calls `listener` with the Operations of each change, including remote
   * changes, undo and redo, along with `meta.origin`. Returns a function that
   * ends the subscription.
   */
  subscribe: (
    listener: (operations: Operation[], meta: ChangeMeta) => void
  ) => () => void;
}

/** Alias retained for internal Mailquilt packages (`applyAll` is now public on `Editor`). */
export type InternalEditor = Editor;

/** Joins two setProps Operations if they change the same target. */
const mergeSetProps = (
  earlier: SetPropsOperation,
  later: SetPropsOperation
): SetPropsOperation | undefined => {
  if ("emailSettings" in earlier && "emailSettings" in later) {
    return { ...earlier, props: later.props };
  }
  if ("rowId" in earlier && "rowId" in later && earlier.rowId === later.rowId) {
    return { ...earlier, props: later.props };
  }
  if (
    "columnId" in earlier &&
    "columnId" in later &&
    earlier.columnId === later.columnId
  ) {
    return { ...earlier, props: later.props };
  }
  if (
    "blockId" in earlier &&
    "blockId" in later &&
    earlier.blockId === later.blockId
  ) {
    return { ...earlier, props: later.props };
  }
};

/** Whether an `insert` or `remove` Operation contains the target of `setProps`. */
const structuralOpTouchesTarget = (
  operation: Operation,
  target: SetPropsOperation
): boolean => {
  if (
    "emailSettings" in target ||
    (operation.type !== "insert" && operation.type !== "remove")
  ) {
    return false;
  }
  if ("rowId" in target) {
    return "row" in operation && operation.row.id === target.rowId;
  }
  if ("columnId" in target) {
    if ("column" in operation) {
      return operation.column.id === target.columnId;
    }
    if ("row" in operation) {
      return operation.row.columns.some((col) => col.id === target.columnId);
    }
    return false;
  }
  if ("block" in operation) {
    return operation.block.id === target.blockId;
  }
  if ("column" in operation) {
    return operation.column.blocks.some((block) => block.id === target.blockId);
  }
  return operation.row.columns.some((col) =>
    col.blocks.some((block) => block.id === target.blockId)
  );
};

/**
 * Finds the index of the latest Operation in `openStep` that `operation` can
 * safely coalesce with, stopping before any structural Operation that removes
 * or re-inserts the same target.
 */
const findMergeableIndex = (
  openStep: readonly Operation[],
  operation: Operation
): number => {
  if (operation.type === "setTranslations") {
    for (let i = openStep.length - 1; i >= 0; i -= 1) {
      if (openStep[i]?.type === "setTranslations") {
        return i;
      }
    }
    return -1;
  }
  if (operation.type !== "setProps") {
    return -1;
  }
  for (let i = openStep.length - 1; i >= 0; i -= 1) {
    const earlier = openStep[i];
    if (!earlier) {
      continue;
    }
    if (
      earlier.type === "setProps" &&
      mergeSetProps(earlier, operation) !== undefined
    ) {
      return i;
    }
    if (structuralOpTouchesTarget(earlier, operation)) {
      return -1;
    }
  }
  return -1;
};

/**
 * An Editor for a document that `loadDocument` accepted, which it doesn't check
 * again. It keeps that document as its own, so nothing else may change it.
 */
export const editorOfLoaded = (
  { document: loadedDocument }: Extract<LoadBlocksResult, { ok: true }>,
  {
    customBlocks,
  }: { customBlocks?: readonly CustomBlockDefinition[] | undefined } = {}
): InternalEditor => {
  let current = loadedDocument;
  const undoStack: Operation[][] = [];
  const redoStack: Operation[][] = [];
  let openMergeKey: string | undefined;
  const listeners = new Set<
    (operations: Operation[], meta: ChangeMeta) => void
  >();

  const tryApplyBatch = (
    operations: readonly Operation[]
  ):
    | { ok: true; next: BlocksDocument }
    | { ok: false; code: "conflict" | "invalidDocument"; reason: string } => {
    const working = structuredClone(current);
    for (const [index, operation] of operations.entries()) {
      const propsError = validateBlockPropsForDocument(
        working,
        operation,
        customBlocks
      );
      if (propsError) {
        return {
          code: "invalidDocument",
          ok: false,
          reason: `operations[${index}]: ${propsError}`,
        };
      }
      try {
        applyOperation(working, operation);
      } catch (error) {
        return {
          code: "conflict",
          ok: false,
          reason:
            error instanceof Error
              ? `operations[${index}]: ${error.message}`
              : `operations[${index}]: Failed to apply operation`,
        };
      }
    }
    const checked = loadBlocksDocument(working);
    if (!checked.ok) {
      return {
        code: "invalidDocument",
        ok: false,
        reason: checked.reason,
      };
    }
    return { next: checked.document, ok: true };
  };

  const changeDocument = (operations: Operation[]) => {
    const next = structuredClone(current);
    for (const operation of operations) {
      applyOperation(next, operation);
    }
    current = next;
  };

  // A listener can apply a Command of its own. Its change happens at once, but
  // listeners hear of it only after every listener has heard of the one before,
  // so each hears them in order.
  const unheard: { meta: ChangeMeta; operations: Operation[] }[] = [];
  let notifying = false;

  /**
   * Runs last, so listeners can't interrupt a change or see it half done. A
   * listener that throws doesn't stop the others hearing of a change that has
   * happened. Its error is thrown once they all have.
   */
  const notify = (operations: Operation[], origin: ChangeOrigin) => {
    unheard.push({ meta: { origin }, operations });
    if (notifying) {
      return;
    }
    notifying = true;
    let failure: { error: unknown } | undefined;
    for (let next = unheard.shift(); next; next = unheard.shift()) {
      const snapshot = [...listeners];
      for (const listener of snapshot) {
        try {
          listener(structuredClone(next.operations), { ...next.meta });
        } catch (error) {
          failure ??= { error };
        }
      }
    }
    notifying = false;
    if (failure) {
      throw failure.error;
    }
  };

  return {
    apply: (command, options) => {
      const plan = planCommand(current, command, customBlocks, {
        bypassLocks: options?.bypassLocks,
      });
      if (!plan.ok) {
        return plan;
      }

      const { createdId, operations } = plan;
      changeDocument(operations);
      const mergeKey = options?.mergeKey;
      const openStep = undoStack.at(-1);
      if (openStep && mergeKey !== undefined && mergeKey === openMergeKey) {
        for (const operation of operations) {
          // One Operation per thing, from its first props/translations to its
          // latest, stopping before any intervening insert/remove touching that
          // target so undo order stays exact.
          const index = findMergeableIndex(openStep, operation);
          const earlier = openStep[index];
          if (earlier?.type === "setProps" && operation.type === "setProps") {
            const merged = mergeSetProps(earlier, operation);
            if (merged) {
              // Back where it started, as when a character is typed and deleted.
              if (isSameDocument(merged.props, merged.previousProps)) {
                openStep.splice(index, 1);
              } else {
                openStep[index] = merged;
              }
              continue;
            }
          } else if (
            earlier?.type === "setTranslations" &&
            operation.type === "setTranslations"
          ) {
            const merged = {
              ...earlier,
              translations: operation.translations,
            };
            if (
              isSameDocument(merged.translations, merged.previousTranslations)
            ) {
              openStep.splice(index, 1);
            } else {
              openStep[index] = merged;
            }
            continue;
          }
          openStep.push(operation);
        }
        openMergeKey = mergeKey;
        // A step that changes nothing would make an undo seem to do nothing.
        if (openStep.length === 0) {
          undoStack.pop();
          openMergeKey = undefined;
        }
      } else {
        // A copy, as a listener's Command can join this step, and every
        // listener must hear only this Command's Operations.
        undoStack.push([...operations]);
        openMergeKey = mergeKey;
      }
      redoStack.length = 0;
      notify(operations, "local");
      return createdId === undefined ? { ok: true } : { createdId, ok: true };
    },
    applyAll: (commands, options) => {
      const working = structuredClone(current);
      const allOperations: Operation[] = [];
      for (const command of commands) {
        const plan = planCommand(working, command, customBlocks, {
          bypassLocks: options?.bypassLocks,
        });
        if (!plan.ok) {
          if (plan.code === "unchanged") {
            continue;
          }
          return plan;
        }
        for (const operation of plan.operations) {
          applyOperation(working, operation);
          allOperations.push(operation);
        }
      }
      if (allOperations.length > 0) {
        current = working;
        undoStack.push([...allOperations]);
        openMergeKey = undefined;
        redoStack.length = 0;
        notify(allOperations, "local");
      }
      return { ok: true };
    },
    applyRemote: (rawOperations) => {
      const loadedOps = loadOperations(rawOperations, { customBlocks });
      if (!loadedOps.ok) {
        return {
          code: "invalidOperation",
          ok: false,
          reason: loadedOps.reason,
        };
      }
      if (loadedOps.operations.length === 0) {
        return { appliedCount: 0, ok: true };
      }
      const applied = tryApplyBatch(loadedOps.operations);
      if (!applied.ok) {
        return applied;
      }
      current = applied.next;
      openMergeKey = undefined;
      notify(loadedOps.operations, "remote");
      return { appliedCount: loadedOps.operations.length, ok: true };
    },
    canRedo: () => redoStack.length > 0,
    canUndo: () => undoStack.length > 0,
    getDocument: () => structuredClone(current),
    redo: () => {
      while (redoStack.length > 0) {
        const step = redoStack.pop();
        if (!step) {
          return false;
        }
        const applied = tryApplyBatch(step);
        if (!applied.ok) {
          continue;
        }
        current = applied.next;
        undoStack.push(step);
        openMergeKey = undefined;
        notify(step, "redo");
        return true;
      }
      return false;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    undo: () => {
      while (undoStack.length > 0) {
        const step = undoStack.pop();
        if (!step) {
          return false;
        }
        const reversed = step.map(reverseOperation).toReversed();
        const applied = tryApplyBatch(reversed);
        if (!applied.ok) {
          continue;
        }
        current = applied.next;
        redoStack.push(step);
        openMergeKey = undefined;
        notify(reversed, "undo");
        return true;
      }
      return false;
    },
  };
};

/** Options for `createEditor`. */
export interface CreateEditorOptions {
  /** Validated `BlocksDocument` to edit (auto-migrated from v1–v6 when needed). */
  document: BlocksDocument;
  /** Optional Custom Block definitions used to validate and default `custom` Blocks. */
  customBlocks?: readonly CustomBlockDefinition[] | undefined;
}

/**
 * Creates a headless Format `v7` `BlocksDocument` editor with Command validation,
 * atomic batching (`applyAll`), Operations, and undo/redo history.
 *
 * @param options - Initial `BlocksDocument` and optional Custom Block definitions.
 * @returns A headless `Editor` instance.
 * @throws {MailquiltError} If `options.document` fails `loadBlocksDocument()` (including when passed an `HtmlDocument`).
 * @example
 * ```ts
 * const editor = createEditor({ document: createEmail() });
 * editor.apply({
 *   type: "insertBlockInNewRow",
 *   blockType: "heading",
 *   rowIndex: 0,
 *   props: { content: headingText("Hello"), level: 1 },
 * });
 * ```
 */
export const createEditor = (options: CreateEditorOptions): Editor => {
  const loaded = loadBlocksDocument(options.document);
  if (!loaded.ok) {
    throw new MailquiltError(loaded.code, loaded.reason);
  }
  return editorOfLoaded(loaded, { customBlocks: options.customBlocks });
};
