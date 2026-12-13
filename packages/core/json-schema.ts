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

  const published = variants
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
      };
  writeFileSync(
    new URL("schema.json", outDir),
    `${JSON.stringify(published, null, 2)}\n`
  );
};
