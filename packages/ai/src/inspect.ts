import { sanitizeEmailHtml } from "@mailquilt/core";
import type {
  Block,
  BlocksDocument,
  CustomBlockDefinition,
  RichTextDocument,
  RichTextHeadingDocument,
  RichTextParagraph,
} from "@mailquilt/core";

const MERGE_TAG_GLOBAL = /\{\{(?<name>[^{}]+)\}\}/gu;
const MERGE_TAG_EXACT = /^\{\{[^{}]+\}\}$/u;
const MERGE_TAG_URL = /^\{\{[^{}]+\}\}[^:/?#]*(?:[/?#]|$)/u;
const ALLOWED_LINK_URL =
  /^(?:[Hh][Tt][Tt][Pp][Ss]?:|[Mm][Aa][Ii][Ll][Tt][Oo]:|[Tt][Ee][Ll]:|\{\{[^{}]+\}\}[^:/?#]*(?:[/?#]|$))/u;
const ALLOWED_IMAGE_URL =
  /^(?:[Hh][Tt][Tt][Pp][Ss]?:|\{\{[^{}]+\}\}[^:/?#]*(?:[/?#]|$))/u;
const HTTP_URL_IN_TEXT = /https?:\/\/[^\s"'<>)\]]+/giu;
const UNSAFE_SCHEME_IN_TEXT = /\b(?:javascript|vbscript):|data:text\/html/iu;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isAllowedLinkUrl = (value: string): boolean =>
  ALLOWED_LINK_URL.test(value);

export const isAllowedImageUrl = (value: string): boolean =>
  ALLOWED_IMAGE_URL.test(value);

export const isMergeTagUrl = (value: string): boolean =>
  MERGE_TAG_URL.test(value) || MERGE_TAG_EXACT.test(value);

export const containsUnsafeScheme = (value: string): boolean =>
  UNSAFE_SCHEME_IN_TEXT.test(value);

/** Extracts every `http:` / `https:` URL literal mentioned in free-form text. */
export const extractHttpUrlsFromText = (text: string): Set<string> => {
  const urls = new Set<string>();
  for (const [raw] of text.matchAll(HTTP_URL_IN_TEXT)) {
    // Strip trailing sentence punctuation that commonly follows a URL in prose.
    const cleaned = raw.replace(/[.,;:!?]+$/u, "");
    if (cleaned.length > 0) {
      urls.add(cleaned);
    }
    urls.add(raw);
  }
  return urls;
};

/** Extracts deduplicated Merge Tag names (`first_name` from `{{first_name}}`). */
export const extractTextMergeTags = (text: string): string[] => {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const match of text.matchAll(MERGE_TAG_GLOBAL)) {
    const name = match.groups?.name;
    if (name !== undefined && !seen.has(name)) {
      seen.add(name);
      ordered.push(name);
    }
  }
  return ordered;
};

const paragraphToPlainText = (paragraph: RichTextParagraph): string => {
  const parts: string[] = [];
  for (const inline of paragraph.content ?? []) {
    if (inline.type === "text") {
      parts.push(inline.text);
    } else if (inline.type === "mergeTag") {
      parts.push(`{{${inline.attrs.name}}}`);
    } else if (inline.type === "hardBreak") {
      parts.push("\n");
    }
  }
  return parts.join("");
};

/** Converts a Text or Heading Block's ProseMirror JSON into plain text. */
export const extractRichTextPlain = (
  content: RichTextDocument | RichTextHeadingDocument | unknown
): string => {
  if (!isRecord(content) || !Array.isArray(content.content)) {
    return "";
  }
  const lines: string[] = [];
  for (const node of content.content) {
    if (!isRecord(node)) {
      continue;
    }
    if (node.type === "paragraph") {
      lines.push(paragraphToPlainText(node as unknown as RichTextParagraph));
    } else if (
      (node.type === "bulletList" || node.type === "orderedList") &&
      Array.isArray(node.content)
    ) {
      for (const item of node.content) {
        if (isRecord(item) && Array.isArray(item.content)) {
          for (const child of item.content) {
            if (isRecord(child) && child.type === "paragraph") {
              lines.push(
                paragraphToPlainText(child as unknown as RichTextParagraph)
              );
            }
          }
        }
      }
    }
  }
  return lines.join("\n");
};

const collectMergeTagsFromValue = (
  value: unknown,
  found: Set<string>
): void => {
  if (typeof value === "string") {
    for (const tag of extractTextMergeTags(value)) {
      found.add(tag);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectMergeTagsFromValue(item, found);
    }
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  if (
    value.type === "mergeTag" &&
    isRecord(value.attrs) &&
    typeof value.attrs.name === "string" &&
    value.attrs.name.length > 0
  ) {
    found.add(value.attrs.name);
  }
  if (value.type === "paragraph") {
    for (const tag of extractTextMergeTags(
      paragraphToPlainText(value as unknown as RichTextParagraph)
    )) {
      found.add(tag);
    }
  }
  for (const child of Object.values(value)) {
    collectMergeTagsFromValue(child, found);
  }
};

/** Collects all unique Merge Tag names found inside an arbitrary value (such as one Block's props). */
export const extractValueMergeTags = (value: unknown): string[] => {
  const found = new Set<string>();
  collectMergeTagsFromValue(value, found);
  return [...found].toSorted();
};

/** Collects all unique Merge Tag names across settings, text, and Block props. */
export const extractDocumentMergeTags = (
  document: BlocksDocument
): string[] => {
  const found = new Set<string>();
  collectMergeTagsFromValue(document.settings, found);
  for (const row of document.rows) {
    collectMergeTagsFromValue(row.props, found);
    for (const column of row.columns) {
      collectMergeTagsFromValue(column.props, found);
      for (const block of column.blocks) {
        collectMergeTagsFromValue(block.props, found);
      }
    }
  }
  return [...found].toSorted();
};

const isAsciiLetter = (ch: string): boolean => {
  const code = ch.codePointAt(0) ?? 0;
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
};

const isAsciiTagNameChar = (ch: string): boolean => {
  const code = ch.codePointAt(0) ?? 0;
  return (
    isAsciiLetter(ch) ||
    (code >= 48 && code <= 57) ||
    ch === "-" ||
    ch === ":" ||
    ch === "_"
  );
};

const isAsciiWhitespace = (ch: string): boolean =>
  ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";

const isAttrNameTerminator = (ch: string): boolean =>
  isAsciiWhitespace(ch) || ch === "=" || ch === ">" || ch === "/";

const HTML_ENTITY_RE =
  /&(?:#x(?<hex>[0-9a-f]+)|#(?<dec>\d+)|(?<named>amp|quot|apos|lt|gt));?/giu;

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  quot: '"',
};

const decodeHtmlEntities = (input: string): string => {
  if (!input.includes("&")) {
    return input;
  }
  return input.replaceAll(HTML_ENTITY_RE, (match, ...args) => {
    const groups = args.at(-1) as
      | { dec?: string; hex?: string; named?: string }
      | undefined;
    if (groups?.hex) {
      const code = Number.parseInt(groups.hex, 16);
      return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code) : "";
    }
    if (groups?.dec) {
      const code = Math.trunc(Number(groups.dec));
      return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code) : "";
    }
    if (groups?.named) {
      const lower = groups.named.toLowerCase();
      return Object.hasOwn(NAMED_HTML_ENTITIES, lower)
        ? (NAMED_HTML_ENTITIES[lower] as string)
        : match;
    }
    return match;
  });
};

const stripCssComments = (css: string): string => {
  let out = "";
  let pos = 0;
  while (pos < css.length) {
    const open = css.indexOf("/*", pos);
    if (open === -1) {
      out += css.slice(pos);
      break;
    }
    out += css.slice(pos, open);
    const close = css.indexOf("*/", open + 2);
    if (close === -1) {
      break;
    }
    pos = close + 2;
  }
  return out;
};

const CSS_ESCAPE_RE =
  /\\(?:(?<hex>[0-9a-f]{1,6})[ \t\n\r\f]?|(?<ch>[\s\S]))/giu;

const decodeCssEscapes = (css: string): string => {
  if (!css.includes("\\")) {
    return css;
  }
  return css.replaceAll(CSS_ESCAPE_RE, (_match, ...args) => {
    const groups = args.at(-1) as { ch?: string; hex?: string } | undefined;
    if (groups?.hex) {
      const code = Number.parseInt(groups.hex, 16);
      return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code) : "";
    }
    return groups?.ch ?? "";
  });
};

const readCssUrlToken = (
  css: string,
  start: number
): { closeIndex: number; rawUrl: string } => {
  let pos = start;
  while (pos < css.length && isAsciiWhitespace(css[pos] ?? "")) {
    pos += 1;
  }
  const quote = css[pos];
  if (quote === "'" || quote === '"') {
    const endQuote = css.indexOf(quote, pos + 1);
    if (endQuote === -1) {
      return { closeIndex: css.length, rawUrl: css.slice(pos + 1) };
    }
    let afterQuote = endQuote + 1;
    while (
      afterQuote < css.length &&
      isAsciiWhitespace(css[afterQuote] ?? "")
    ) {
      afterQuote += 1;
    }
    if (css[afterQuote] === ")") {
      return {
        closeIndex: afterQuote + 1,
        rawUrl: css.slice(pos + 1, endQuote),
      };
    }
    return { closeIndex: endQuote + 1, rawUrl: "" };
  }
  const closeParen = css.indexOf(")", pos);
  if (closeParen === -1) {
    return { closeIndex: css.length, rawUrl: css.slice(pos) };
  }
  return { closeIndex: closeParen + 1, rawUrl: css.slice(pos, closeParen) };
};

const CSS_URL_CALL_RE = /url\s*\(/giu;
// oxlint-disable-next-line no-control-regex -- Strip ASCII control characters to match CSS sanitizer normalization.
const ASCII_CONTROL_RE = /[\u0000-\u001F\u007F]+/gu;

const extractCssUrls = (css: string): string[] => {
  const normalized = decodeCssEscapes(stripCssComments(css)).replaceAll(
    ASCII_CONTROL_RE,
    ""
  );
  const urls: string[] = [];
  CSS_URL_CALL_RE.lastIndex = 0;
  let match = CSS_URL_CALL_RE.exec(normalized);
  while (match !== null) {
    const { closeIndex, rawUrl } = readCssUrlToken(
      normalized,
      match.index + match[0].length
    );
    const trimmed = rawUrl.trim();
    if (trimmed.length > 0) {
      urls.push(trimmed);
    }
    CSS_URL_CALL_RE.lastIndex = closeIndex;
    match = CSS_URL_CALL_RE.exec(normalized);
  }
  return urls;
};

const readAttrValue = (
  html: string,
  start: number
): { abortedAtTag: boolean; end: number; value: string } => {
  const quote = html[start];
  if (quote === '"' || quote === "'") {
    const close = html.indexOf(quote, start + 1);
    if (close === -1) {
      return {
        abortedAtTag: false,
        end: html.length,
        value: html.slice(start + 1),
      };
    }
    return {
      abortedAtTag: false,
      end: close + 1,
      value: html.slice(start + 1, close),
    };
  }
  let pos = start;
  while (
    pos < html.length &&
    !isAsciiWhitespace(html[pos] ?? "") &&
    html[pos] !== ">" &&
    html[pos] !== "<"
  ) {
    pos += 1;
  }
  return {
    abortedAtTag: html[pos] === "<",
    end: pos,
    value: html.slice(start, pos),
  };
};

const collectTagAttrUrls = (
  tagName: string,
  attrName: string,
  rawValue: string,
  urls: string[]
): void => {
  const decoded = decodeHtmlEntities(rawValue).trim();
  if (decoded.length === 0) {
    return;
  }
  if ((tagName === "img" && attrName === "src") || attrName === "background") {
    urls.push(decoded);
    return;
  }
  if (attrName === "style") {
    for (const cssUrl of extractCssUrls(decoded)) {
      urls.push(cssUrl);
    }
  }
};

const skipAsciiWhitespace = (html: string, start: number): number => {
  let pos = start;
  while (pos < html.length && isAsciiWhitespace(html[pos] ?? "")) {
    pos += 1;
  }
  return pos;
};

const scanTagAttributes = (
  html: string,
  start: number,
  tagName: string,
  urls: string[]
): number => {
  let pos = start;
  while (pos < html.length) {
    while (
      pos < html.length &&
      (isAsciiWhitespace(html[pos] ?? "") || html[pos] === "/")
    ) {
      pos += 1;
    }
    if (pos >= html.length || html[pos] === ">") {
      return pos + 1;
    }
    if (html[pos] === "<") {
      return pos;
    }
    const nameStart = pos;
    while (
      pos < html.length &&
      !isAttrNameTerminator(html[pos] ?? "") &&
      html[pos] !== "<"
    ) {
      pos += 1;
    }
    const attrName = html.slice(nameStart, pos).toLowerCase();
    pos = skipAsciiWhitespace(html, pos);
    if (html[pos] !== "=") {
      continue;
    }
    pos = skipAsciiWhitespace(html, pos + 1);
    const { abortedAtTag, end, value } = readAttrValue(html, pos);
    pos = end;
    collectTagAttrUrls(tagName, attrName, value, urls);
    if (abortedAtTag) {
      return pos;
    }
  }
  return html.length;
};

const findClosingStyleTag = (html: string, start: number): number => {
  let pos = start;
  while (pos < html.length) {
    const closeStart = html.indexOf("</", pos);
    if (closeStart === -1) {
      return -1;
    }
    const tagSlice = html.slice(closeStart + 2, closeStart + 7).toLowerCase();
    const afterTag = html[closeStart + 7] ?? "";
    if (
      tagSlice === "style" &&
      (afterTag === "" ||
        afterTag === ">" ||
        afterTag === "/" ||
        isAsciiWhitespace(afterTag))
    ) {
      return closeStart;
    }
    pos = closeStart + 2;
  }
  return -1;
};

const skipComment = (html: string, start: number): number => {
  // Unwrap MSO conditional comment openers (`<!--[if ...]>`) so inner markup is scanned.
  if (html.slice(start + 4, start + 8).toLowerCase() === "[if ") {
    const openerEnd = html.indexOf(">", start + 8);
    return openerEnd === -1 ? html.length : openerEnd + 1;
  }
  if (html.startsWith("<!-->", start)) {
    return start + 5;
  }
  if (html.startsWith("<!--->", start)) {
    return start + 6;
  }
  const closeNormal = html.indexOf("-->", start + 4);
  const closeBang = html.indexOf("--!>", start + 4);
  if (closeNormal === -1 && closeBang === -1) {
    return html.length;
  }
  if (closeNormal === -1) {
    return closeBang + 4;
  }
  if (closeBang === -1) {
    return closeNormal + 3;
  }
  return closeBang < closeNormal ? closeBang + 4 : closeNormal + 3;
};

const scanHtmlForUrls = (html: string, urls: string[]): void => {
  let pos = 0;
  while (pos < html.length) {
    const lt = html.indexOf("<", pos);
    if (lt === -1) {
      break;
    }
    if (html.startsWith("<!--", lt)) {
      pos = skipComment(html, lt);
      continue;
    }
    const nextChar = html[lt + 1] ?? "";
    if (nextChar === "/" || nextChar === "!" || nextChar === "?") {
      const gt = html.indexOf(">", lt + 2);
      pos = gt === -1 ? html.length : gt + 1;
      continue;
    }
    if (!isAsciiLetter(nextChar)) {
      pos = lt + 1;
      continue;
    }
    const nameStart = lt + 1;
    let nameEnd = nameStart;
    while (nameEnd < html.length && isAsciiTagNameChar(html[nameEnd] ?? "")) {
      nameEnd += 1;
    }
    const tagName = html.slice(nameStart, nameEnd).toLowerCase();
    pos = scanTagAttributes(html, nameEnd, tagName, urls);
    if (tagName === "style") {
      const closeStyle = findClosingStyleTag(html, pos);
      const cssBody =
        closeStyle === -1 ? html.slice(pos) : html.slice(pos, closeStyle);
      for (const cssUrl of extractCssUrls(cssBody)) {
        urls.push(cssUrl);
      }
      if (closeStyle === -1) {
        break;
      }
      const closeGt = html.indexOf(">", closeStyle + 7);
      pos = closeGt === -1 ? html.length : closeGt + 1;
    }
  }
};

/**
 * Extracts `<img src>`, `background` attribute, MSO conditional markup, and
 * inline/block CSS `url(...)` references from both raw and sanitized HTML so no
 * parser-differential or entity-encoded URL can survive `sanitizeEmailHtml()`.
 */
export const extractHtmlImgUrls = (html: string): string[] => {
  const found: string[] = [];
  scanHtmlForUrls(html, found);
  const sanitized = sanitizeEmailHtml(html);
  if (sanitized !== html) {
    scanHtmlForUrls(sanitized, found);
  }
  return [...new Set(found)];
};

const addNonEmptyUrl = (urls: Set<string>, value: unknown): void => {
  if (typeof value === "string" && value.length > 0) {
    urls.add(value);
  }
};

const collectBlockImageUrls = (
  block: BlocksDocument["rows"][number]["columns"][number]["blocks"][number],
  urls: Set<string>,
  customBlockMap?: ReadonlyMap<string, CustomBlockDefinition>
): void => {
  const props = block.props as Record<string, unknown>;
  if (block.type === "image") {
    addNonEmptyUrl(urls, props.src);
    return;
  }
  if (block.type === "video") {
    addNonEmptyUrl(urls, props.thumbnail);
    addNonEmptyUrl(urls, props.playThumbnail);
    return;
  }
  if (block.type === "html" && typeof props.html === "string") {
    for (const src of extractHtmlImgUrls(props.html)) {
      urls.add(src);
    }
    return;
  }
  if (block.type === "custom") {
    const def = customBlockMap?.get(block.props.customType);
    if (def) {
      for (const field of def.fields) {
        if (field.type === "image") {
          addNonEmptyUrl(urls, block.props.data[field.key]);
        }
      }
    }
    addNonEmptyUrl(urls, block.props.data.imageUrl);
  }
};

/** Collects every image, video thumbnail, playThumbnail, HTML `<img>`/CSS `url()`, custom `type: "image"` field, and background image URL in a document. */
export const extractDocumentImageUrls = (
  document: BlocksDocument,
  customBlockMap?: ReadonlyMap<string, CustomBlockDefinition>
): Set<string> => {
  const urls = new Set<string>();
  for (const row of document.rows) {
    addNonEmptyUrl(urls, row.props.backgroundImage?.url);
    for (const column of row.columns) {
      addNonEmptyUrl(urls, column.props.backgroundImage?.url);
      for (const block of column.blocks) {
        collectBlockImageUrls(block, urls, customBlockMap);
      }
    }
  }
  return urls;
};

/** Finds a Block and its parent Row/Column metadata inside a document. */
export const locateBlock = (
  document: BlocksDocument,
  blockId: string
):
  | {
      readonly block: Block;
      readonly rowId: string;
      readonly rowIndex: number;
      readonly columnId: string;
      readonly blockIndex: number;
    }
  | undefined => {
  for (const [rowIndex, row] of document.rows.entries()) {
    for (const column of row.columns) {
      const blockIndex = column.blocks.findIndex(
        (candidate) => candidate.id === blockId
      );
      const block = column.blocks[blockIndex];
      if (block) {
        return {
          block,
          blockIndex,
          columnId: column.id,
          rowId: row.id,
          rowIndex,
        };
      }
    }
  }
  return undefined;
};

/** Finds the parent Row ID of a Column inside a document. */
export const findRowIdForColumn = (
  document: BlocksDocument,
  columnId: string
): string | undefined => {
  for (const row of document.rows) {
    if (row.columns.some((column) => column.id === columnId)) {
      return row.id;
    }
  }
  return undefined;
};
