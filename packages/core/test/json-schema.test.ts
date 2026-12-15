import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import * as v from "valibot";
import { describe, expect, it, onTestFinished } from "vitest";

import {
  convertToJsonSchema,
  deduplicateJsonSchema,
  writeJsonSchema,
} from "../json-schema.ts";
import { documentSchema, isOmittedFromJsonSchema } from "../src/internal.js";
import { omitFromJsonSchema } from "../src/validation.js";

const convert = (
  schema: v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>
) => convertToJsonSchema(schema, isOmittedFromJsonSchema);

describe(convertToJsonSchema, () => {
  it("keeps the pattern of a Unicode regex", () => {
    const schema = v.pipe(v.string(), v.regex(/^[a-z]+$/u));

    expect(convert(schema)).toMatchObject({
      pattern: "^[a-z]+$",
      type: "string",
    });
  });

  it("refuses an unflagged regex", () => {
    const schema = v.pipe(
      v.string(),
      // oxlint-disable-next-line require-unicode-regexp -- Testing unflagged regex refusal.
      v.regex(/^[a-z]+$/)
    );

    expect(() => convert(schema)).toThrow(/must use only the "u" flag/u);
  });

  it("refuses a regex with extra flags", () => {
    const schema = v.pipe(v.string(), v.regex(/^[a-z]+$/iu));

    expect(() => convert(schema)).toThrow(/must use only the "u" flag/u);
  });

  it("refuses a pattern mismatch or combined regexes", () => {
    const mismatched = v.pipe(v.string(), v.regex(/^a/u), v.regex(/^b/u));
    const combined = v.pipe(v.string(), v.regex(/^a/u), v.regex(/^a/u));

    expect(() => convert(mismatched)).toThrow(/does not match/u);
    expect(() => convert(combined)).toThrow(/combination/u);
  });

  it("keeps a check marked with omitFromJsonSchema regardless of its message", () => {
    const schema = v.pipe(
      v.string(),
      omitFromJsonSchema(v.check((value) => value !== "bad", "Reworded rule"))
    );

    expect(convert(schema)).toMatchObject({ type: "string" });
  });

  it("refuses an unmarked check even if its message matches an omitted rule", () => {
    const schema = v.pipe(
      v.string(),
      v.check((value) => value !== "bad", "A linked Image needs alt text")
    );

    expect(() => convert(schema)).toThrow(
      /"check" action cannot be converted/u
    );
  });

  it("converts the document schema using the shared omission set", () => {
    expect(convert(documentSchema)).toMatchObject({
      oneOf: [
        { properties: { kind: { const: "blocks" } }, type: "object" },
        { properties: { kind: { const: "html" } }, type: "object" },
      ],
    });
  });
});

describe(writeJsonSchema, () => {
  it("reloads internal.js instead of serving a cached schema across repeated calls", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "mailquilt-json-schema-"));
    onTestFinished(() => {
      rmSync(dir, { force: true, recursive: true });
    });
    const outDir = pathToFileURL(`${dir}/`);
    const internalPath = path.join(dir, "internal.js");
    const valibotUrl = import.meta.resolve("valibot");
    const moduleFor = (version: number) =>
      `import * as v from ${JSON.stringify(valibotUrl)};
export const DOCUMENT_VERSION = ${version};
export const documentSchema = v.strictObject({ version: v.number() });
export const isOmittedFromJsonSchema = () => false;
`;

    writeFileSync(internalPath, moduleFor(4));
    await writeJsonSchema(outDir);
    const rawFirst = readFileSync(path.join(dir, "schema.json"), "utf-8");
    const first = JSON.parse(rawFirst) as {
      $defs?: unknown;
      properties: { version: { const: number } };
    };
    expect(rawFirst.trim()).not.toContain("\n");
    expect(first.$defs).toBeUndefined();
    expect(first.properties.version.const).toBe(4);

    writeFileSync(internalPath, moduleFor(5));
    await writeJsonSchema(outDir);
    const second = JSON.parse(
      readFileSync(path.join(dir, "schema.json"), "utf-8")
    ) as { properties: { version: { const: number } } };
    expect(second.properties.version.const).toBe(5);
  });
});

describe(deduplicateJsonSchema, () => {
  it("replaces an identical previousBlocks branch with $ref and hoists repeated sub-schemas while keeping structural paths inline", () => {
    const raw = convert(documentSchema) as Record<string, unknown>;
    const deduped = deduplicateJsonSchema(raw) as {
      $defs?: Record<string, unknown>;
      oneOf: [
        {
          properties: {
            rows: {
              items: {
                properties: {
                  columns: {
                    items: {
                      properties: {
                        blocks: {
                          items: {
                            oneOf: {
                              properties: {
                                props: { properties: Record<string, unknown> };
                                type: { const: string };
                              };
                            }[];
                          };
                        };
                      };
                    };
                  };
                };
              };
            };
            settings: {
              properties: { style: { properties: Record<string, unknown> } };
            };
          };
        },
        { properties: { previousBlocks: { $ref?: string } } },
      ];
    };

    expect(deduped.oneOf[1].properties.previousBlocks).toStrictEqual({
      $ref: "#/oneOf/0",
    });
    expect(Object.keys(deduped.$defs ?? {}).length).toBeGreaterThan(0);

    const blocks =
      deduped.oneOf[0].properties.rows.items.properties.columns.items.properties
        .blocks.items.oneOf;
    const button = blocks.find(
      (item) => item.properties.type.const === "button"
    );
    expect(button?.properties.props.properties).toHaveProperty("href");
    expect(
      deduped.oneOf[0].properties.settings.properties.style.properties
    ).toHaveProperty("buttonBackgroundColor");
    expect(JSON.stringify(deduped).length).toBeLessThan(
      JSON.stringify(raw).length / 3
    );
  });
});
