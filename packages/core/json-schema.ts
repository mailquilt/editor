// The format's JSON Schema, made from the schema `loadDocument` checks with, so
// the two can't disagree. Any rule the conversion can't carry fails the build,
// unless it's marked as intentionally omitted because JSON Schema can't express
// it (`omitFromJsonSchema`).
import { writeFileSync } from "node:fs";

import { toJsonSchema } from "@valibot/to-json-schema";
import type * as v from "valibot";

import packageJson from "./package.json" with { type: "json" };
import type * as Core from "./src/internal.js";

/** Converts `schema` to JSON Schema draft 2020-12, failing on any unsupported rule. */
export const convertToJsonSchema = (
  schema: v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>,
  isOmittedCheck: (requirement: unknown) => boolean
) =>
  toJsonSchema(schema, {
    overrideAction: ({ errors, jsonSchema, valibotAction }) => {
      if (valibotAction.type === "regex") {
        const { requirement } = valibotAction as v.RegexAction<string, string>;
        // JSON Schema's patterns are always read as Unicode, as u reads them.
        if (requirement.flags !== "u") {
          throw new Error(
            `Regex /${requirement.source}/${requirement.flags} must use only the "u" flag for JSON Schema conversion`
          );
        }
        if (jsonSchema.pattern !== requirement.source) {
          throw new Error(
            `JSON Schema pattern ${JSON.stringify(jsonSchema.pattern)} does not match /${requirement.source}/u`
          );
        }
        const otherError = errors?.find(
          (error) => error !== "RegExp flags are not supported by JSON Schema."
        );
        if (otherError) {
          throw new Error(otherError);
        }
        return jsonSchema;
      }
      if (valibotAction.type === "check") {
        const { requirement } = valibotAction as v.CheckAction<unknown, string>;
        return isOmittedCheck(requirement) ? jsonSchema : null;
      }
      return null;
    },
    target: "draft-2020-12",
    // A saved document's props are checked as objects first, which JSON's
    // objects always are, so only the schema each pipe ends with is kept.
    typeMode: "output",
  });

/**
 * Paths kept inline so tooling that inspects the schema statically (such as
 * `@mailquilt/mcp` and `@mailquilt/ai`) finds `oneOf` branches, `rows`,
 * `columns`, `blocks`, `settings`, `style`, and per-block `props` directly
 * without needing a `$ref` resolver.
 */
const PROTECTED_SCHEMA_PATHS = new Set([
  "",
  ".oneOf[0]",
  ".oneOf[1]",
  ".oneOf[0].properties.rows",
  ".oneOf[0].properties.rows.items",
  ".oneOf[0].properties.rows.items.properties.props",
  ".oneOf[0].properties.rows.items.properties.columns",
  ".oneOf[0].properties.rows.items.properties.columns.items",
  ".oneOf[0].properties.rows.items.properties.columns.items.properties.props",
  ".oneOf[0].properties.rows.items.properties.columns.items.properties.blocks",
  ".oneOf[0].properties.rows.items.properties.columns.items.properties.blocks.items",
  ".oneOf[0].properties.settings",
  ".oneOf[0].properties.settings.properties.style",
]);

const PROTECTED_BLOCK_VARIANT_PATH =
  /^\.oneOf\[0\]\.properties\.rows\.items\.properties\.columns\.items\.properties\.blocks\.items\.oneOf\[\d+\](?:\.properties\.props)?$/u;

const isSchemaRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isProtectedSchemaPath = (schemaPath: string): boolean =>
  PROTECTED_SCHEMA_PATHS.has(schemaPath) ||
  PROTECTED_BLOCK_VARIANT_PATH.test(schemaPath);

const isExtractableSchema = (node: Record<string, unknown>): boolean =>
  "type" in node || "oneOf" in node || "anyOf" in node || "enum" in node;

/**
 * Deduplicates repeated sub-schemas into `$defs` (and replaces an identical
 * `HtmlDocument.previousBlocks` with `{ $ref: "#/oneOf/0" }`) while keeping
 * top-level structural paths inline for direct consumers.
 */
export const deduplicateJsonSchema = <T extends Record<string, unknown>>(
  schema: T
): T => {
  const result = structuredClone(schema) as Record<string, unknown>;

  if (Array.isArray(result.oneOf) && result.oneOf.length >= 2) {
    const [blocksBranch, htmlBranch] = result.oneOf;
    if (
      isSchemaRecord(blocksBranch) &&
      isSchemaRecord(htmlBranch) &&
      isSchemaRecord(htmlBranch.properties) &&
      "previousBlocks" in htmlBranch.properties &&
      JSON.stringify(htmlBranch.properties.previousBlocks) ===
        JSON.stringify(blocksBranch)
    ) {
      htmlBranch.properties.previousBlocks = { $ref: "#/oneOf/0" };
    }
  }

  const defs: Record<string, unknown> = isSchemaRecord(result.$defs)
    ? { ...result.$defs }
    : {};
  let nextDefIndex = 0;

  // Greedily extract the highest-saving repeated sub-schema per pass until no
  // extraction saves bytes over its `$ref` overhead.
  const MAX_PASSES = 200;
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const counts = new Map<string, number>();
    const samples = new Map<string, Record<string, unknown>>();

    const scan = (node: unknown, currentPath: string) => {
      if (Array.isArray(node)) {
        for (const [index, item] of node.entries()) {
          scan(item, `${currentPath}[${index}]`);
        }
        return;
      }
      if (!isSchemaRecord(node) || "$ref" in node) {
        return;
      }
      for (const [key, value] of Object.entries(node)) {
        if (currentPath === "" && key === "$defs") {
          continue;
        }
        scan(value, `${currentPath}.${key}`);
      }
      if (!isProtectedSchemaPath(currentPath) && isExtractableSchema(node)) {
        const serialized = JSON.stringify(node);
        if (serialized.length >= 35) {
          counts.set(serialized, (counts.get(serialized) ?? 0) + 1);
          samples.set(serialized, node);
        }
      }
    };

    scan(result, "");

    let bestSerialized: string | undefined;
    let bestSavings = 0;
    for (const [serialized, count] of counts) {
      if (count < 2) {
        continue;
      }
      const savings = (serialized.length - 22) * (count - 1) - 12;
      if (savings > bestSavings) {
        bestSavings = savings;
        bestSerialized = serialized;
      }
    }

    if (bestSerialized === undefined) {
      break;
    }

    let defName = `_${nextDefIndex}`;
    while (defName in defs) {
      nextDefIndex += 1;
      defName = `_${nextDefIndex}`;
    }
    nextDefIndex += 1;
    defs[defName] = samples.get(bestSerialized);
    const ref = { $ref: `#/$defs/${defName}` };

    const replace = (node: unknown, currentPath: string): unknown => {
      if (Array.isArray(node)) {
        return node.map((item, index) =>
          replace(item, `${currentPath}[${index}]`)
        );
      }
      if (!isSchemaRecord(node) || "$ref" in node) {
        return node;
      }
      if (
        !isProtectedSchemaPath(currentPath) &&
        JSON.stringify(node) === bestSerialized
      ) {
        return ref;
      }
      for (const [key, value] of Object.entries(node)) {
        if (currentPath === "" && key === "$defs") {
          continue;
        }
        node[key] = replace(value, `${currentPath}.${key}`);
      }
      return node;
    };

    replace(result, "");
  }

  if (Object.keys(defs).length > 0) {
    result.$defs = defs;
  }

  return result as T;
};

let importCount = 0;

/** Writes the schema into `outDir`, from core's build there. */
export const writeJsonSchema = async (outDir: URL) => {
  // The build, as Node can't follow src's imports to its .ts files. Bust the
  // ESM cache so repeated builds in one process read the rebuilt module.
  importCount += 1;
  const internalUrl = new URL("internal.js", outDir);
  internalUrl.searchParams.set("v", `${Date.now()}-${importCount}`);
  const {
    DOCUMENT_VERSION,
    documentSchema,
    isOmittedFromJsonSchema,
  }: typeof Core = await import(internalUrl.href);

  const { $schema, ...schema } = convertToJsonSchema(
    documentSchema,
    isOmittedFromJsonSchema
  );

  const pinVersion = (node: unknown): unknown => {
    if (!node || typeof node !== "object" || Array.isArray(node)) {
      return node;
    }
    const record = node as Record<string, unknown>;
    const next: Record<string, unknown> = { ...record };
    if (
      next.properties &&
      typeof next.properties === "object" &&
      !Array.isArray(next.properties)
    ) {
      const props = next.properties as Record<string, unknown>;
      const updatedProps: Record<string, unknown> = { ...props };
      if ("version" in updatedProps) {
        updatedProps.version = { const: DOCUMENT_VERSION };
      }
      if ("previousBlocks" in updatedProps) {
        updatedProps.previousBlocks = pinVersion(updatedProps.previousBlocks);
      }
      next.properties = updatedProps;
    }
    return next;
  };

  let rawVariants: unknown[] | undefined;
  if (Array.isArray(schema.oneOf)) {
    rawVariants = schema.oneOf;
  } else if (Array.isArray(schema.anyOf)) {
    rawVariants = schema.anyOf;
  }
  const variants = rawVariants?.map((branch) => pinVersion(branch));

  const published = deduplicateJsonSchema(
    variants
      ? {
          $id: `${packageJson.homepage}/schema/v${DOCUMENT_VERSION}.json`,
          $schema,
          description: `An email as Mail Quilt saves it. A few rules that compare one value with another, such as every ID being different, are checked by loadDocument in @mailquilt/core: ${packageJson.homepage}/docs/document-format#json-schema`,
          oneOf: variants,
          properties: {
            // Older versions load too, once upgraded, but this schema is for this one.
            version: { const: DOCUMENT_VERSION },
          },
          title: `Mail Quilt email, format version ${DOCUMENT_VERSION}`,
          type: "object",
        }
      : {
          $id: `${packageJson.homepage}/schema/v${DOCUMENT_VERSION}.json`,
          $schema,
          description: `An email as Mail Quilt saves it. A few rules that compare one value with another, such as every ID being different, are checked by loadDocument in @mailquilt/core: ${packageJson.homepage}/docs/document-format#json-schema`,
          title: `Mail Quilt email, format version ${DOCUMENT_VERSION}`,
          ...schema,
          properties: {
            ...schema.properties,
            // Older versions load too, once upgraded, but this schema is for this one.
            version: { const: DOCUMENT_VERSION },
          },
        }
  );
  writeFileSync(
    new URL("schema.json", outDir),
    `${JSON.stringify(published)}\n`
  );
};
