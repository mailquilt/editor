import * as v from "valibot";

import { loadHtmlOperations } from "./collaboration.js";
import type {
  ApplyRemoteResult,
  ChangeMeta,
  ChangeOrigin,
} from "./collaboration.js";
import type { NullablePatch } from "./command-schema.js";
import { createHtmlEmail } from "./create-email.js";
import type {
  BlocksDocument,
  HtmlDocument,
  HtmlEmailSettings,
} from "./document.js";
import {
  htmlEmailSettingsSchema,
  newHtmlLanguageSettingsSchema,
} from "./email-settings.js";
import { MailquiltError } from "./errors.js";
import { isSameDocument } from "./is-same-document.js";
import { loadBlocksDocument, loadHtmlDocument } from "./load-document.js";
import type { LoadBlocksResult, LoadHtmlResult } from "./load-document.js";
import { describeIssues } from "./validation.js";
import { isPlainObject } from "./value-schemas.js";

/** A recorded change to an `HtmlDocument`. Plain JSON for undo/redo & sync. */
export type HtmlOperation =
  | {
      type: "setHtml";
      html: string;
      previousHtml: string;
    }
  | {
      type: "setHtmlSettings";
      settings: HtmlEmailSettings;
      previousSettings: HtmlEmailSettings;
    };

/** A request to change an `HtmlDocument`. */
export type HtmlCommand =
  | { type: "setHtml"; html: string }
  | {
      type: "updateHtmlSettings";
      settings: NullablePatch<HtmlEmailSettings>;
    };

/** Machine-readable refusal code returned by `HtmlEditor.apply()`. */
export type HtmlRefusalCode = "invalidCommand" | "invalidProps" | "unchanged";

/** Discriminated result returned by `HtmlEditor.apply()`. */
export type HtmlApplyResult =
  | { ok: true }
  | { ok: false; code: HtmlRefusalCode; reason: string };

/** Optional execution flags for `HtmlEditor.apply()`. */
export interface HtmlApplyOptions {
  /** Joins sequential `setHtml` or `updateHtmlSettings` edits into one undo step. */
  mergeKey?: string;
}

/** Headless Format `v7` Full HTML Mode editor with Command validation and undo/redo. */
export interface HtmlEditor {
  /** Validates and executes an `HtmlCommand`, recording one undo step on success. */
  apply: (command: HtmlCommand, options?: HtmlApplyOptions) => HtmlApplyResult;
  /** Validates and applies remote `HtmlOperation`s atomically without touching local undo history. */
  applyRemote: (operations: readonly HtmlOperation[]) => ApplyRemoteResult;
  /** Undoes the last local step. Returns `false` when nothing is left to undo. */
  undo: () => boolean;
  /** Redoes the last undone step. Returns `false` when nothing is left to redo. */
  redo: () => boolean;
  /** Returns `true` when at least one local step can be undone. */
  canUndo: () => boolean;
  /** Returns `true` when at least one undone step can be redone. */
  canRedo: () => boolean;
  /** Returns the current immutable Format `v7` `HtmlDocument` snapshot. */
  getDocument: () => HtmlDocument;
  /** Subscribes to every `(operations, meta)` change batch and returns an unsubscribe function. */
  subscribe: (
    listener: (operations: HtmlOperation[], meta: ChangeMeta) => void
  ) => () => void;
}

/** Options for `createHtmlEditor()`. */
export interface CreateHtmlEditorOptions {
  /** Validated Format `v7` `HtmlDocument` to edit. */
  document: HtmlDocument;
}

const htmlCommandSchema = v.variant("type", [
  v.strictObject({
    html: v.string(),
    type: v.literal("setHtml"),
  }),
  v.strictObject({
    settings: v.custom<Record<string, unknown>>(
      isPlainObject,
      "Expected an object"
    ),
    type: v.literal("updateHtmlSettings"),
  }),
]);

const stripUndefined = <T extends object>(obj: T): T =>
  Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined)
  ) as T;

const applyHtmlOperation = (
  document: HtmlDocument,
  operation: HtmlOperation
) => {
  if (operation.type === "setHtml") {
    document.html = operation.html;
  } else {
    document.settings = structuredClone(operation.settings);
  }
};

const reverseHtmlOperation = (operation: HtmlOperation): HtmlOperation =>
  operation.type === "setHtml"
    ? {
        html: operation.previousHtml,
        previousHtml: operation.html,
        type: "setHtml",
      }
    : {
        previousSettings: operation.settings,
        settings: operation.previousSettings,
        type: "setHtmlSettings",
      };

const planHtmlCommand = (
  current: HtmlDocument,
  rawCommand: HtmlCommand
):
  | { ok: true; operation: HtmlOperation }
  | { ok: false; code: HtmlRefusalCode; reason: string } => {
  const parsed = v.safeParse(htmlCommandSchema, rawCommand);
  if (!parsed.success) {
    return {
      code: "invalidCommand",
      ok: false,
      reason: describeIssues(parsed.issues),
    };
  }
  const command = parsed.output;
  if (command.type === "setHtml") {
    if (command.html === current.html) {
      return { code: "unchanged", ok: false, reason: "Nothing would change" };
    }
    return {
      ok: true,
      operation: {
        html: command.html,
        previousHtml: current.html,
        type: "setHtml",
      },
    };
  }
  const cleanedSettings = stripUndefined(command.settings);
  const merged = Object.fromEntries(
    Object.entries({ ...current.settings, ...cleanedSettings }).map(
      ([key, value]) => [key, value === null ? undefined : value]
    )
  );
  const validated = v.safeParse(
    // A saved language sent back unchanged keeps its pass (matching Blocks mode).
    "language" in cleanedSettings &&
      cleanedSettings.language !== current.settings.language
      ? newHtmlLanguageSettingsSchema
      : htmlEmailSettingsSchema,
    merged
  );
  if (!validated.success) {
    return {
      code: "invalidProps",
      ok: false,
      reason: describeIssues(validated.issues),
    };
  }
  const next = stripUndefined(validated.output);
  if (isSameDocument(next, current.settings)) {
    return { code: "unchanged", ok: false, reason: "Nothing would change" };
  }
  return {
    ok: true,
    operation: {
      previousSettings: { ...current.settings },
      settings: next,
      type: "setHtmlSettings",
    },
  };
};

const mergeHtmlOperations = (
  earlier: HtmlOperation,
  later: HtmlOperation
): HtmlOperation | undefined => {
  if (earlier.type === "setHtml" && later.type === "setHtml") {
    return { ...earlier, html: later.html };
  }
  if (earlier.type === "setHtmlSettings" && later.type === "setHtmlSettings") {
    return { ...earlier, settings: later.settings };
  }
};

const isNoOpHtmlOperation = (operation: HtmlOperation) =>
  operation.type === "setHtml"
    ? operation.html === operation.previousHtml
    : isSameDocument(operation.settings, operation.previousSettings);

/** Creates an `HtmlEditor` from a document already validated by `loadHtmlDocument`. */
export const htmlEditorOfLoaded = ({
  document: loadedDocument,
}: Extract<LoadHtmlResult, { ok: true }>): HtmlEditor => {
  let current = structuredClone(loadedDocument);
  const undoStack: HtmlOperation[][] = [];
  const redoStack: HtmlOperation[][] = [];
  let openMergeKey: string | undefined;
  const listeners = new Set<
    (operations: HtmlOperation[], meta: ChangeMeta) => void
  >();
  const unheard: { meta: ChangeMeta; operations: HtmlOperation[] }[] = [];
  let notifying = false;

  const changeDocument = (operations: HtmlOperation[]) => {
    const next = structuredClone(current);
    for (const op of operations) {
      applyHtmlOperation(next, op);
    }
    current = next;
  };

  const notify = (operations: HtmlOperation[], origin: ChangeOrigin) => {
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
      const plan = planHtmlCommand(current, command);
      if (!plan.ok) {
        return plan;
      }
      const { operation } = plan;
      changeDocument([operation]);
      const mergeKey = options?.mergeKey;
      const openStep = undoStack.at(-1);
      if (openStep && mergeKey !== undefined && mergeKey === openMergeKey) {
        const index = openStep.findLastIndex(
          (earlier) => mergeHtmlOperations(earlier, operation) !== undefined
        );
        const earlier = openStep[index];
        const merged = earlier
          ? mergeHtmlOperations(earlier, operation)
          : undefined;
        if (merged) {
          if (isNoOpHtmlOperation(merged)) {
            openStep.splice(index, 1);
          } else {
            openStep[index] = merged;
          }
        } else {
          openStep.push(operation);
        }
        openMergeKey = mergeKey;
        if (openStep.length === 0) {
          undoStack.pop();
          openMergeKey = undefined;
        }
      } else {
        undoStack.push([operation]);
        openMergeKey = mergeKey;
      }
      redoStack.length = 0;
      notify([operation], "local");
      return { ok: true };
    },
    applyRemote: (rawOperations) => {
      const loadedOps = loadHtmlOperations(rawOperations);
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
      const working = structuredClone(current);
      for (const op of loadedOps.operations) {
        applyHtmlOperation(working, op);
      }
      const checked = loadHtmlDocument(working);
      if (!checked.ok) {
        return {
          code: "invalidDocument",
          ok: false,
          reason: checked.reason,
        };
      }
      current = checked.document;
      openMergeKey = undefined;
      notify(loadedOps.operations, "remote");
      return { appliedCount: loadedOps.operations.length, ok: true };
    },
    canRedo: () => redoStack.length > 0,
    canUndo: () => undoStack.length > 0,
    getDocument: () => structuredClone(current),
    redo: () => {
      const step = redoStack.pop();
      if (!step) {
        return false;
      }
      changeDocument(step);
      undoStack.push(step);
      openMergeKey = undefined;
      notify(step, "redo");
      return true;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    undo: () => {
      const step = undoStack.pop();
      if (!step) {
        return false;
      }
      const reversed = step.map(reverseHtmlOperation).toReversed();
      changeDocument(reversed);
      redoStack.push(step);
      openMergeKey = undefined;
      notify(reversed, "undo");
      return true;
    },
  };
};

/**
 * Creates a headless Format `v7` `HtmlDocument` editor with Command validation
 * and undo/redo history.
 *
 * @param options - Options containing the initial `HtmlDocument`.
 * @returns A headless `HtmlEditor` instance.
 * @throws {MailquiltError} If `options.document` fails `loadHtmlDocument()`.
 */
export const createHtmlEditor = (
  options: CreateHtmlEditorOptions
): HtmlEditor => {
  const loaded = loadHtmlDocument(options.document);
  if (!loaded.ok) {
    throw new MailquiltError(loaded.code, loaded.reason);
  }
  return htmlEditorOfLoaded(loaded);
};

/** Options for `toHtmlDocument()`. */
export interface ToHtmlDocumentOptions {
  /**
   * Keeps a validated snapshot of the Blocks document on `previousBlocks` so
   * the author can revert back to Blocks without re-parsing HTML. Defaults to
   * `true`.
   */
  keepPreviousBlocks?: boolean;
}

/**
 * Transitions a `BlocksDocument` into a Format `v7` `HtmlDocument`, copying
 * shared metadata (`language`, `preheader`, `direction`, `mergeTagSyntax`,
 * `plainText`) and optionally saving `previousBlocks` for lossless revert.
 *
 * @param blocksDocument - Source `BlocksDocument` to convert.
 * @param html - Rendered or custom HTML body for the resulting `HtmlDocument`.
 * @param options - Optional conversion settings.
 * @returns A validated Format `v7` `HtmlDocument`.
 * @throws {MailquiltError} If `blocksDocument` fails `loadBlocksDocument()`.
 */
export const toHtmlDocument = (
  blocksDocument: BlocksDocument,
  html: string,
  options: ToHtmlDocumentOptions = {}
): HtmlDocument => {
  const loaded = loadBlocksDocument(blocksDocument);
  if (!loaded.ok) {
    throw new MailquiltError(loaded.code, loaded.reason);
  }
  const { direction, language, mergeTagSyntax, plainText, preheader } =
    loaded.document.settings;
  const settings: HtmlEmailSettings = stripUndefined({
    direction,
    language,
    mergeTagSyntax,
    plainText,
    preheader,
  });
  return createHtmlEmail({
    html,
    ...(options.keepPreviousBlocks === false
      ? {}
      : { previousBlocks: loaded.document }),
    settings,
  });
};

/**
 * Transitions an `HtmlDocument` back into a validated `BlocksDocument`:
 * - When `convertedBlocks` is provided (for example from `@mailquilt/importers`'s
 *   `importHtml()`), validates and returns it.
 * - Otherwise restores `htmlDocument.previousBlocks` losslessly if present.
 *
 * @param htmlDocument - Source `HtmlDocument`.
 * @param convertedBlocks - Optional converted `BlocksDocument` (for example from `importHtml()`).
 * @returns `{ ok: true, document }` on success, or `{ ok: false, code, reason }` if refused.
 */
export const toBlocksDocument = (
  htmlDocument: HtmlDocument,
  convertedBlocks?: unknown
): LoadBlocksResult => {
  const loadedHtml = loadHtmlDocument(htmlDocument);
  if (!loadedHtml.ok) {
    return loadedHtml;
  }
  if (convertedBlocks !== undefined) {
    return loadBlocksDocument(convertedBlocks);
  }
  if (!loadedHtml.document.previousBlocks) {
    return {
      code: "no-previous-blocks",
      ok: false,
      reason:
        "This HTML document has no saved Blocks snapshot to restore (pass convertedBlocks from @mailquilt/importers's importHtml() to convert it)",
    };
  }
  return loadBlocksDocument(loadedHtml.document.previousBlocks);
};
