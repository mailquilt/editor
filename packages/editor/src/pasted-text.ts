import type { RichTextDocument } from "@mailquilt/core";
import { Fragment } from "prosemirror-model";
import type { MarkType, Node as ProseMirrorNode } from "prosemirror-model";
import { EditorState } from "prosemirror-state";

import { tagsToNodes } from "./merge-tags.js";
import { inertBody, pastedHtmlParser } from "./pasted-html.js";
import { cleanRichTextJson } from "./text-schema.js";
import type { TextSchema } from "./text-schema.js";

/**
 * Pasted or dropped text with each tab as a space, and no bold for a Block that
 * can't have it. The canvas would show a tab at a tab stop, which no email
 * client can draw, and the export as one space.
 */
export const asPasted = (fragment: Fragment, bold?: MarkType): Fragment =>
  Fragment.from(
    fragment.content.map((node) => {
      if (!node.isLeaf) {
        return node.copy(asPasted(node.content, bold));
      }
      const marks = bold ? bold.removeFromSet(node.marks) : node.marks;
      const text = node.text ?? "";
      return node.isText && text.includes("\t")
        ? node.type.schema.text(text.replaceAll("\t", " "), marks)
        : node.mark(marks);
    })
  );

const INLINE_PARENTS =
  /^(?:a|abbr|acronym|b|cite|code|del|em|i|ins|kbd|label|output|q|ruby|s|samp|span|strong|sub|sup|time|u|tt|var)$/iu;

/** HTML read through the schema's parser, as ProseMirror reads a paste. */
const fromHtml = (schema: TextSchema, html: string) => {
  const body = inertBody(html);
  // Match ProseMirror's clipboard parse: ignore a trailing <br> in blocks.
  for (const br of body.querySelectorAll("br")) {
    if (
      !br.nextSibling &&
      br.parentNode &&
      !INLINE_PARENTS.test(br.parentNode.nodeName)
    ) {
      br.remove();
    }
  }
  return pastedHtmlParser(schema).parse(body);
};

/** A paragraph for each line, as ProseMirror reads pasted plain text. */
const fromText = (schema: TextSchema, text: string) =>
  schema.node(
    "doc",
    null,
    text
      .split(/(?:\r\n?|\n)+/u)
      .map((line) =>
        schema.node("paragraph", null, line ? schema.text(line) : undefined)
      )
  );

const toRichText = (
  schema: TextSchema,
  read: ProseMirrorNode
): RichTextDocument | undefined => {
  const state = EditorState.create({
    doc: read.copy(asPasted(read.content)),
  });
  const { doc } = tagsToNodes(state, schema, [
    { from: 0, to: state.doc.content.size },
  ]) ?? { doc: state.doc };
  return doc.textBetween(0, doc.content.size, " ").trim() === ""
    ? undefined
    : (cleanRichTextJson(doc.toJSON()) as RichTextDocument);
};

/**
 * The text of a new Text Block, from text or HTML pasted outside any text,
 * read as a paste into a Block's text is: the HTML, if there is any, through
 * the text's schema, with each tab a space and each Merge Tag a node, falling
 * back to plain text when the HTML holds nothing the schema keeps. Nothing for
 * text with nothing to show.
 */
export const pastedContent = (
  schema: TextSchema,
  { html, text }: { html: string; text: string }
): RichTextDocument | undefined =>
  (html ? toRichText(schema, fromHtml(schema, html)) : undefined) ??
  (text ? toRichText(schema, fromText(schema, text)) : undefined);
