import * as v from "valibot";

import { omitFromJsonSchema } from "./validation.js";

/**
 * A Merge Tag, such as `{{first_name}}`.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export const MERGE_TAG = /\{\{[^{}]+\}\}/u;

const MERGE_TAG_NAME = /^[^{}]+$/u;

/**
 * A Merge Tag's name: any text without braces.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export const isMergeTagName = (name: unknown): name is string =>
  typeof name === "string" && MERGE_TAG_NAME.test(name);

/**
 * A Merge Tag must come first and be complete. Whatever is typed after it can't
 * have a colon before the path, query or fragment, because the tag's value
 * could be empty or finish a scheme, as in `{{x}}javascript:alert(1)`. A second
 * Merge Tag may follow, and what it is filled with is the sending service's to
 * check.
 */
const MERGE_TAG_URL = String.raw`${MERGE_TAG.source}[^:/?#]*(?:[/?#]|$)`;

/**
 * Schemes in either case, spelled out rather than with the i flag, which with
 * u would also take ſ as s, and which the JSON Schema's patterns can't have.
 */
const HTTP = "[Hh][Tt][Tt][Pp][Ss]?:";

/**
 * An allowlist, because email has no use for any other scheme or a relative URL.
 * Being anchored at the start also refuses what browsers would clean up into
 * `javascript:`, such as a leading space or a tab inside the scheme.
 */
const LINK_HREF = new RegExp(
  `^(?:${HTTP}|[Mm][Aa][Ii][Ll][Tt][Oo]:|[Tt][Ee][Ll]:|${MERGE_TAG_URL})`,
  "u"
);

/** For Mailquilt's own packages: not documented, and not yet a promise to hosts. */
export const isAllowedLinkHref = (href: string) => LINK_HREF.test(href);

export const linkHrefSchema = v.pipe(
  v.string(),
  v.regex(
    LINK_HREF,
    "A link must start with http:, https:, mailto:, tel: or a Merge Tag"
  )
);

const IMAGE_SRC = new RegExp(`^(?:${HTTP}|${MERGE_TAG_URL})`, "u");

/** For Mailquilt's own packages: not documented, and not yet a promise to hosts. */
export const isAllowedImageSrc = (src: string) => IMAGE_SRC.test(src);

/** Its own allowlist, so that a scheme added for links doesn't reach images. */
export const imageSrcSchema = v.pipe(
  v.string(),
  v.regex(
    IMAGE_SRC,
    "An image URL must start with http:, https: or a Merge Tag"
  )
);

const marksSchema = v.pipe(
  v.array(
    v.variant("type", [
      v.strictObject({ type: v.literal("bold") }),
      v.strictObject({ type: v.literal("italic") }),
      v.strictObject({ type: v.literal("underline") }),
      v.strictObject({
        attrs: v.strictObject({
          href: linkHrefSchema,
        }),
        type: v.literal("link"),
      }),
    ])
  ),
  omitFromJsonSchema(
    v.check(
      (marks) => new Set(marks.map(({ type }) => type)).size === marks.length,
      "Text can't have the same mark twice"
    )
  )
);

const inlineSchema = v.variant("type", [
  v.strictObject({
    marks: v.optional(marksSchema),
    text: v.pipe(v.string(), v.nonEmpty()),
    type: v.literal("text"),
  }),
  v.strictObject({
    /** ProseMirror keeps these on a line break inside formatted text. */
    marks: v.optional(marksSchema),
    type: v.literal("hardBreak"),
  }),
  v.strictObject({
    attrs: v.strictObject({
      fallback: v.optional(v.string()),
      // As typed, so a sending tool's own syntax survives (ADR 0017).
      name: v.pipe(
        v.string(),
        v.regex(
          MERGE_TAG_NAME,
          "A Merge Tag's name can't be empty or hold a brace"
        )
      ),
    }),
    marks: v.optional(marksSchema),
    type: v.literal("mergeTag"),
  }),
]);

const paragraphSchema = v.strictObject({
  content: v.optional(v.array(inlineSchema)),
  type: v.literal("paragraph"),
});

/** One level deep, with one paragraph in each item. */
const listSchema = v.strictObject({
  content: v.pipe(
    v.array(
      v.strictObject({
        content: v.strictTuple(
          [paragraphSchema],
          "A List's item holds exactly one paragraph"
        ),
        type: v.literal("listItem"),
      })
    ),
    v.nonEmpty()
  ),
  type: v.picklist(["bulletList", "orderedList"]),
});

/** Inline formatting mark applied to text, line breaks, or Merge Tags. */
export type RichTextMark =
  | { type: "bold" }
  | { type: "italic" }
  | { type: "underline" }
  | { type: "link"; attrs: { href: string } };

/** A non-empty run of plain text inside a rich-text paragraph. */
export interface RichTextText {
  type: "text";
  text: string;
  marks?: RichTextMark[];
}

/** An explicit line break (`<br>`) inside a rich-text paragraph. */
export interface RichTextHardBreak {
  type: "hardBreak";
  marks?: RichTextMark[];
}

/**
 * An atomic Merge Tag node inside rich text. Its `attrs.name` is stored without
 * braces and rendered using the document's Merge Tag syntax (for example `{{name}}`).
 */
export interface RichTextMergeTag {
  type: "mergeTag";
  attrs: { name: string; fallback?: string };
  marks?: RichTextMark[];
}

/** A single paragraph inside a Text or Heading Block. */
export interface RichTextParagraph {
  type: "paragraph";
  content?: (RichTextText | RichTextHardBreak | RichTextMergeTag)[];
}

/** An item of a List, which holds exactly one paragraph. */
export interface RichTextListItem {
  type: "listItem";
  content: [RichTextParagraph];
}

/**
 * A bulleted or numbered List in a Text Block, one level deep. A numbered List
 * starts at 1.
 */
export interface RichTextList {
  type: "bulletList" | "orderedList";
  content: RichTextListItem[];
}

/**
 * Limited ProseMirror JSON for a Text Block's rich text, validated without
 * loading ProseMirror. A Heading Block uses `RichTextHeadingDocument`
 * (paragraphs only).
 */
export interface RichTextDocument {
  type: "doc";
  content: (RichTextParagraph | RichTextList)[];
}

/** A Heading Block's rich text, which holds paragraphs only (no lists). */
export interface RichTextHeadingDocument {
  type: "doc";
  content: RichTextParagraph[];
}

const MERGE_TAG_GLOBAL = new RegExp(MERGE_TAG.source, "gu");

const parseInlineRuns = (
  text: string
): (RichTextText | RichTextHardBreak | RichTextMergeTag)[] => {
  if (text.length === 0) {
    return [];
  }
  const nodes: (RichTextText | RichTextHardBreak | RichTextMergeTag)[] = [];
  const lines = text.split(/\r?\n/u);
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    if (lineIndex > 0) {
      nodes.push({ type: "hardBreak" });
    }
    const line = lines[lineIndex] ?? "";
    let cursor = 0;
    for (const match of line.matchAll(MERGE_TAG_GLOBAL)) {
      const start = match.index;
      if (start > cursor) {
        nodes.push({ text: line.slice(cursor, start), type: "text" });
      }
      nodes.push({
        attrs: { name: match[0].slice(2, -2) },
        type: "mergeTag",
      });
      cursor = start + match[0].length;
    }
    if (cursor < line.length) {
      nodes.push({ text: line.slice(cursor), type: "text" });
    }
  }
  return nodes;
};

const toParagraph = (text: string): RichTextParagraph => {
  const inline = parseInlineRuns(text);
  return inline.length > 0
    ? { content: inline, type: "paragraph" }
    : { type: "paragraph" };
};

const toParagraphLines = (
  input: string | readonly string[]
): readonly string[] => {
  if (!Array.isArray(input)) {
    return (input as string).split(/\r?\n\r?\n/u);
  }
  return input.length > 0 ? input : [""];
};

/**
 * Builds a validated `RichTextDocument` from plain text or an array of
 * paragraphs, automatically converting `{{merge_tag}}` placeholders into
 * atomic `mergeTag` nodes and single newlines into `hardBreak` nodes.
 *
 * When passed a single string, blank lines (`\n\n`) split into separate
 * paragraphs.
 *
 * @param input - Plain text string (blank lines start new paragraphs) or array of paragraph strings.
 * @returns A `RichTextDocument` ready for Text Block `props.content`.
 * @example
 * ```ts
 * const content = richText("Hi {{first_name}},\n\nWelcome to Acme!");
 * ```
 */
export const richText = (
  input: string | readonly string[]
): RichTextDocument => ({
  content: toParagraphLines(input).map(toParagraph),
  type: "doc",
});

/**
 * Builds a validated `RichTextHeadingDocument` from plain text or paragraph
 * lines, automatically converting `{{merge_tag}}` placeholders into atomic
 * `mergeTag` nodes.
 *
 * @param input - Heading text string or array of paragraph strings.
 * @returns A `RichTextHeadingDocument` ready for Heading Block `props.content`.
 * @example
 * ```ts
 * const content = headingText("Welcome, {{first_name}}");
 * ```
 */
export const headingText = (
  input: string | readonly string[]
): RichTextHeadingDocument => ({
  content: toParagraphLines(input).map(toParagraph),
  type: "doc",
});

const inlineNodeToPlainText = (
  node: RichTextText | RichTextHardBreak | RichTextMergeTag
): string => {
  switch (node.type) {
    case "text": {
      return node.text;
    }
    case "hardBreak": {
      return "\n";
    }
    case "mergeTag": {
      return `{{${node.attrs.name}}}`;
    }
    default: {
      return "";
    }
  }
};

const paragraphToPlainText = (paragraph: RichTextParagraph): string =>
  (paragraph.content ?? []).map(inlineNodeToPlainText).join("");

/**
 * Extracts plain text from a `RichTextDocument` or `RichTextHeadingDocument`,
 * preserving line breaks (`\n`), paragraph breaks (`\n\n`), list items (`\n`),
 * and `{{merge_tag}}` placeholders. Round-trips plain-text documents created
 * with `richText()` and `headingText()`.
 */
export const richTextToPlainText = (
  doc: RichTextDocument | RichTextHeadingDocument
): string =>
  doc.content
    .map((block) =>
      block.type === "paragraph"
        ? paragraphToPlainText(block)
        : block.content
            .map((item) => paragraphToPlainText(item.content[0]))
            .join("\n")
    )
    .join("\n\n");

// Typed as the types written out above, so hosts see them rather than the
// library's, which are also too deep for TypeScript to compare.
export const richTextSchema: v.GenericSchema<unknown, RichTextDocument> =
  v.strictObject({
    content: v.pipe(
      v.array(v.variant("type", [paragraphSchema, listSchema])),
      v.nonEmpty()
    ),
    type: v.literal("doc"),
  });

export const headingTextSchema: v.GenericSchema<
  unknown,
  RichTextHeadingDocument
> = v.strictObject({
  content: v.pipe(v.array(paragraphSchema), v.nonEmpty()),
  type: v.literal("doc"),
});
