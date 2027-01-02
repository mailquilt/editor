import * as v from "valibot";

import type { Block, BlocksDocument, Row } from "./document.js";
import { createId } from "./document.js";
import { omitFromJsonSchema } from "./validation.js";

/** Built-in ESP syntaxes supported for Merge Tag and dynamic rule output. */
export const BUILTIN_MERGE_TAG_SYNTAXES = [
  "handlebars",
  "liquid",
  "mailchimp",
  "jinja",
] as const;

export type BuiltinMergeTagSyntax = (typeof BUILTIN_MERGE_TAG_SYNTAXES)[number];

/** Custom Merge Tag delimiter pair and optional ESP dialect hooks for proprietary sending tools. */
export interface CustomMergeTagSyntax {
  readonly open: string;
  readonly close: string;
  /** Formats a Merge Tag with an optional fallback value. Falls back to `${open}${name}${close}` when omitted. */
  readonly formatMergeTag?:
    | ((name: string, fallback?: string) => string)
    | undefined;
  /** Formats opening and closing tags for a Display Condition. Return `undefined` to flag as unsupported. */
  readonly formatCondition?:
    | ((
        condition: DisplayCondition
      ) => { readonly open: string; readonly close: string } | undefined)
    | undefined;
  /** Formats opening and closing tags for a Repeating Row Loop. Return `undefined` to flag as unsupported. */
  readonly formatLoop?:
    | ((
        loop: RowLoop
      ) => { readonly open: string; readonly close: string } | undefined)
    | undefined;
}

export type MergeTagSyntax = BuiltinMergeTagSyntax | CustomMergeTagSyntax;

export const mergeTagSyntaxSchema = v.picklist(BUILTIN_MERGE_TAG_SYNTAXES);

/** Structured operators for Display Conditions. */
export const CONDITION_OPERATORS = [
  "equals",
  "notEquals",
  "contains",
  "notContains",
  "exists",
  "notExists",
  "gt",
  "lt",
] as const;

export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

/** One structured comparison inside a Display Condition. */
export interface ConditionRule {
  field: string;
  operator: ConditionOperator;
  value?: string | number | boolean;
}

/** Structured visibility rule on a Row or Block (never raw template syntax). */
export interface DisplayCondition {
  match: "all" | "any";
  rules: ConditionRule[];
}

/** Structured repeating loop on a Row. */
export interface RowLoop {
  collection: string;
  itemAlias: string;
}

/**
 * Governance lock settings on a Row or Block.
 * - `design: true` locks layout, styling, moving, deleting, and dynamic rules while still allowing content edits.
 * - `content: true` locks text, links, images, and other content edits.
 * Setting both `{ content: true, design: true }` makes the item read-only.
 */
export interface LockConfig {
  content?: boolean;
  design?: boolean;
}

/** A sample recipient profile used to evaluate Merge Tags, Conditions, and Loops in Check Mode or server preview. */
export interface TestPersona {
  id: string;
  name: string;
  description?: string;
  values: Record<string, unknown>;
}

/** Safe dotted variable path such as `plan` or `order.items`. */
const PATH_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*$/u;

/** Safe single identifier such as `item`. */
const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/u;

const MAX_CONDITION_RULES = 10;
const MAX_PATH_LENGTH = 120;
const MAX_SYNCED_ID_LENGTH = 128;
const MAX_SYNCED_NAME_LENGTH = 120;

const pathSchema = v.pipe(
  v.string(),
  v.nonEmpty(),
  v.maxLength(MAX_PATH_LENGTH),
  v.regex(
    PATH_PATTERN,
    "Must be a variable path using letters, numbers, underscores, and dots"
  )
);

const identifierSchema = v.pipe(
  v.string(),
  v.nonEmpty(),
  v.maxLength(64),
  v.regex(
    IDENTIFIER_PATTERN,
    "Must be an identifier using letters, numbers, and underscores"
  )
);

const finiteNumberSchema = v.pipe(
  v.number(),
  omitFromJsonSchema(
    v.check(
      (value: number) => Number.isFinite(value),
      "Must be a finite number"
    )
  )
);

const conditionRuleSchema: v.GenericSchema<unknown, ConditionRule> =
  v.strictObject({
    field: pathSchema,
    operator: v.picklist(CONDITION_OPERATORS),
    value: v.optional(v.union([v.string(), finiteNumberSchema, v.boolean()])),
  });

export const displayConditionSchema: v.GenericSchema<
  unknown,
  DisplayCondition
> = v.strictObject({
  match: v.picklist(["all", "any"]),
  rules: v.pipe(
    v.array(conditionRuleSchema),
    v.minLength(1),
    v.maxLength(MAX_CONDITION_RULES)
  ),
});

export const rowLoopSchema: v.GenericSchema<unknown, RowLoop> = v.strictObject({
  collection: pathSchema,
  itemAlias: identifierSchema,
});

export const lockConfigSchema: v.GenericSchema<unknown, LockConfig> =
  v.strictObject({
    content: v.optional(v.boolean()),
    design: v.optional(v.boolean()),
  });

export const syncedRowIdSchema = v.pipe(
  v.string(),
  v.nonEmpty(),
  v.maxLength(MAX_SYNCED_ID_LENGTH)
);

export const syncedRowNameSchema = v.pipe(
  v.string(),
  v.nonEmpty(),
  v.maxLength(MAX_SYNCED_NAME_LENGTH)
);

/** Block prop keys that represent editable content (allowed when only `lock.design` is set). */
export const CONTENT_PROP_KEYS: ReadonlySet<string> = new Set([
  "alt",
  "content",
  "data",
  "decorative",
  "href",
  "html",
  "label",
  "links",
  "playThumbnail",
  "rows",
  "src",
  "thumbnail",
  "url",
]);

/** Merges a parent Row's lock with an optional Block's own lock. */
export const effectiveLock = (
  rowLock?: LockConfig,
  blockLock?: LockConfig
): { content: boolean; design: boolean } => ({
  content: Boolean(rowLock?.content || blockLock?.content),
  design: Boolean(rowLock?.design || blockLock?.design),
});

// oxlint-disable-next-line no-control-regex -- Intentionally stripping ASCII control chars from ESP fallback strings.
const FALLBACK_CONTROL_CHARS = /[\u0000-\u001F\u007F]/gu;

const stripUntilFixed = (value: string, pattern: RegExp): string => {
  let current = value;
  for (;;) {
    const next = current.replaceAll(pattern, "");
    if (next === current) {
      return current;
    }
    current = next;
  }
};

const formatLiquidFallback = (fallback: string): string | undefined => {
  // Liquid string literals do not support backslash escaping; choose the outer
  // quote and strip double quotes before stripping Liquid delimiters to a fixed
  // point so quote-split sequences cannot reconstruct tags.
  const base = fallback.replaceAll(FALLBACK_CONTROL_CHARS, "");
  const useSingle = base.includes('"') && !base.includes("'");
  const withoutQuote = useSingle ? base : base.replaceAll('"', "");
  const cleaned = stripUntilFixed(withoutQuote, /\{\{|\}\}|\{%|%\}/gu);
  if (cleaned.length === 0) {
    return undefined;
  }
  return useSingle ? `'${cleaned}'` : `"${cleaned}"`;
};

const formatJinjaFallback = (fallback: string): string | undefined => {
  const cleaned = fallback.replaceAll(FALLBACK_CONTROL_CHARS, "");
  if (cleaned.length === 0) {
    return undefined;
  }
  const escaped = cleaned
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("%", "\\x25")
    .replaceAll("{", "\\x7b")
    .replaceAll("}", "\\x7d");
  return `"${escaped}"`;
};

const formatHandlebarsFallback = (fallback: string): string | undefined => {
  // Strip boundary characters that would merge with `{{else}}` or `{{/if}}`
  // (leading `}` -> `}}}`, trailing `{` -> `{{{`, trailing `\` -> `\{{`).
  const cleaned = stripUntilFixed(
    fallback.replaceAll(FALLBACK_CONTROL_CHARS, ""),
    /\{\{|\}\}/gu
  )
    .replace(/^\}+/u, "")
    .replace(/[{\\]+$/u, "");
  return cleaned.length > 0 ? cleaned : undefined;
};

const formatMailchimpFallback = (fallback: string): string | undefined => {
  // Strip boundary `|` characters that would merge with `*|ELSE:|*` or `*|END:IF|*`.
  const cleaned = stripUntilFixed(
    fallback.replaceAll(FALLBACK_CONTROL_CHARS, ""),
    /\*\||\|\*/gu
  )
    .replace(/^\|+/u, "")
    .replace(/\|+$/u, "");
  return cleaned.length > 0 ? cleaned : undefined;
};

/**
 * Formats a Merge Tag for a target ESP syntax, with an optional fallback value.
 * Defaults to Handlebars (`{{name}}`) when no syntax is supplied.
 */
export const formatMergeTag = (
  name: string,
  options: {
    fallback?: string | undefined;
    syntax?: MergeTagSyntax | undefined;
  } = {}
): string => {
  const { fallback, syntax = "handlebars" } = options;
  const hasFallback = fallback !== undefined && fallback.length > 0;
  if (typeof syntax !== "string") {
    if (typeof syntax.formatMergeTag === "function") {
      return syntax.formatMergeTag(name, hasFallback ? fallback : undefined);
    }
    return `${syntax.open}${name}${syntax.close}`;
  }
  switch (syntax) {
    case "liquid": {
      const literal = hasFallback ? formatLiquidFallback(fallback) : undefined;
      return literal === undefined
        ? `{{ ${name} }}`
        : `{{ ${name} | default: ${literal} }}`;
    }
    case "jinja": {
      const literal = hasFallback ? formatJinjaFallback(fallback) : undefined;
      return literal === undefined
        ? `{{ ${name} }}`
        : `{{ ${name} | default(${literal}) }}`;
    }
    case "mailchimp": {
      const upper = name.toUpperCase();
      const safe = hasFallback ? formatMailchimpFallback(fallback) : undefined;
      return safe === undefined
        ? `*|${upper}|*`
        : `*|IF:${upper}|**|${upper}|**|ELSE:|*${safe}*|END:IF|*`;
    }
    default: {
      const safe = hasFallback ? formatHandlebarsFallback(fallback) : undefined;
      return safe === undefined
        ? `{{${name}}}`
        : `{{#if ${name}}}{{${name}}}{{else}}${safe}{{/if}}`;
    }
  }
};

const BLOCKED_PATH_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** Safely resolves a dotted path such as `order.total` against a plain record. */
export const resolvePathValue = (
  values: Record<string, unknown>,
  path: string
): unknown => {
  const segments = path.split(".");
  if (segments.some((segment) => BLOCKED_PATH_KEYS.has(segment))) {
    return undefined;
  }
  if (Object.hasOwn(values, path)) {
    return values[path];
  }
  let current: unknown = values;
  for (const segment of segments) {
    if (current === null || typeof current !== "object") {
      return undefined;
    }
    const record = current as Record<string, unknown>;
    if (!Object.hasOwn(record, segment)) {
      return undefined;
    }
    current = record[segment];
  }
  return current;
};

const isComparablePrimitive = (
  value: unknown
): value is string | number | boolean =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean";

const valuesEqual = (
  actual: unknown,
  expected: ConditionRule["value"]
): boolean => {
  if (!isComparablePrimitive(actual) || expected === undefined) {
    return false;
  }
  return actual === expected || String(actual) === String(expected);
};

const containsValue = (actual: unknown, expected: unknown): boolean => {
  if (Array.isArray(actual)) {
    return actual.includes(expected);
  }
  if (typeof actual === "string" && expected !== undefined) {
    return actual.toLowerCase().includes(String(expected).toLowerCase());
  }
  return false;
};

const RULE_EVALUATORS: Record<
  ConditionOperator,
  (actual: unknown, expected: ConditionRule["value"]) => boolean
> = {
  contains: containsValue,
  equals: valuesEqual,
  exists: (actual) => actual !== undefined && actual !== null && actual !== "",
  gt: (actual, expected) =>
    typeof actual === "number" &&
    typeof expected === "number" &&
    actual > expected,
  lt: (actual, expected) =>
    typeof actual === "number" &&
    typeof expected === "number" &&
    actual < expected,
  notContains: (actual, expected) => !containsValue(actual, expected),
  notEquals: (actual, expected) => !valuesEqual(actual, expected),
  notExists: (actual) =>
    actual === undefined || actual === null || actual === "",
};

const evaluateRule = (
  rule: ConditionRule,
  values: Record<string, unknown>
): boolean =>
  RULE_EVALUATORS[rule.operator](
    resolvePathValue(values, rule.field),
    rule.value
  );

/** Evaluates a structured Display Condition against a Persona's values. */
export const evaluateCondition = (
  condition: DisplayCondition,
  values: Record<string, unknown>
): boolean =>
  condition.match === "all"
    ? condition.rules.every((rule) => evaluateRule(rule, values))
    : condition.rules.some((rule) => evaluateRule(rule, values));

/** Resolves a RowLoop's collection from a Persona's values (empty array if missing or not an array). */
export const evaluateLoopItems = (
  loop: RowLoop,
  values: Record<string, unknown>
): unknown[] => {
  const resolved = resolvePathValue(values, loop.collection);
  return Array.isArray(resolved) ? resolved : [];
};

/** Clones a Row's columns with fresh IDs while preserving all Block types and props. */
export const cloneRowColumnsWithFreshIds = (sourceRow: Row): Row["columns"] =>
  sourceRow.columns.map((column) => ({
    blocks: column.blocks.map(
      (block) =>
        ({
          id: createId(),
          props: structuredClone(block.props),
          type: block.type,
        }) as Block
    ),
    id: createId(),
    props: structuredClone(column.props),
    width: column.width,
  }));

/**
 * Returns a deep-cloned Row with `syncedRowId` and `syncedRowName` removed from
 * `props`, leaving `lock` and all other properties intact.
 */
export const stripSyncedRowIdentity = (row: Row): Row => {
  const cloned = structuredClone(row);
  delete cloned.props.syncedRowId;
  delete cloned.props.syncedRowName;
  return cloned;
};

/**
 * Returns a deep-cloned BlocksDocument with `syncedRowId` and `syncedRowName`
 * removed from every Row, leaving `lock` and all other properties intact.
 */
export const stripSyncedRowReferences = (
  document: BlocksDocument
): BlocksDocument => {
  const next = structuredClone(document);
  for (const row of next.rows) {
    delete row.props.syncedRowId;
    delete row.props.syncedRowName;
  }
  return next;
};

const collectRowIds = (row: Row, target: Set<string>): void => {
  target.add(row.id);
  for (const column of row.columns) {
    target.add(column.id);
    for (const block of column.blocks) {
      target.add(block.id);
    }
  }
};

const cloneRowColumnsPreservingUniqueIds = (
  sourceRow: Row,
  reservedIds: Set<string>
): Row["columns"] =>
  sourceRow.columns.map((column) => {
    const columnId = reservedIds.has(column.id) ? createId() : column.id;
    reservedIds.add(columnId);
    return {
      blocks: column.blocks.map((block) => {
        const blockId = reservedIds.has(block.id) ? createId() : block.id;
        reservedIds.add(blockId);
        return {
          id: blockId,
          props: structuredClone(block.props),
          type: block.type,
        } as Block;
      }),
      id: columnId,
      props: structuredClone(column.props),
      width: column.width,
    };
  });

/**
 * Pure helper for hosts propagating a Synced Row change across other emails in storage.
 * Replaces every Row matching `syncedRowId` with a fresh-ID clone of `sourceRow`.
 * Pass `{ preserveRowId }` to keep `sourceRow`'s column and block IDs intact on
 * the row being actively edited so editor selection and focus stay attached
 * (regenerating any ID that collides with another row in `document`).
 */
export const applySyncedRowUpdate = (
  document: BlocksDocument,
  syncedRowId: string,
  sourceRow: Row,
  options?: { readonly preserveRowId?: string | undefined }
): BlocksDocument => {
  const next = structuredClone(document);
  const reservedIds = new Set<string>();
  for (const row of next.rows) {
    if (row.props.syncedRowId === syncedRowId) {
      reservedIds.add(row.id);
    } else {
      collectRowIds(row, reservedIds);
    }
  }
  next.rows = next.rows.map((row) => {
    if (row.props.syncedRowId !== syncedRowId) {
      return row;
    }
    const columns =
      options?.preserveRowId !== undefined && row.id === options.preserveRowId
        ? cloneRowColumnsPreservingUniqueIds(sourceRow, reservedIds)
        : cloneRowColumnsWithFreshIds(sourceRow);
    return {
      columns,
      id: row.id,
      props: structuredClone({
        ...sourceRow.props,
        syncedRowId,
      }),
    };
  });
  return next;
};
