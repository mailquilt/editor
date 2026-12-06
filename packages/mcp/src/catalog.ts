import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { BLOCK_TYPES, ROW_LAYOUTS } from "@mailquilt/core";
import type { BlockType, RowLayout } from "@mailquilt/core";

export type JsonSchemaObject = Record<string, unknown>;

export interface BlockTypeCatalogEntry {
  readonly type: BlockType | string;
  readonly label: string;
  readonly requiredProps: readonly string[];
  readonly propNames: readonly string[];
  readonly propsSchema: JsonSchemaObject | null;
}

export interface BlockCatalog {
  readonly documentVersion: number | null;
  readonly schemaId: string | null;
  readonly rowLayouts: readonly RowLayout[];
  readonly blockTypes: readonly BlockTypeCatalogEntry[];
  readonly rowPropsSchema: JsonSchemaObject | null;
  readonly columnPropsSchema: JsonSchemaObject | null;
  readonly settingsSchema: JsonSchemaObject | null;
}

const require = createRequire(import.meta.url);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Loads the live JSON Schema published by `@mailquilt/core/schema.json`. */
export const loadCoreJsonSchema = (): JsonSchemaObject => {
  const schemaPath = require.resolve("@mailquilt/core/schema.json");
  const raw = readFileSync(schemaPath, "utf-8");
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) {
    throw new Error("@mailquilt/core/schema.json did not export an object.");
  }
  return parsed;
};

const getNestedRecord = (
  root: Record<string, unknown> | undefined,
  keys: readonly string[]
): Record<string, unknown> | undefined => {
  let cursor: unknown = root;
  for (const key of keys) {
    if (!isRecord(cursor)) {
      return undefined;
    }
    cursor = cursor[key];
  }
  return isRecord(cursor) ? cursor : undefined;
};

const extractBlockSchemas = (
  schema: JsonSchemaObject
): Map<string, JsonSchemaObject> => {
  const result = new Map<string, JsonSchemaObject>();
  const blockItems = getNestedRecord(schema, [
    "properties",
    "rows",
    "items",
    "properties",
    "columns",
    "items",
    "properties",
    "blocks",
    "items",
  ]);
  const variants = blockItems?.oneOf;
  if (!Array.isArray(variants)) {
    return result;
  }

  for (const variant of variants) {
    if (!isRecord(variant) || !isRecord(variant.properties)) {
      continue;
    }
    const typeSchema = variant.properties.type;
    const propsSchema = variant.properties.props;
    if (
      isRecord(typeSchema) &&
      typeof typeSchema.const === "string" &&
      isRecord(propsSchema)
    ) {
      result.set(typeSchema.const, propsSchema);
    }
  }

  return result;
};

const stringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

/**
 * Builds the live Block, Row layout, and JSON Schema catalog directly from
 * `@mailquilt/core` (`BLOCK_TYPES`, `ROW_LAYOUTS`, `@mailquilt/core/schema.json`).
 */
export const buildBlockCatalog = (filterBlockType?: string): BlockCatalog => {
  const schema = loadCoreJsonSchema();
  const blockSchemas = extractBlockSchemas(schema);

  const versionSchema = getNestedRecord(schema, ["properties", "version"]);
  const documentVersion =
    typeof versionSchema?.const === "number" ? versionSchema.const : null;
  const schemaId = typeof schema.$id === "string" ? schema.$id : null;

  const allEntries: BlockTypeCatalogEntry[] = BLOCK_TYPES.map(
    ({ label, type }) => {
      const propsSchema = blockSchemas.get(type) ?? null;
      const propProperties =
        propsSchema && isRecord(propsSchema.properties)
          ? Object.keys(propsSchema.properties)
          : [];
      const requiredProps = propsSchema
        ? stringArray(propsSchema.required)
        : [];
      return {
        label,
        propNames: propProperties,
        propsSchema,
        requiredProps,
        type,
      };
    }
  );

  // Also surface any extra block types present in schema.json even if not yet
  // reflected in BLOCK_TYPES.
  const knownTypes = new Set<string>(allEntries.map(({ type }) => type));
  for (const [type, propsSchema] of blockSchemas.entries()) {
    if (knownTypes.has(type)) {
      continue;
    }
    const propProperties = isRecord(propsSchema.properties)
      ? Object.keys(propsSchema.properties)
      : [];
    allEntries.push({
      label: type,
      propNames: propProperties,
      propsSchema,
      requiredProps: stringArray(propsSchema.required),
      type,
    });
  }

  const blockTypes =
    filterBlockType === undefined
      ? allEntries
      : allEntries.filter(({ type }) => type === filterBlockType);

  const rowPropsSchema =
    getNestedRecord(schema, [
      "properties",
      "rows",
      "items",
      "properties",
      "props",
    ]) ?? null;
  const columnPropsSchema =
    getNestedRecord(schema, [
      "properties",
      "rows",
      "items",
      "properties",
      "columns",
      "items",
      "properties",
      "props",
    ]) ?? null;
  const settingsSchema =
    getNestedRecord(schema, ["properties", "settings"]) ?? null;

  return {
    blockTypes,
    columnPropsSchema,
    documentVersion,
    rowLayouts: [...ROW_LAYOUTS],
    rowPropsSchema,
    schemaId,
    settingsSchema,
  };
};
