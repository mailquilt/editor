import * as v from "valibot";
import { describe, expect, it } from "vitest";

import { convertToJsonSchema } from "../json-schema.ts";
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
      properties: { kind: { const: "blocks" } },
      type: "object",
    });
  });
});
