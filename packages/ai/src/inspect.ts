import type {
  Block,
  BlocksDocument,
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

const isAsciiWhitespace = (ch: string): boolean =>
  ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";

const isAttrNameTerminator = (ch: string): boolean =>
  isAsciiWhitespace(ch) || ch === "=" || ch === ">" || ch === "/";

const readAttrValue = (
  html: string,
  start: number
): { end: number; value: string } => {
  const quote = html[start];
  if (quote === '"' || quote === "'") {
    const close = html.indexOf(quote, start + 1);
    if (close === -1) {
      return { end: html.length, value: html.slice(start + 1) };
    }
    return { end: close + 1, value: html.slice(start + 1, close) };
  }
  let pos = start;
  while (
    pos < html.length &&
    !isAsciiWhitespace(html[pos] ?? "") &&
    html[pos] !== ">"
  ) {
    pos += 1;
  }
  return { end: pos, value: html.slice(start, pos) };
};

const scanImgTagSrcs = (
  html: string,
  start: number
): { end: number; srcs: string[] } => {
  const srcs: string[] = [];
  let pos = start;
  while (pos < html.length) {
    while (
      pos < html.length &&
      (isAsciiWhitespace(html[pos] ?? "") || html[pos] === "/")
    ) {
      pos += 1;
    }
    if (pos >= html.length || html[pos] === ">") {
      return { end: pos + 1, srcs };
    }
    const nameStart = pos;
    while (pos < html.length && !isAttrNameTerminator(html[pos] ?? "")) {
      pos += 1;
    }
    const attrName = html.slice(nameStart, pos).toLowerCase();
    while (pos < html.length && isAsciiWhitespace(html[pos] ?? "")) {
      pos += 1;
    }
    if (html[pos] !== "=") {
      continue;
    }
    pos += 1;
    while (pos < html.length && isAsciiWhitespace(html[pos] ?? "")) {
      pos += 1;
    }
    const { end, value } = readAttrValue(html, pos);
    pos = end;
    if (attrName === "src") {
      const trimmed = value.trim();
      if (trimmed.length > 0) {
        srcs.push(trimmed);
      }
    }
  }
  return { end: html.length, srcs };
};

/** Extracts exact `src` attribute URLs from `<img>` tags inside an HTML fragment (quote-aware, ignoring `data-src`). */
export const extractHtmlImgUrls = (html: string): string[] => {
  const urls: string[] = [];
  const lower = html.toLowerCase();
  let pos = 0;
  while (pos < html.length) {
    const tagStart = lower.indexOf("<img", pos);
    if (tagStart === -1) {
      break;
    }
    const afterName = tagStart + 4;
    const nextChar = html[afterName] ?? "";
    if (
      afterName < html.length &&
      !isAsciiWhitespace(nextChar) &&
      nextChar !== "/" &&
      nextChar !== ">"
    ) {
      pos = afterName;
      continue;
    }
    const { end, srcs } = scanImgTagSrcs(html, afterName);
    for (const src of srcs) {
      urls.push(src);
    }
    pos = end;
  }
  return urls;
};

const addNonEmptyUrl = (urls: Set<string>, value: unknown): void => {
  if (typeof value === "string" && value.length > 0) {
    urls.add(value);
  }
};

const collectBlockImageUrls = (
  block: BlocksDocument["rows"][number]["columns"][number]["blocks"][number],
  urls: Set<string>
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
    addNonEmptyUrl(urls, block.props.data.imageUrl);
  }
};

/** Collects every image, video thumbnail, playThumbnail, HTML `<img>`, and background image URL in a document. */
export const extractDocumentImageUrls = (
  document: BlocksDocument
): Set<string> => {
  const urls = new Set<string>();
  for (const row of document.rows) {
    addNonEmptyUrl(urls, row.props.backgroundImage?.url);
    for (const column of row.columns) {
      addNonEmptyUrl(urls, column.props.backgroundImage?.url);
      for (const block of column.blocks) {
        collectBlockImageUrls(block, urls);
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
