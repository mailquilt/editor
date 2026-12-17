// Colors JSON and HTML for the pages that show an email's document and its
// export. Used when the site is built and again in the browser, as people edit.

import { MERGE_TAG } from "@mailquilt/core/internal";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
};

const escapeHtml = (text: string) =>
  text.replaceAll(/[&<>]/gu, (character) => ESCAPES[character] ?? character);

/**
 * Merge Tags stand out, because the point is that they come through untouched.
 * Only text between already-injected HTML tags is scanned so an unclosed `{{`
 * in one token can't match a `}}` across `<span>` boundaries.
 */
const paintMergeTags = (html: string) =>
  html.replaceAll(
    /(?<tag><[^>]+>)|(?<text>[^<]+)/gu,
    (
      part,
      _tag: string | undefined,
      _text: string | undefined,
      _offset: number,
      _input: string,
      groups: { tag?: string; text?: string }
    ) =>
      groups.tag ??
      part.replaceAll(
        new RegExp(MERGE_TAG.source, "gu"),
        (tag) => `<span class="t">${tag}</span>`
      )
  );

/** A document as indented JSON, in markup that `.site-code` colors. */
export const paintJson = (document: unknown) =>
  paintMergeTags(
    escapeHtml(JSON.stringify(document, null, 2)).replaceAll(
      /"(?:[^"\\]|\\.)*"(?<colon>\s*:)?/gu,
      (text, colon: string | undefined) =>
        colon === undefined
          ? `<span class="s">${text}</span>`
          : `<span class="k">${text.slice(0, -colon.length)}</span>${colon}`
    )
  );

const VOID_HTML_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);

const HTML_PIECE =
  /<!--[\s\S]*?-->|<[A-Za-z/!][^<>]*>|(?:[^<]|<(?![A-Za-z/!]))+/gu;
const HTML_TAG_NAME = /^<\/?(?<name>[^\s/>]+)/u;
/** Bounds indentation width so untrusted unclosed tags cannot allocate gigabytes. */
const MAX_DISPLAY_DEPTH = 32;

const tagNameOf = (piece: string) =>
  HTML_TAG_NAME.exec(piece)?.groups?.name?.toLowerCase();

const opensHtmlElement = (piece: string) => {
  const name = tagNameOf(piece);
  return (
    name !== undefined &&
    !piece.startsWith("</") &&
    !piece.startsWith("<!") &&
    !piece.endsWith("/>") &&
    !VOID_HTML_TAGS.has(name)
  );
};

/**
 * Formats single-line email HTML onto indented lines for readable code view.
 * Raw minified HTML stays untouched for Copy HTML and Download HTML.
 */
export const formatDisplayHtml = (html: string): string => {
  const pieces = (html.match(HTML_PIECE) ?? [])
    .map((piece) => piece.replaceAll(/^\s*[\r\n]+\s*|\s*[\r\n]+\s*$/gu, ""))
    .filter((piece) => piece.trim() !== "");
  const lines: string[] = [];
  let depth = 0;

  for (let index = 0; index < pieces.length; index += 1) {
    const piece = pieces[index] ?? "";
    if (piece.startsWith("</")) {
      depth = Math.max(0, depth - 1);
    }
    const indent = "  ".repeat(Math.min(depth, MAX_DISPLAY_DEPTH));
    const next = pieces[index + 1] ?? "";
    const afterNext = pieces[index + 2] ?? "";
    const closesSelf = (tag: string) =>
      tag.startsWith("</") && tagNameOf(tag) === tagNameOf(piece);

    if (piece.startsWith("<!--") || !piece.startsWith("<")) {
      lines.push(`${indent}${piece}`);
    } else if (opensHtmlElement(piece) && closesSelf(next)) {
      lines.push(`${indent}${piece}${next}`);
      index += 1;
    } else if (
      opensHtmlElement(piece) &&
      next !== "" &&
      !next.startsWith("<") &&
      closesSelf(afterNext)
    ) {
      lines.push(`${indent}${piece}${next}${afterNext}`);
      index += 2;
    } else {
      lines.push(`${indent}${piece}`);
      if (opensHtmlElement(piece)) {
        depth += 1;
      }
    }
  }
  return lines.join("\n");
};

/** An email's HTML, in markup that `.site-code` colors. */
export const paintHtml = (html: string) =>
  paintMergeTags(
    escapeHtml(html).replaceAll(
      /(?<open>&lt;\/?)(?<name>[A-Za-z][\w:-]*)/gu,
      '$<open><span class="k">$<name></span>'
    )
  );

/** Indented email HTML, in markup that `.site-code` colors. */
export const paintPrettyHtml = (html: string) =>
  paintHtml(formatDisplayHtml(html));
