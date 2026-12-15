import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import {
  BLOCK_TYPES,
  BUILTIN_CUSTOM_BLOCKS,
  ROW_LAYOUTS,
} from "@mailquilt/core";
import type {
  BlockType,
  CustomBlockDefinition,
  PublicSettingsField,
  RowLayout,
} from "@mailquilt/core";
import { resolveCustomBlockMap } from "@mailquilt/core/internal";

export type JsonSchemaObject = Record<string, unknown>;

export interface BlockTypeCatalogEntry {
  readonly type: BlockType | string;
  readonly label: string;
  readonly requiredProps: readonly string[];
  readonly propNames: readonly string[];
  readonly propsSchema: JsonSchemaObject | null;
}

export interface CustomBlockCatalogEntry {
  readonly type: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly category?: string | undefined;
  readonly defaults: Record<string, unknown>;
  readonly fields: readonly PublicSettingsField[];
}

export interface BlockCatalog {
  readonly documentVersion: number | null;
  readonly schemaId: string | null;
  readonly rowLayouts: readonly RowLayout[];
  readonly blockTypes: readonly BlockTypeCatalogEntry[];
  readonly customBlocks: readonly CustomBlockCatalogEntry[];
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

const blocksBranchOf = (schema: JsonSchemaObject): JsonSchemaObject => {
  if (Array.isArray(schema.oneOf)) {
    const found = schema.oneOf.find(
      (branch) =>
        isRecord(branch) &&
        getNestedRecord(branch, ["properties", "kind"])?.const === "blocks"
    );
    if (isRecord(found)) {
      return found;
    }
  }
  return schema;
};

const extractBlockSchemas = (
  schema: JsonSchemaObject
): Map<string, JsonSchemaObject> => {
  const result = new Map<string, JsonSchemaObject>();
  const blockItems = getNestedRecord(blocksBranchOf(schema), [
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

const DEFS_REF_PREFIX = "#/$defs/";

const resolveSchemaRefs = (
  value: unknown,
  defs: Record<string, unknown> | undefined,
  seen: ReadonlySet<string> = new Set()
): unknown => {
  if (!defs) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveSchemaRefs(item, defs, seen));
  }
  if (!isRecord(value)) {
    return value;
  }
  const ref = value.$ref;
  if (typeof ref === "string" && ref.startsWith(DEFS_REF_PREFIX)) {
    const defName = ref.slice(DEFS_REF_PREFIX.length);
    if (!seen.has(defName) && Object.hasOwn(defs, defName)) {
      const nextSeen = new Set([...seen, defName]);
      return resolveSchemaRefs(defs[defName], defs, nextSeen);
    }
  }
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    out[key] = resolveSchemaRefs(child, defs, seen);
  }
  return out;
};

const dereferenceRecord = (
  node: JsonSchemaObject | null | undefined,
  defs: Record<string, unknown> | undefined
): JsonSchemaObject | null => {
  if (!node) {
    return null;
  }
  const resolved = resolveSchemaRefs(node, defs);
  return isRecord(resolved) ? resolved : node;
};

/**
 * Builds the live Block, Row layout, Custom Block, and JSON Schema catalog
 * directly from `@mailquilt/core` (`BLOCK_TYPES`, `ROW_LAYOUTS`,
 * `BUILTIN_CUSTOM_BLOCKS`, and `@mailquilt/core/schema.json`).
 */
export const buildBlockCatalog = (
  filterBlockType?: string,
  customBlocks?: readonly CustomBlockDefinition[]
): BlockCatalog => {
  const schema = loadCoreJsonSchema();
  const defs = isRecord(schema.$defs) ? schema.$defs : undefined;
  const blocksSchema = blocksBranchOf(schema);
  const blockSchemas = extractBlockSchemas(schema);

  const versionSchema = getNestedRecord(schema, ["properties", "version"]);
  const documentVersion =
    typeof versionSchema?.const === "number" ? versionSchema.const : null;
  const schemaId = typeof schema.$id === "string" ? schema.$id : null;

  const allEntries: BlockTypeCatalogEntry[] = BLOCK_TYPES.map(
    ({ label, type }) => {
      const propsSchema = dereferenceRecord(blockSchemas.get(type), defs);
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
  for (const [type, rawPropsSchema] of blockSchemas.entries()) {
    if (knownTypes.has(type)) {
      continue;
    }
    const propsSchema = dereferenceRecord(rawPropsSchema, defs);
    const propProperties =
      propsSchema && isRecord(propsSchema.properties)
        ? Object.keys(propsSchema.properties)
        : [];
    allEntries.push({
      label: type,
      propNames: propProperties,
      propsSchema,
      requiredProps: propsSchema ? stringArray(propsSchema.required) : [],
      type,
    });
  }

  const blockTypes =
    filterBlockType === undefined
      ? allEntries
      : allEntries.filter(({ type }) => type === filterBlockType);

  const rowPropsSchema = dereferenceRecord(
    getNestedRecord(blocksSchema, [
      "properties",
      "rows",
      "items",
      "properties",
      "props",
    ]),
    defs
  );
  const columnPropsSchema = dereferenceRecord(
    getNestedRecord(blocksSchema, [
      "properties",
      "rows",
      "items",
      "properties",
      "columns",
      "items",
      "properties",
      "props",
    ]),
    defs
  );
  const settingsSchema = dereferenceRecord(
    getNestedRecord(blocksSchema, ["properties", "settings"]),
    defs
  );

  const allCustomBlocks: CustomBlockCatalogEntry[] = [
    ...resolveCustomBlockMap(customBlocks, BUILTIN_CUSTOM_BLOCKS).values(),
  ].map((def) => ({
    ...(def.category === undefined ? {} : { category: def.category }),
    defaults: structuredClone(def.defaults) as Record<string, unknown>,
    ...(def.description === undefined ? {} : { description: def.description }),
    fields: def.fields.map(({ when: _when, ...field }) => field),
    label: def.label,
    type: def.type,
  }));

  const customBlockEntries =
    filterBlockType === undefined
      ? allCustomBlocks
      : allCustomBlocks.filter(({ type }) => type === filterBlockType);

  return {
    blockTypes,
    columnPropsSchema,
    customBlocks: customBlockEntries,
    documentVersion,
    rowLayouts: [...ROW_LAYOUTS],
    rowPropsSchema,
    schemaId,
    settingsSchema,
  };
};
