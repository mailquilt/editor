import * as v from "valibot";

import { blockDefinitions } from "./blocks.js";
import { columnPropsSchema } from "./column-settings.js";
import { BUILTIN_CUSTOM_BLOCKS } from "./countdown-block.js";
import { resolveCustomBlockMap } from "./custom-blocks.js";
import type { CustomBlockDefinition } from "./custom-blocks.js";
import type { Block, BlocksDocument } from "./document.js";
import {
  emailSettingsSchema,
  htmlEmailSettingsSchema,
} from "./email-settings.js";
import type { HtmlOperation } from "./html-document.js";
import {
  blockSchema,
  columnSchema,
  copyData,
  rowSchema,
} from "./load-document.js";
import { findBlock } from "./operations.js";
import type { Operation } from "./operations.js";
import { rowPropsSchema } from "./row-settings.js";
import { translationsMapSchema } from "./translations.js";
import { describeIssues } from "./validation.js";
import { plainObject } from "./value-schemas.js";

/** Where a subscribed change came from, so transports don't echo remote edits back. */
export type ChangeOrigin = "local" | "redo" | "remote" | "undo";

/** Metadata passed as the second argument to `subscribe()` listeners. */
export interface ChangeMeta {
  readonly origin: ChangeOrigin;
}

/** Why `applyRemote()` refused a remote Operation batch. */
export type RemoteRefusalCode =
  | "conflict"
  | "invalidDocument"
  | "invalidOperation";

/** Result of applying a remote Operation batch via `Editor.applyRemote()` or `HtmlEditor.applyRemote()`. */
export type ApplyRemoteResult =
  | { readonly appliedCount: number; readonly ok: true }
  | {
      readonly code: RemoteRefusalCode;
      readonly ok: false;
      readonly reason: string;
    };

/** Result of validating an untrusted remote `Operation[]` payload. */
export type LoadOperationsResult =
  | { readonly ok: true; readonly operations: Operation[] }
  | { readonly ok: false; readonly reason: string };

/** Result of validating an untrusted remote `HtmlOperation[]` payload. */
export type LoadHtmlOperationsResult =
  | { readonly ok: true; readonly operations: HtmlOperation[] }
  | { readonly ok: false; readonly reason: string };

/** What a remote collaborator currently has selected or focused in the editor. */
export type PresenceTarget =
  | { readonly type: "email" }
  | { readonly type: "html" }
  | { readonly rowId: string; readonly type: "row" }
  | { readonly columnId: string; readonly type: "column" }
  | { readonly blockId: string; readonly type: "block" };

/** Live presence state for one remote collaborator (host-owned, never saved in EmailDocument). */
export interface CollaboratorPresence {
  readonly userId: string;
  readonly name: string;
  readonly color: string;
  readonly avatarUrl?: string | undefined;
  readonly target?: PresenceTarget | undefined;
  readonly editing?: boolean | undefined;
  readonly mode?: "check" | "edit" | undefined;
  readonly updatedAt?: number | undefined;
}

/** Where a review comment thread is anchored (uses stable Row/Block IDs). */
export type CommentTarget =
  | { readonly type: "email" }
  | { readonly rowId: string; readonly type: "row" }
  | { readonly blockId: string; readonly type: "block" };

/** Person who authored or resolved a review comment. */
export interface CommentAuthor {
  readonly id: string;
  readonly name: string;
  readonly avatarUrl?: string | undefined;
  readonly color?: string | undefined;
}

/** Single message inside a review comment thread. */
export interface CommentMessage {
  readonly id: string;
  readonly author: CommentAuthor;
  readonly body: string;
  readonly createdAt: string;
  readonly editedAt?: string | undefined;
}

/** Threaded review comment anchored to an email, Row, or Block (host-owned, never saved in EmailDocument). */
export interface CommentThread {
  readonly id: string;
  readonly target: CommentTarget;
  readonly resolved: boolean;
  readonly resolvedBy?: CommentAuthor | undefined;
  readonly resolvedAt?: string | undefined;
  readonly messages: readonly CommentMessage[];
}

const idSchema = v.pipe(v.string(), v.nonEmpty());
const indexSchema = v.pipe(v.number(), v.integer(), v.minValue(0));

const blockPositionSchema = v.strictObject({
  columnId: idSchema,
  index: indexSchema,
});

const insertRowOpSchema = v.strictObject({
  at: v.strictObject({ index: indexSchema }),
  row: rowSchema,
  type: v.literal("insert"),
});

const insertColumnOpSchema = v.strictObject({
  at: v.strictObject({ index: indexSchema, rowId: idSchema }),
  column: columnSchema,
  type: v.literal("insert"),
});

const insertBlockOpSchema = v.strictObject({
  at: blockPositionSchema,
  block: blockSchema,
  type: v.literal("insert"),
});

const removeRowOpSchema = v.strictObject({
  at: v.strictObject({ index: indexSchema }),
  row: rowSchema,
  type: v.literal("remove"),
});

const removeColumnOpSchema = v.strictObject({
  at: v.strictObject({ index: indexSchema, rowId: idSchema }),
  column: columnSchema,
  type: v.literal("remove"),
});

const removeBlockOpSchema = v.strictObject({
  at: blockPositionSchema,
  block: blockSchema,
  type: v.literal("remove"),
});

const moveBlockOpSchema = v.strictObject({
  blockId: idSchema,
  from: blockPositionSchema,
  to: blockPositionSchema,
  type: v.literal("move"),
});

const moveRowOpSchema = v.strictObject({
  from: v.strictObject({ index: indexSchema }),
  rowId: idSchema,
  to: v.strictObject({ index: indexSchema }),
  type: v.literal("move"),
});

const setEmailSettingsOpSchema = v.strictObject({
  emailSettings: v.literal(true),
  previousProps: emailSettingsSchema,
  props: emailSettingsSchema,
  type: v.literal("setProps"),
});

const setRowPropsOpSchema = v.strictObject({
  previousProps: v.pipe(v.unknown(), plainObject, rowPropsSchema),
  props: v.pipe(v.unknown(), plainObject, rowPropsSchema),
  rowId: idSchema,
  type: v.literal("setProps"),
});

const setColumnPropsOpSchema = v.strictObject({
  columnId: idSchema,
  previousProps: v.pipe(v.unknown(), plainObject, columnPropsSchema),
  props: v.pipe(v.unknown(), plainObject, columnPropsSchema),
  type: v.literal("setProps"),
});

const setBlockPropsOpSchema = v.strictObject({
  blockId: idSchema,
  previousProps: v.pipe(v.unknown(), plainObject),
  props: v.pipe(v.unknown(), plainObject),
  type: v.literal("setProps"),
});

const setColumnWidthOpSchema = v.strictObject({
  columnId: idSchema,
  previousWidth: v.pipe(v.number(), v.minValue(1), v.maxValue(100)),
  type: v.literal("setColumnWidth"),
  width: v.pipe(v.number(), v.minValue(1), v.maxValue(100)),
});

const setTranslationsOpSchema = v.strictObject({
  previousTranslations: v.optional(translationsMapSchema),
  translations: v.optional(translationsMapSchema),
  type: v.literal("setTranslations"),
});

const operationSchema = v.union([
  insertRowOpSchema,
  insertColumnOpSchema,
  insertBlockOpSchema,
  removeRowOpSchema,
  removeColumnOpSchema,
  removeBlockOpSchema,
  moveBlockOpSchema,
  moveRowOpSchema,
  setEmailSettingsOpSchema,
  setRowPropsOpSchema,
  setColumnPropsOpSchema,
  setBlockPropsOpSchema,
  setColumnWidthOpSchema,
  setTranslationsOpSchema,
]);

const htmlOperationSchema = v.variant("type", [
  v.strictObject({
    html: v.string(),
    previousHtml: v.string(),
    type: v.literal("setHtml"),
  }),
  v.strictObject({
    previousSettings: htmlEmailSettingsSchema,
    settings: htmlEmailSettingsSchema,
    type: v.literal("setHtmlSettings"),
  }),
]);

export interface ValidateOperationsOptions {
  /** Custom Block definitions used to validate `custom` Block payloads. */
  readonly customBlocks?: readonly CustomBlockDefinition[] | undefined;
}

const validateCustomBlockPayload = (
  block: Block,
  customBlockMap: ReadonlyMap<string, CustomBlockDefinition>
): string | undefined => {
  if (block.type !== "custom") {
    return undefined;
  }
  const definition = customBlockMap.get(block.props.customType);
  if (!definition?.validate) {
    return undefined;
  }
  const result = definition.validate(block.props.data);
  return result.ok ? undefined : result.reason;
};

const validateInsertedBlocks = (
  operation: Operation,
  customBlockMap: ReadonlyMap<string, CustomBlockDefinition>
): string | undefined => {
  if (operation.type !== "insert") {
    return undefined;
  }
  if ("block" in operation) {
    return validateCustomBlockPayload(operation.block, customBlockMap);
  }
  if ("column" in operation) {
    for (const block of operation.column.blocks) {
      const error = validateCustomBlockPayload(block, customBlockMap);
      if (error) {
        return error;
      }
    }
    return undefined;
  }
  for (const column of operation.row.columns) {
    for (const block of column.blocks) {
      const error = validateCustomBlockPayload(block, customBlockMap);
      if (error) {
        return error;
      }
    }
  }
  return undefined;
};

/**
 * Validates one untrusted remote `Operation` against Mailquilt's strict
 * schemas, returning a deep-copied `Operation` on success.
 */
export const validateOperation = (
  raw: unknown,
  options?: ValidateOperationsOptions
):
  | { readonly ok: true; readonly operation: Operation }
  | { readonly ok: false; readonly reason: string } => {
  let copied: unknown;
  try {
    copied = copyData(raw);
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
  const parsed = v.safeParse(operationSchema, copied);
  if (!parsed.success) {
    return { ok: false, reason: describeIssues(parsed.issues) };
  }
  const operation = parsed.output as Operation;
  const customBlockMap = resolveCustomBlockMap(
    options?.customBlocks,
    BUILTIN_CUSTOM_BLOCKS
  );
  const customError = validateInsertedBlocks(operation, customBlockMap);
  if (customError) {
    return { ok: false, reason: customError };
  }
  return { ok: true, operation };
};

/**
 * Validates an untrusted array of remote `Operation`s against Mailquilt's
 * strict document schemas before applying them to an `Editor`.
 */
export const loadOperations = (
  raw: unknown,
  options?: ValidateOperationsOptions
): LoadOperationsResult => {
  if (!Array.isArray(raw)) {
    return { ok: false, reason: "Expected an array of Operations" };
  }
  const operations: Operation[] = [];
  for (const [index, entry] of raw.entries()) {
    const validated = validateOperation(entry, options);
    if (!validated.ok) {
      return {
        ok: false,
        reason: `operations[${index}]: ${validated.reason}`,
      };
    }
    operations.push(validated.operation);
  }
  return { ok: true, operations };
};

/**
 * Validates an untrusted array of remote `HtmlOperation`s before applying them
 * to an `HtmlEditor`.
 */
export const loadHtmlOperations = (raw: unknown): LoadHtmlOperationsResult => {
  if (!Array.isArray(raw)) {
    return { ok: false, reason: "Expected an array of HtmlOperations" };
  }
  const operations: HtmlOperation[] = [];
  for (const [index, entry] of raw.entries()) {
    let copied: unknown;
    try {
      copied = copyData(entry);
    } catch (error) {
      return {
        ok: false,
        reason: `operations[${index}]: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    const parsed = v.safeParse(htmlOperationSchema, copied);
    if (!parsed.success) {
      return {
        ok: false,
        reason: `operations[${index}]: ${describeIssues(parsed.issues)}`,
      };
    }
    operations.push(parsed.output as HtmlOperation);
  }
  return { ok: true, operations };
};

/**
 * Validates `setProps` targeting a Block against that Block's actual `type`
 * schema (and any custom Block validator) in `document`.
 */
export const validateBlockPropsForDocument = (
  document: BlocksDocument,
  operation: Operation,
  customBlocks?: readonly CustomBlockDefinition[]
): string | undefined => {
  if (operation.type !== "setProps" || !("blockId" in operation)) {
    return undefined;
  }
  const block = findBlock(document, operation.blockId);
  if (!block) {
    return undefined;
  }
  const def = blockDefinitions.get(block.type);
  if (!def) {
    return `Unknown Block type "${block.type}"`;
  }
  const parsedProps = v.safeParse(def.schema, operation.props);
  if (!parsedProps.success) {
    return `Block "${operation.blockId}" props: ${describeIssues(parsedProps.issues)}`;
  }
  const parsedPrev = v.safeParse(def.schema, operation.previousProps);
  if (!parsedPrev.success) {
    return `Block "${operation.blockId}" previousProps: ${describeIssues(parsedPrev.issues)}`;
  }
  if (block.type === "custom") {
    const customBlockMap = resolveCustomBlockMap(
      customBlocks,
      BUILTIN_CUSTOM_BLOCKS
    );
    return validateCustomBlockPayload(
      { ...block, props: parsedProps.output } as unknown as Block,
      customBlockMap
    );
  }
  return undefined;
};
