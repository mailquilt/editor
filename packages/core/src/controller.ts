import { is as isValidSchema } from "valibot";

import { getBlockDefaults, phoneValueKeys } from "./blocks.js";
import type { BlockType } from "./blocks.js";
import type { ApplyRemoteResult, ChangeMeta } from "./collaboration.js";
import type {
  BlockPropsPatch,
  Command,
  NewBlock,
  NewBlockProps,
  NewColumn,
} from "./command-schema.js";
import type { RefusalCode } from "./commands.js";
import { parseClipboard, serializeClipboard } from "./copied.js";
import type { PasteRefusalCode } from "./copied.js";
import { createEmail } from "./create-email.js";
import type { CustomBlockDefinition } from "./custom-blocks.js";
import { isHtmlDocument } from "./document.js";
import type { Block, BlocksDocument, EmailDocument, Row } from "./document.js";
import { editorOfLoaded } from "./editor.js";
import type { ApplyOptions, ApplyResult, Editor } from "./editor.js";
import { MailquiltError } from "./errors.js";
import { htmlEditorOfLoaded } from "./html-document.js";
import type {
  HtmlApplyOptions,
  HtmlApplyResult,
  HtmlCommand,
  HtmlEditor,
  HtmlOperation,
} from "./html-document.js";
import { loadDocument } from "./load-document.js";
import type { LoadResult } from "./load-document.js";
import {
  findBlock,
  findBlockPosition,
  findColumn,
  findRow,
  findRowByColumn,
  findRowIndex,
} from "./operations.js";
import type { Operation } from "./operations.js";
import { rowLayoutOf } from "./row-layouts.js";
import type { RowLayout } from "./row-layouts.js";
import type { RowProps } from "./row-settings.js";
import {
  localeKeySchema,
  resolveDocumentLocale,
  rewriteCommandsForLocale,
} from "./translations.js";

/** Selected target inside a `BlocksDocument`: a Block, a Column, or a Row. */
export type SelectionTarget =
  | { readonly blockId: string }
  | { readonly columnId: string }
  | { readonly rowId: string };

/** Active preview/editing device in a headless editor session. */
export type EditorDevice = "desktop" | "phone";

/** Buffered raw input text and optional validation refusal for a settings field. */
export interface DraftEntry {
  readonly text: string;
  readonly error?: string | undefined;
}

/** Immutable UI snapshot returned by `EditorController.getSnapshot()`. */
export interface EditorControllerSnapshot {
  readonly canRedo: boolean;
  readonly canUndo: boolean;
  readonly device: EditorDevice;
  readonly document: EmailDocument;
  readonly drafts: Readonly<Record<string, DraftEntry>>;
  readonly kind: "blocks" | "html";
  readonly locale: string | undefined;
  readonly selection: SelectionTarget | null;
}

/** Device-aware field lookup result returned by `EditorController.getFieldValue()`. */
export interface FieldValueState {
  /** The effective value rendered on the current device (Phone override when active, else desktop). */
  readonly effectiveValue: unknown;
  /** Whether the active device is `"phone"` and an explicit `props.phone[key]` override is set. */
  readonly isPhoneOverride: boolean;
  /** Whether `key` supports per-phone overrides on this target. */
  readonly supportsPhone: boolean;
  /** The base (desktop) value on the target. */
  readonly value: unknown;
}

/** Options for `createEditorController()`. */
export interface CreateEditorControllerOptions {
  /** Custom Block definitions used for validation and `insertCustomBlock()`. */
  readonly customBlocks?: readonly CustomBlockDefinition[] | undefined;
  /** Initial preview/editing device. Defaults to `"desktop"`. */
  readonly device?: EditorDevice | undefined;
  /** Initial Format `v7` document (or older `v1`–`v6` JSON). Defaults to a blank email. */
  readonly document?: unknown;
  /** Initial active translation locale code (for example `"fr"` or `"ar"`). Omit for the default language. */
  readonly locale?: string | undefined;
}

/** Insertion placement override for `insertBlock()` / `insertCustomBlock()`. */
export type InsertPlacement =
  | { readonly columnId: string; readonly index: number }
  | { readonly rowIndex: number };

/** Options for `insertBlock()` and `insertCustomBlock()`. */
export interface InsertBlockOptions extends ApplyOptions {
  readonly at?: InsertPlacement | undefined;
  /** Selects the newly inserted Block when `true` (default). */
  readonly select?: boolean | undefined;
}

/** Options for `insertRow()`. */
export interface InsertRowOptions extends ApplyOptions {
  readonly columns?: NewColumn[] | undefined;
  readonly index?: number | undefined;
  readonly props?: RowProps | undefined;
  /** Selects the newly inserted Row when `true` (default). */
  readonly select?: boolean | undefined;
}

/** Result returned by `pasteAfterSelection()`. */
export type PasteResult =
  | ApplyResult
  | {
      readonly ok: false;
      readonly code: PasteRefusalCode;
      readonly reason: string;
    };

/**
 * Zero-DOM, framework-agnostic headless editor controller wrapping `@mailquilt/core`.
 * Compatible with React's `useSyncExternalStore(ctrl.subscribe, ctrl.getSnapshot)`,
 * Vue refs, Svelte runes, or plain TypeScript.
 */
export interface EditorController {
  readonly apply: (command: Command, options?: ApplyOptions) => ApplyResult;
  readonly applyAll: (
    commands: readonly Command[],
    options?: Pick<ApplyOptions, "bypassLocks">
  ) => ApplyResult;
  readonly applyHtml: (
    command: HtmlCommand,
    options?: HtmlApplyOptions
  ) => HtmlApplyResult;
  readonly applyRemote: (
    operations: readonly Operation[] | readonly HtmlOperation[]
  ) => ApplyRemoteResult;
  readonly clearDrafts: () => void;
  readonly clearPhoneOverride: (
    target: SelectionTarget,
    key: string,
    options?: ApplyOptions
  ) => ApplyResult;
  readonly commitDraft: (
    draftKey: string,
    commit: () => ApplyResult
  ) => ApplyResult;
  readonly copySelected: () => string | null;
  readonly deleteSelected: (options?: ApplyOptions) => ApplyResult;
  readonly duplicateSelected: (options?: ApplyOptions) => ApplyResult;
  readonly getCustomFieldValue: (blockId: string, key: string) => unknown;
  readonly getDevice: () => EditorDevice;
  readonly getDocument: () => EmailDocument;
  readonly getDraft: (draftKey: string) => DraftEntry | undefined;
  readonly getFieldValue: (
    target: SelectionTarget | "email" | "emailStyle",
    key: string
  ) => FieldValueState;
  readonly getLocale: () => string | undefined;
  readonly getResolvedDocument: () => EmailDocument;
  readonly getSelection: () => SelectionTarget | null;
  readonly getSnapshot: () => EditorControllerSnapshot;
  readonly insertBlock: <Type extends BlockType>(
    blockType: Type,
    props?: NewBlockProps<Type>,
    options?: InsertBlockOptions
  ) => ApplyResult;
  readonly insertCustomBlock: (
    customType: string,
    data?: Record<string, unknown>,
    options?: InsertBlockOptions
  ) => ApplyResult;
  readonly insertRow: (
    layout: RowLayout,
    options?: InsertRowOptions
  ) => ApplyResult;
  readonly load: (document: unknown) => LoadResult;
  readonly moveSelected: (
    direction: "down" | "up",
    options?: ApplyOptions
  ) => ApplyResult;
  readonly pasteAfterSelection: (
    json: string,
    options?: ApplyOptions
  ) => PasteResult;
  readonly redo: () => boolean;
  readonly revertDraft: (draftKey: string) => void;
  readonly select: (target: SelectionTarget | null) => void;
  readonly setCustomFieldValue: (
    blockId: string,
    key: string,
    value: unknown,
    options?: ApplyOptions
  ) => ApplyResult;
  readonly setDevice: (device: EditorDevice) => void;
  readonly setDraft: (draftKey: string, text: string) => void;
  readonly setFieldValue: (
    target: SelectionTarget | "email" | "emailStyle",
    key: string,
    value: unknown,
    options?: ApplyOptions
  ) => ApplyResult;
  readonly setLocale: (locale: string | undefined) => void;
  readonly subscribe: (listener: () => void) => () => void;
  readonly subscribeHtmlOperations: (
    listener: (operations: readonly HtmlOperation[], meta: ChangeMeta) => void
  ) => () => void;
  readonly subscribeOperations: (
    listener: (operations: readonly Operation[], meta: ChangeMeta) => void
  ) => () => void;
  readonly undo: () => boolean;
  readonly updateCustomData: (
    blockId: string,
    patch: Readonly<Record<string, unknown>>,
    options?: ApplyOptions
  ) => ApplyResult;
}

const equalLayoutFor = (columnCount: number): RowLayout => {
  switch (columnCount) {
    case 2: {
      return "50/50";
    }
    case 3: {
      return "33/33/33";
    }
    case 4: {
      return "25/25/25/25";
    }
    default: {
      return "100";
    }
  }
};

const stripIdsFromBlock = (block: Block): NewBlock =>
  ({
    props: structuredClone(block.props),
    type: block.type,
  }) as NewBlock;

const stripIdsFromRow = (row: Row): NewColumn[] =>
  row.columns.map((column) => ({
    blocks: column.blocks.map(stripIdsFromBlock),
    props: structuredClone(column.props),
  }));

const sameSelection = (
  a: SelectionTarget | null,
  b: SelectionTarget | null
): boolean => {
  if (a === b) {
    return true;
  }
  if (!(a && b)) {
    return false;
  }
  if ("blockId" in a && "blockId" in b) {
    return a.blockId === b.blockId;
  }
  if ("columnId" in a && "columnId" in b) {
    return a.columnId === b.columnId;
  }
  if ("rowId" in a && "rowId" in b) {
    return a.rowId === b.rowId;
  }
  return false;
};

const isTargetValid = (
  doc: BlocksDocument,
  target: SelectionTarget | null
): boolean => {
  if (target === null) {
    return true;
  }
  if ("blockId" in target) {
    return findBlock(doc, target.blockId) !== undefined;
  }
  if ("columnId" in target) {
    return findColumn(doc, target.columnId) !== undefined;
  }
  return findRow(doc, target.rowId) !== undefined;
};

const refusal = (code: RefusalCode, reason: string): ApplyResult => ({
  code,
  ok: false,
  reason,
});

const missingTargetRefusal = (
  target: SelectionTarget | "email" | "emailStyle"
): ApplyResult => {
  if (target === "email" || target === "emailStyle" || "blockId" in target) {
    return refusal("noSuchBlock", "Target Block was not found");
  }
  if ("columnId" in target) {
    return refusal("noSuchColumn", "Target Column was not found");
  }
  return refusal("noSuchRow", "Target Row was not found");
};

const omitPhoneKey = (
  phoneRecord: Record<string, unknown>,
  key: string
): Record<string, unknown> | null => {
  const next: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(phoneRecord)) {
    if (k !== key) {
      next[k] = v;
    }
  }
  return Object.keys(next).length === 0 ? null : next;
};

const EMPTY_FIELD_STATE: FieldValueState = {
  effectiveValue: undefined,
  isPhoneOverride: false,
  supportsPhone: false,
  value: undefined,
};

const targetPropsRecord = (
  doc: BlocksDocument,
  target: SelectionTarget | "email" | "emailStyle"
): {
  phoneKeys: readonly string[];
  props: Record<string, unknown>;
} | null => {
  if (target === "email") {
    return {
      phoneKeys: [],
      props: doc.settings as unknown as Record<string, unknown>,
    };
  }
  if (target === "emailStyle") {
    return {
      phoneKeys: [],
      props: (doc.settings.style ?? {}) as unknown as Record<string, unknown>,
    };
  }
  if ("blockId" in target) {
    const block = findBlock(doc, target.blockId);
    if (!block) {
      return null;
    }
    return {
      phoneKeys: phoneValueKeys({ kind: "block", type: block.type }),
      props: block.props as unknown as Record<string, unknown>,
    };
  }
  if ("columnId" in target) {
    const column = findColumn(doc, target.columnId);
    if (!column) {
      return null;
    }
    return {
      phoneKeys: phoneValueKeys({ kind: "column" }),
      props: column.props as unknown as Record<string, unknown>,
    };
  }
  const row = findRow(doc, target.rowId);
  if (!row) {
    return null;
  }
  return {
    phoneKeys: phoneValueKeys({ kind: "row" }),
    props: row.props as unknown as Record<string, unknown>,
  };
};

const parseValidLocale = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }
  return isValidSchema(localeKeySchema, trimmed) ? trimmed : undefined;
};

/**
 * Creates a zero-DOM headless editor controller managing document state,
 * selection reconciliation, device/Phone-value routing, settings draft buffers,
 * high-level editing actions, and immutable snapshots.
 */
export const createEditorController = (
  options: CreateEditorControllerOptions = {}
): EditorController => {
  const { customBlocks } = options;
  const initialLoaded = loadDocument(options.document ?? createEmail());
  if (!initialLoaded.ok) {
    throw new MailquiltError(initialLoaded.code, initialLoaded.reason);
  }

  let blocksEditor: Editor | undefined;
  let htmlEditor: HtmlEditor | undefined;
  let unsubEditor: (() => void) | undefined;
  let selection: SelectionTarget | null = null;
  let device: EditorDevice = options.device ?? "desktop";
  let locale: string | undefined = parseValidLocale(options.locale);
  let drafts: Record<string, DraftEntry> = {};

  const listeners = new Set<() => void>();
  const opListeners = new Set<
    (operations: readonly Operation[], meta: ChangeMeta) => void
  >();
  const htmlOpListeners = new Set<
    (operations: readonly HtmlOperation[], meta: ChangeMeta) => void
  >();

  const currentDocument = (): EmailDocument =>
    htmlEditor
      ? htmlEditor.getDocument()
      : (blocksEditor as Editor).getDocument();

  const makeSnapshot = (): EditorControllerSnapshot => {
    const doc = currentDocument();
    return Object.freeze({
      canRedo: htmlEditor
        ? htmlEditor.canRedo()
        : (blocksEditor as Editor).canRedo(),
      canUndo: htmlEditor
        ? htmlEditor.canUndo()
        : (blocksEditor as Editor).canUndo(),
      device,
      document: doc,
      drafts: Object.freeze({ ...drafts }),
      kind: doc.kind,
      locale,
      selection: selection ? Object.freeze({ ...selection }) : null,
    });
  };

  let snapshot: EditorControllerSnapshot | undefined;
  let docEpoch = 0;
  let flushing = false;
  let stateNotifyPending = false;
  const pendingBlockOps: {
    epoch: number;
    meta: ChangeMeta;
    ops: readonly Operation[];
  }[] = [];
  const pendingHtmlOps: {
    epoch: number;
    meta: ChangeMeta;
    ops: readonly HtmlOperation[];
  }[] = [];
  let deferNotifyDepth = 0;
  let deferredNotifyPending = false;

  const drainOpQueue = <Op>(
    queue: { epoch: number; meta: ChangeMeta; ops: readonly Op[] }[],
    targets: ReadonlySet<(ops: readonly Op[], meta: ChangeMeta) => void>,
    recordFailure: (error: unknown) => void
  ) => {
    while (queue.length > 0) {
      const batch = queue.shift();
      if (!batch || batch.epoch !== docEpoch) {
        continue;
      }
      const current = [...targets];
      for (const listener of current) {
        if (batch.epoch !== docEpoch) {
          break;
        }
        try {
          listener(batch.ops, batch.meta);
        } catch (error) {
          recordFailure(error);
        }
      }
    }
  };

  const flushListeners = () => {
    snapshot = makeSnapshot();
    stateNotifyPending = true;
    if (flushing) {
      return;
    }
    flushing = true;
    let failure: { error: unknown } | undefined;
    const recordFailure = (error: unknown) => {
      failure ??= { error };
    };
    try {
      while (
        pendingBlockOps.length > 0 ||
        pendingHtmlOps.length > 0 ||
        stateNotifyPending
      ) {
        drainOpQueue(pendingBlockOps, opListeners, recordFailure);
        drainOpQueue(pendingHtmlOps, htmlOpListeners, recordFailure);
        if (stateNotifyPending) {
          stateNotifyPending = false;
          const current = [...listeners];
          for (const listener of current) {
            try {
              listener();
            } catch (error) {
              recordFailure(error);
            }
          }
        }
      }
    } finally {
      flushing = false;
    }

    if (failure) {
      throw failure.error;
    }
  };

  const notify = () => {
    if (deferNotifyDepth > 0) {
      snapshot = makeSnapshot();
      deferredNotifyPending = true;
      return;
    }
    flushListeners();
  };

  const reconcileSelection = () => {
    if (!blocksEditor) {
      selection = null;
      return;
    }
    const doc = blocksEditor.getDocument();
    if (!isTargetValid(doc, selection)) {
      selection = null;
    }
  };

  const attachLoaded = (
    loaded: Extract<LoadResult, { ok: true }>,
    resetLocale = true
  ) => {
    unsubEditor?.();
    docEpoch += 1;
    const attachedEpoch = docEpoch;
    pendingBlockOps.length = 0;
    pendingHtmlOps.length = 0;
    selection = null;
    drafts = {};
    if (resetLocale || isHtmlDocument(loaded.document)) {
      locale = undefined;
    }
    if (isHtmlDocument(loaded.document)) {
      blocksEditor = undefined;
      htmlEditor = htmlEditorOfLoaded({
        document: loaded.document,
        ok: true,
      });
      unsubEditor = htmlEditor.subscribe((ops, meta) => {
        pendingHtmlOps.push({ epoch: attachedEpoch, meta, ops });
      });
    } else {
      htmlEditor = undefined;
      blocksEditor = editorOfLoaded(
        { document: loaded.document, ok: true },
        { customBlocks }
      );
      unsubEditor = blocksEditor.subscribe((ops, meta) => {
        pendingBlockOps.push({ epoch: attachedEpoch, meta, ops });
      });
    }
    snapshot = makeSnapshot();
  };

  attachLoaded(initialLoaded, false);

  const requireBlocks = (): Editor | null => blocksEditor ?? null;

  const applyForActiveLocale = (
    editor: Editor,
    command: Command,
    applyOptions?: ApplyOptions
  ): ApplyResult => {
    const effective = rewriteCommandsForLocale(editor.getDocument(), locale, [
      command,
    ]);
    if (effective.length === 1) {
      return editor.apply(effective[0] as Command, applyOptions);
    }
    const beforeOps = pendingBlockOps.length;
    const result = editor.applyAll(effective, applyOptions);
    if (result.ok && pendingBlockOps.length === beforeOps) {
      return refusal("unchanged", "Nothing would change");
    }
    return result;
  };

  const resolveInsertPlacement = (
    doc: BlocksDocument,
    explicit?: InsertPlacement
  ): InsertPlacement => {
    if (explicit) {
      return explicit;
    }
    if (selection) {
      if ("blockId" in selection) {
        const pos = findBlockPosition(doc, selection.blockId);
        if (pos) {
          return { columnId: pos.columnId, index: pos.index + 1 };
        }
      } else if ("columnId" in selection) {
        const col = findColumn(doc, selection.columnId);
        if (col) {
          return { columnId: col.id, index: col.blocks.length };
        }
      } else {
        const row = findRow(doc, selection.rowId);
        const firstCol = row?.columns[0];
        if (firstCol) {
          return { columnId: firstCol.id, index: firstCol.blocks.length };
        }
      }
    }
    return { rowIndex: doc.rows.length };
  };

  const resolveRowInsertIndex = (doc: BlocksDocument): number => {
    if (!selection) {
      return doc.rows.length;
    }
    if ("rowId" in selection) {
      const idx = findRowIndex(doc, selection.rowId);
      return idx >= 0 ? idx + 1 : doc.rows.length;
    }
    if ("columnId" in selection) {
      const row = findRowByColumn(doc, selection.columnId);
      const idx = row ? findRowIndex(doc, row.id) : -1;
      return idx >= 0 ? idx + 1 : doc.rows.length;
    }
    const pos = findBlockPosition(doc, selection.blockId);
    return pos ? pos.rowIndex + 1 : doc.rows.length;
  };

  const insertBlockImpl = <Type extends BlockType>(
    blockType: Type,
    props?: NewBlockProps<Type>,
    opts?: InsertBlockOptions
  ): ApplyResult => {
    const editor = requireBlocks();
    if (!editor) {
      return refusal(
        "invalidCommand",
        "Cannot insert a Block into an HtmlDocument"
      );
    }
    const placement = resolveInsertPlacement(editor.getDocument(), opts?.at);
    const command = (
      "columnId" in placement
        ? {
            blockType,
            columnId: placement.columnId,
            index: placement.index,
            ...(props === undefined ? {} : { props }),
            type: "insertBlock",
          }
        : {
            blockType,
            ...(props === undefined ? {} : { props }),
            rowIndex: placement.rowIndex,
            type: "insertBlockInNewRow",
          }
    ) as Command;
    const result = editor.apply(command, {
      ...(opts?.bypassLocks === undefined
        ? {}
        : { bypassLocks: opts.bypassLocks }),
      ...(opts?.mergeKey === undefined ? {} : { mergeKey: opts.mergeKey }),
    });
    if (result.ok) {
      if (opts?.select !== false && result.createdId) {
        selection = { blockId: result.createdId };
      } else {
        reconcileSelection();
      }
      notify();
    }
    return result;
  };

  const insertRowImpl = (
    layout: RowLayout,
    opts?: InsertRowOptions
  ): ApplyResult => {
    const editor = requireBlocks();
    if (!editor) {
      return refusal(
        "invalidCommand",
        "Cannot insert a Row into an HtmlDocument"
      );
    }
    const index = opts?.index ?? resolveRowInsertIndex(editor.getDocument());
    const result = editor.apply(
      {
        ...(opts?.columns === undefined ? {} : { columns: opts.columns }),
        index,
        layout,
        ...(opts?.props === undefined ? {} : { props: opts.props }),
        type: "insertRow",
      },
      {
        ...(opts?.bypassLocks === undefined
          ? {}
          : { bypassLocks: opts.bypassLocks }),
        ...(opts?.mergeKey === undefined ? {} : { mergeKey: opts.mergeKey }),
      }
    );
    if (result.ok) {
      if (opts?.select !== false && result.createdId) {
        selection = { rowId: result.createdId };
      } else {
        reconcileSelection();
      }
      notify();
    }
    return result;
  };

  const applyPatchToTarget = (
    target: SelectionTarget | "email" | "emailStyle",
    patch: Record<string, unknown>,
    applyOptions?: ApplyOptions
  ): ApplyResult => {
    const editor = requireBlocks();
    if (!editor) {
      return refusal(
        "invalidCommand",
        "Cannot update Block/Row props on an HtmlDocument"
      );
    }
    let command: Command;
    if (target === "email") {
      command = { settings: patch, type: "updateEmailSettings" };
    } else if (target === "emailStyle") {
      command = { style: patch, type: "updateEmailStyle" };
    } else if ("blockId" in target) {
      command = {
        blockId: target.blockId,
        props: patch as BlockPropsPatch,
        type: "updateBlockProps",
      };
    } else if ("columnId" in target) {
      command = {
        columnId: target.columnId,
        props: patch,
        type: "updateColumnProps",
      };
    } else {
      command = {
        props: patch,
        rowId: target.rowId,
        type: "updateRowProps",
      };
    }
    const result = applyForActiveLocale(editor, command, applyOptions);
    if (result.ok) {
      reconcileSelection();
      notify();
    }
    return result;
  };

  const updateCustomDataImpl = (
    blockId: string,
    patch: Readonly<Record<string, unknown>>,
    applyOptions?: ApplyOptions
  ): ApplyResult => {
    const editor = requireBlocks();
    if (!editor) {
      return refusal(
        "invalidCommand",
        "Cannot update Custom Block data on an HtmlDocument"
      );
    }
    const block = findBlock(editor.getDocument(), blockId);
    if (!block) {
      return refusal("noSuchBlock", "Target Block was not found");
    }
    if (block.type !== "custom") {
      return refusal(
        "invalidCommand",
        `Block "${blockId}" is a "${block.type}" Block, not a Custom Block`
      );
    }
    const nextMap = new Map<string, unknown>(Object.entries(block.props.data));
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) {
        nextMap.delete(k);
      } else if (v !== undefined) {
        nextMap.set(k, v);
      }
    }
    const nextData = Object.fromEntries(nextMap);
    const result = editor.apply(
      {
        blockId,
        props: { data: nextData },
        type: "updateBlockProps",
      },
      applyOptions
    );
    if (result.ok) {
      reconcileSelection();
      notify();
    }
    return result;
  };

  const controller: EditorController = {
    apply: (command, applyOptions) => {
      const editor = requireBlocks();
      if (!editor) {
        return refusal(
          "invalidCommand",
          "Cannot apply a Blocks Command to an HtmlDocument"
        );
      }
      const result = applyForActiveLocale(editor, command, applyOptions);
      if (result.ok) {
        reconcileSelection();
        notify();
      }
      return result;
    },

    applyAll: (commands, applyOptions) => {
      const editor = requireBlocks();
      if (!editor) {
        return refusal(
          "invalidCommand",
          "Cannot apply Blocks Commands to an HtmlDocument"
        );
      }
      const beforeOps = pendingBlockOps.length;
      const effective = rewriteCommandsForLocale(
        editor.getDocument(),
        locale,
        commands
      );
      const result = editor.applyAll(effective, applyOptions);
      if (result.ok && pendingBlockOps.length > beforeOps) {
        reconcileSelection();
        notify();
      }
      return result;
    },

    applyHtml: (command, applyOptions) => {
      if (!htmlEditor) {
        return {
          code: "invalidCommand",
          ok: false,
          reason: "Cannot apply an HtmlCommand to a BlocksDocument",
        };
      }
      const result = htmlEditor.apply(command, applyOptions);
      if (result.ok) {
        notify();
      }
      return result;
    },

    applyRemote: (operations) => {
      if (htmlEditor) {
        const result = htmlEditor.applyRemote(
          operations as readonly HtmlOperation[]
        );
        if (result.ok && result.appliedCount > 0) {
          notify();
        }
        return result;
      }
      const editor = blocksEditor as Editor;
      const result = editor.applyRemote(operations as readonly Operation[]);
      if (result.ok && result.appliedCount > 0) {
        reconcileSelection();
        notify();
      }
      return result;
    },

    clearDrafts: () => {
      if (Object.keys(drafts).length === 0) {
        return;
      }
      drafts = {};
      notify();
    },

    clearPhoneOverride: (target, key, applyOptions) => {
      const editor = requireBlocks();
      if (!editor) {
        return refusal(
          "invalidCommand",
          "Cannot update Phone overrides on an HtmlDocument"
        );
      }
      const resolved = targetPropsRecord(editor.getDocument(), target);
      if (!resolved) {
        return missingTargetRefusal(target);
      }
      const existingPhone = (resolved.props.phone ?? {}) as Record<
        string,
        unknown
      >;
      if (!Object.hasOwn(existingPhone, key)) {
        return refusal("unchanged", `No Phone override is set for "${key}"`);
      }
      return applyPatchToTarget(
        target,
        { phone: omitPhoneKey(existingPhone, key) },
        applyOptions
      );
    },

    commitDraft: (draftKey, commit) => {
      deferNotifyDepth += 1;
      let result: ApplyResult;
      try {
        result = commit();
        if (result.ok || result.code === "unchanged") {
          if (Object.hasOwn(drafts, draftKey)) {
            const { [draftKey]: _removed, ...rest } = drafts;
            drafts = rest;
            deferredNotifyPending = true;
          }
        } else {
          const current = Object.hasOwn(drafts, draftKey)
            ? drafts[draftKey]
            : undefined;
          drafts = {
            ...drafts,
            [draftKey]: {
              error: result.reason,
              text: current?.text ?? "",
            },
          };
          deferredNotifyPending = true;
        }
      } finally {
        deferNotifyDepth -= 1;
        if (deferNotifyDepth === 0 && deferredNotifyPending) {
          deferredNotifyPending = false;
          flushListeners();
        }
      }
      return result;
    },

    copySelected: () => {
      const editor = requireBlocks();
      if (!(editor && selection)) {
        return null;
      }
      const doc = editor.getDocument();
      if ("blockId" in selection) {
        const block = findBlock(doc, selection.blockId);
        return block ? serializeClipboard({ block }) : null;
      }
      if ("rowId" in selection) {
        const row = findRow(doc, selection.rowId);
        return row ? serializeClipboard({ row }) : null;
      }
      return null;
    },

    deleteSelected: (applyOptions) => {
      const editor = requireBlocks();
      if (!(editor && selection)) {
        return refusal("unchanged", "Nothing is selected to delete");
      }
      const doc = editor.getDocument();
      if ("blockId" in selection) {
        const pos = findBlockPosition(doc, selection.blockId);
        if (!pos) {
          return refusal("noSuchBlock", "Selected Block was not found");
        }
        const col = findColumn(doc, pos.columnId);
        const neighbor =
          col?.blocks[pos.index + 1] ?? col?.blocks[pos.index - 1];
        const nextSelection: SelectionTarget | null = neighbor
          ? { blockId: neighbor.id }
          : { columnId: pos.columnId };
        const result = editor.apply(
          {
            blockId: selection.blockId,
            type: "removeBlock",
          },
          applyOptions
        );
        if (result.ok) {
          selection = isTargetValid(editor.getDocument(), nextSelection)
            ? nextSelection
            : null;
          notify();
        }
        return result;
      }
      if ("rowId" in selection) {
        const rowIndex = findRowIndex(doc, selection.rowId);
        if (rowIndex < 0) {
          return refusal("noSuchRow", "Selected Row was not found");
        }
        const neighborRow = doc.rows[rowIndex + 1] ?? doc.rows[rowIndex - 1];
        const nextSelection: SelectionTarget | null = neighborRow
          ? { rowId: neighborRow.id }
          : null;
        const result = editor.apply(
          {
            rowId: selection.rowId,
            type: "removeRow",
          },
          applyOptions
        );
        if (result.ok) {
          selection = isTargetValid(editor.getDocument(), nextSelection)
            ? nextSelection
            : null;
          notify();
        }
        return result;
      }
      return refusal("invalidCommand", "Columns cannot be deleted directly");
    },

    duplicateSelected: (applyOptions) => {
      const editor = requireBlocks();
      if (!(editor && selection)) {
        return refusal("unchanged", "Nothing is selected to duplicate");
      }
      const doc = editor.getDocument();
      if ("blockId" in selection) {
        const pos = findBlockPosition(doc, selection.blockId);
        if (!pos) {
          return refusal("noSuchBlock", "Selected Block was not found");
        }
        return insertBlockImpl(
          pos.block.type,
          structuredClone(pos.block.props) as NewBlockProps<
            typeof pos.block.type
          >,
          {
            ...applyOptions,
            at: { columnId: pos.columnId, index: pos.index + 1 },
            select: true,
          }
        );
      }
      if ("rowId" in selection) {
        const rowIndex = findRowIndex(doc, selection.rowId);
        const row = doc.rows[rowIndex];
        if (!row) {
          return refusal("noSuchRow", "Selected Row was not found");
        }
        return insertRowImpl(
          rowLayoutOf(row) ?? equalLayoutFor(row.columns.length),
          {
            ...applyOptions,
            columns: stripIdsFromRow(row),
            index: rowIndex + 1,
            props: structuredClone(row.props),
            select: true,
          }
        );
      }
      return refusal("invalidCommand", "Columns cannot be duplicated directly");
    },

    getCustomFieldValue: (blockId, key) => {
      const editor = requireBlocks();
      if (!editor) {
        return;
      }
      const block = findBlock(editor.getDocument(), blockId);
      if (!block || block.type !== "custom") {
        return;
      }
      return Object.hasOwn(block.props.data, key)
        ? block.props.data[key]
        : undefined;
    },

    getDevice: () => device,

    getDocument: currentDocument,

    getDraft: (draftKey) =>
      Object.hasOwn(drafts, draftKey) ? drafts[draftKey] : undefined,

    getFieldValue: (target, key) => {
      const editor = requireBlocks();
      if (!editor) {
        return EMPTY_FIELD_STATE;
      }
      const baseDoc = editor.getDocument();
      const doc = locale ? resolveDocumentLocale(baseDoc, locale) : baseDoc;
      const resolved = targetPropsRecord(doc, target);
      if (!resolved) {
        return EMPTY_FIELD_STATE;
      }
      const value = Object.hasOwn(resolved.props, key)
        ? resolved.props[key]
        : undefined;
      const supportsPhone = resolved.phoneKeys.includes(key);
      const phoneRecord = resolved.props.phone as
        | Record<string, unknown>
        | undefined;
      const hasPhoneOverride =
        supportsPhone &&
        phoneRecord !== undefined &&
        Object.hasOwn(phoneRecord, key);
      const isPhoneOverride = device === "phone" && hasPhoneOverride;
      return {
        effectiveValue: isPhoneOverride ? phoneRecord[key] : value,
        isPhoneOverride,
        supportsPhone,
        value,
      };
    },

    getLocale: () => locale,

    getResolvedDocument: () => {
      const doc = currentDocument();
      if (isHtmlDocument(doc) || !locale) {
        return doc;
      }
      return resolveDocumentLocale(doc, locale);
    },

    getSelection: () => (selection ? { ...selection } : null),

    getSnapshot: () => {
      snapshot ??= makeSnapshot();
      return snapshot;
    },

    insertBlock: insertBlockImpl,

    insertCustomBlock: (customType, data, opts) => {
      const defaults = getBlockDefaults("custom", {
        customBlocks,
        customType,
      });
      return insertBlockImpl(
        "custom",
        {
          customType,
          data: { ...defaults.data, ...data },
        },
        opts
      );
    },

    insertRow: insertRowImpl,

    load: (nextDocument) => {
      const loaded = loadDocument(nextDocument);
      if (!loaded.ok) {
        return loaded;
      }
      attachLoaded(loaded);
      notify();
      return loaded;
    },

    moveSelected: (direction, applyOptions) => {
      const editor = requireBlocks();
      if (!(editor && selection)) {
        return refusal("unchanged", "Nothing is selected to move");
      }
      const doc = editor.getDocument();
      const delta = direction === "up" ? -1 : 1;
      if ("blockId" in selection) {
        const pos = findBlockPosition(doc, selection.blockId);
        if (!pos) {
          return refusal("noSuchBlock", "Selected Block was not found");
        }
        const col = findColumn(doc, pos.columnId);
        const targetIndex = pos.index + delta;
        if (!col || targetIndex < 0 || targetIndex >= col.blocks.length) {
          return refusal(
            "unchanged",
            "Block is already at that edge of its Column"
          );
        }
        const result = editor.apply(
          {
            blockId: selection.blockId,
            columnId: pos.columnId,
            index: targetIndex,
            type: "moveBlock",
          },
          applyOptions
        );
        if (result.ok) {
          notify();
        }
        return result;
      }
      if ("rowId" in selection) {
        const rowIndex = findRowIndex(doc, selection.rowId);
        const targetIndex = rowIndex + delta;
        if (rowIndex < 0 || targetIndex < 0 || targetIndex >= doc.rows.length) {
          return refusal(
            "unchanged",
            "Row is already at that edge of the email"
          );
        }
        const result = editor.apply(
          {
            index: targetIndex,
            rowId: selection.rowId,
            type: "moveRow",
          },
          applyOptions
        );
        if (result.ok) {
          notify();
        }
        return result;
      }
      return refusal("invalidCommand", "Columns cannot be moved directly");
    },

    pasteAfterSelection: (json, applyOptions) => {
      const editor = requireBlocks();
      if (!editor) {
        return refusal("invalidCommand", "Cannot paste into an HtmlDocument");
      }
      const parsed = parseClipboard(json);
      if (!parsed.ok) {
        return parsed;
      }
      if ("block" in parsed) {
        return insertBlockImpl(
          parsed.block.type,
          structuredClone(parsed.block.props) as NewBlockProps<
            typeof parsed.block.type
          >,
          { ...applyOptions, select: true }
        );
      }
      return insertRowImpl(
        rowLayoutOf(parsed.row) ?? equalLayoutFor(parsed.row.columns.length),
        {
          ...applyOptions,
          columns: stripIdsFromRow(parsed.row),
          props: structuredClone(parsed.row.props),
          select: true,
        }
      );
    },

    redo: () => {
      const stepped = htmlEditor
        ? htmlEditor.redo()
        : (blocksEditor as Editor).redo();
      if (stepped) {
        drafts = {};
        reconcileSelection();
        notify();
      }
      return stepped;
    },

    revertDraft: (draftKey) => {
      if (!Object.hasOwn(drafts, draftKey)) {
        return;
      }
      const { [draftKey]: _removed, ...rest } = drafts;
      drafts = rest;
      notify();
    },

    select: (target) => {
      if (target !== null && blocksEditor) {
        if (!isTargetValid(blocksEditor.getDocument(), target)) {
          return;
        }
      } else if (target !== null && !blocksEditor) {
        return;
      }
      if (sameSelection(selection, target)) {
        return;
      }
      selection = target ? { ...target } : null;
      notify();
    },

    setCustomFieldValue: (blockId, key, value, applyOptions) =>
      updateCustomDataImpl(
        blockId,
        { [key]: value === undefined ? null : value },
        applyOptions
      ),

    setDevice: (nextDevice) => {
      if (nextDevice === device) {
        return;
      }
      device = nextDevice;
      notify();
    },

    setDraft: (draftKey, text) => {
      drafts = {
        ...drafts,
        [draftKey]: { text },
      };
      notify();
    },

    setFieldValue: (target, key, value, applyOptions) => {
      const editor = requireBlocks();
      if (!editor) {
        return refusal(
          "invalidCommand",
          "Cannot update fields on an HtmlDocument"
        );
      }
      const resolved = targetPropsRecord(editor.getDocument(), target);
      if (!resolved) {
        return missingTargetRefusal(target);
      }
      if (
        device === "phone" &&
        target !== "email" &&
        target !== "emailStyle" &&
        resolved.phoneKeys.includes(key)
      ) {
        const existingPhone = (resolved.props.phone ?? {}) as Record<
          string,
          unknown
        >;
        if (value === null || value === undefined) {
          return applyPatchToTarget(
            target,
            { phone: omitPhoneKey(existingPhone, key) },
            applyOptions
          );
        }
        return applyPatchToTarget(
          target,
          { phone: { ...existingPhone, [key]: value } },
          applyOptions
        );
      }
      return applyPatchToTarget(
        target,
        { [key]: value === undefined ? null : value },
        applyOptions
      );
    },

    setLocale: (nextLocale) => {
      if (!blocksEditor) {
        return;
      }
      const trimmed = nextLocale?.trim();
      if (trimmed && !isValidSchema(localeKeySchema, trimmed)) {
        return;
      }
      const normalized = trimmed || undefined;
      if (normalized === locale) {
        return;
      }
      locale = normalized;
      drafts = {};
      notify();
    },

    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    subscribeHtmlOperations: (listener) => {
      htmlOpListeners.add(listener);
      return () => {
        htmlOpListeners.delete(listener);
      };
    },

    subscribeOperations: (listener) => {
      opListeners.add(listener);
      return () => {
        opListeners.delete(listener);
      };
    },

    undo: () => {
      const stepped = htmlEditor
        ? htmlEditor.undo()
        : (blocksEditor as Editor).undo();
      if (stepped) {
        drafts = {};
        reconcileSelection();
        notify();
      }
      return stepped;
    },

    updateCustomData: updateCustomDataImpl,
  };

  return controller;
};
