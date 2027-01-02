import {
  BUILTIN_CUSTOM_BLOCKS,
  formatMergeTag,
  isHtmlDocument,
  loadDocument,
  MailquiltError,
  sanitizeEmailHtml,
} from "@mailquilt/core";
import type {
  Block,
  CustomBlockDefinition,
  CustomBlockRenderContext,
  MergeTagSyntax,
  RichTextParagraph,
  Row,
  TableCell,
  TestPersona,
} from "@mailquilt/core";
import {
  isHiddenOn,
  menuLinks,
  MERGE_TAG,
  resolveCustomBlockMap,
  SOCIAL_NETWORKS,
  TABLE_LOOK,
  videoLabel,
  videoShown,
} from "@mailquilt/core/internal";

import {
  formatConditionWrapper,
  formatLoopWrapper,
  prepareDynamicDocument,
  rewriteMergeTagsInString,
  substituteString,
} from "./dynamic-render.js";
import type { DynamicWrapperPair } from "./dynamic-render.js";
import { KEEP_CASE_IN_TEXT } from "./text-patterns.js";

// An email as plain text, for email apps that show only text: its words, each
// link's URL, and each Merge Tag as written, so a sending service still fills
// it in.

type Inline = NonNullable<RichTextParagraph["content"]>[number];

const hrefOf = ({ marks }: Inline) =>
  marks?.find((mark) => mark.type === "link")?.attrs.href;

interface Span {
  end: number;
  start: number;
}

/** Writes a Heading's words in capitals, in the email's language. */
type Capitals = (text: string, preserved?: readonly Span[]) => string;

/**
 * Capitals in `language`, or in no language in particular when it isn't a
 * code a browser knows, such as a Merge Tag. Each URL, email address and Merge
 * Tag stays as written, as one could stop working.
 */
const capitalsIn = (language: string | undefined): Capitals => {
  let locale: string | undefined;
  if (language) {
    try {
      [locale] = Intl.getCanonicalLocales(language);
    } catch {
      locale = undefined;
    }
  }
  const upper = (piece: string) =>
    locale === undefined
      ? piece.toUpperCase()
      : piece.toLocaleUpperCase(locale);
  return (text, preserved = []) => {
    const spans = [
      ...preserved,
      ...Array.from(text.matchAll(KEEP_CASE_IN_TEXT), ({ 0: kept, index }) => ({
        end: index + kept.length,
        start: index,
      })),
    ].toSorted((a, b) => a.start - b.start || a.end - b.end);
    let capitals = "";
    let from = 0;
    for (const { end, start } of spans) {
      if (start > from) {
        capitals += upper(text.slice(from, start));
      }
      if (end > from) {
        const keepFrom = Math.max(start, from);
        capitals += text.slice(keepFrom, end);
        from = end;
      }
    }
    return capitals + upper(text.slice(from));
  };
};

/**
 * A run of text as written, in capitals for a Heading, then its link's URL,
 * unless the text already is the URL.
 */
const runToText = (
  run: string,
  href: string | undefined,
  capitals: Capitals | undefined,
  preserved: readonly Span[] = []
) => {
  const isUrl = href === run.trim() || href === `mailto:${run.trim()}`;
  const written = capitals && !isUrl ? capitals(run, preserved) : run;
  return href === undefined || isUrl ? written : `${written} (${href})`;
};

/**
 * A line of text, with a Heading's words in capitals. A link's URL follows its
 * text, read across any change of formatting or line break, so a partly bold
 * link is one.
 */
const lineToText = (
  inline: Inline[] = [],
  capitals?: Capitals,
  syntax?: MergeTagSyntax
) => {
  let line = "";
  // Text with the same link, or none.
  let run = "";
  let preserved: Span[] = [];
  let href: string | undefined;
  // Line breaks wait for the next text, to join its run if it has the same
  // link, or else to follow the URL of the run before.
  let breaks = "";
  for (const node of inline) {
    if (node.type === "hardBreak") {
      breaks += "\n";
      continue;
    }
    const nodeHrefRaw = hrefOf(node);
    const nodeHref =
      nodeHrefRaw === undefined
        ? undefined
        : rewriteMergeTagsInString(nodeHrefRaw, syntax);
    if (nodeHref === href) {
      run += breaks;
    } else {
      line += runToText(run, href, capitals, preserved) + breaks;
      run = "";
      preserved = [];
      href = nodeHref;
    }
    breaks = "";
    if (node.type === "mergeTag") {
      const tag =
        (syntax && syntax !== "handlebars") || node.attrs.fallback
          ? formatMergeTag(node.attrs.name, {
              fallback: node.attrs.fallback,
              syntax,
            })
          : `{{${node.attrs.name}}}`;
      preserved.push({ end: run.length + tag.length, start: run.length });
      run += tag;
    } else if (syntax && syntax !== "handlebars" && MERGE_TAG.test(node.text)) {
      let lastIndex = 0;
      MERGE_TAGS.lastIndex = 0;
      for (
        let match = MERGE_TAGS.exec(node.text);
        match !== null;
        match = MERGE_TAGS.exec(node.text)
      ) {
        if (match.index > lastIndex) {
          run += node.text.slice(lastIndex, match.index);
        }
        const formattedTag = formatMergeTag(match[0].slice(2, -2).trim(), {
          syntax,
        });
        preserved.push({
          end: run.length + formattedTag.length,
          start: run.length,
        });
        run += formattedTag;
        lastIndex = match.index + match[0].length;
      }
      if (lastIndex < node.text.length) {
        run += node.text.slice(lastIndex);
      }
    } else {
      run += node.text;
    }
  }
  return line + runToText(run, href, capitals, preserved) + breaks;
};

const BASIC_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

const decodePlainTextEntities = (text: string) =>
  text.replaceAll(
    /&(?:#(?<dec>\d+)|#[xX](?<hex>[\da-fA-F]+)|(?<named>amp|apos|gt|lt|nbsp|quot));/gu,
    (match, ...args) => {
      const groups = args.at(-1) as {
        dec?: string;
        hex?: string;
        named?: string;
      };
      if (groups.dec !== undefined) {
        const code = Math.trunc(Number(groups.dec));
        return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code) : "";
      }
      if (groups.hex !== undefined) {
        const code = Number.parseInt(groups.hex, 16);
        return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code) : "";
      }
      if (groups.named !== undefined) {
        return BASIC_HTML_ENTITIES[groups.named] ?? match;
      }
      return match;
    }
  );

const SANITIZED_HREF = /(?:^|\s)href="(?<href>[^"]+)"/iu;

/**
 * Lowercases ASCII letters `A`–`Z` without changing UTF-16 code unit length
 * (unlike `toLowerCase()`, which expands characters such as Turkish `İ`).
 */
export const asciiLowerCase = (value: string): string =>
  value.replaceAll(/[A-Z]/gu, (ch) => ch.toLowerCase());

export const isHtmlWhitespace = (ch: string | undefined): boolean =>
  ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";

export const isTagNameBoundary = (ch: string | undefined): boolean =>
  ch === undefined || isHtmlWhitespace(ch) || ch === ">" || ch === "/";

/**
 * Extracts the inner HTML of the first matched `<body>...</body>` element in
 * linear time, or returns `undefined` when no closed `<body>` element exists.
 */
export const extractBodyInnerHtml = (html: string): string | undefined => {
  const lower = asciiLowerCase(html);
  let search = 0;

  while (search < lower.length) {
    const openStart = lower.indexOf("<body", search);
    if (openStart === -1) {
      return undefined;
    }
    if (!isTagNameBoundary(lower[openStart + 5])) {
      search = openStart + 5;
      continue;
    }
    const openGt = lower.indexOf(">", openStart + 5);
    if (openGt === -1) {
      return undefined;
    }
    const closeStart = lower.indexOf("</body>", openGt + 1);
    if (closeStart === -1) {
      return undefined;
    }
    return html.slice(openGt + 1, closeStart);
  }
  return undefined;
};

const formatAnchorInner = (attrs: string, inner: string): string => {
  const hrefMatch = SANITIZED_HREF.exec(attrs);
  const rawHref = hrefMatch?.groups?.href;
  if (!rawHref) {
    return inner;
  }
  const decodedHref = decodePlainTextEntities(rawHref).trim();
  if (!decodedHref) {
    return inner;
  }
  const visibleLabel = decodePlainTextEntities(
    inner.replaceAll(/<[^>]+>/gu, "")
  )
    .replaceAll(/\s+/gu, " ")
    .trim();
  if (visibleLabel === "") {
    return rawHref;
  }
  if (
    decodedHref === visibleLabel ||
    decodedHref === `mailto:${visibleLabel}`
  ) {
    return inner;
  }
  return `${inner} (${rawHref})`;
};

const formatSanitizedAnchors = (sanitizedHtml: string): string => {
  const lower = asciiLowerCase(sanitizedHtml);
  if (!lower.includes("<a")) {
    return sanitizedHtml;
  }
  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < sanitizedHtml.length) {
    const openStart = lower.indexOf("<a", cursor);
    if (openStart === -1) {
      chunks.push(sanitizedHtml.slice(cursor));
      break;
    }
    if (!isTagNameBoundary(lower[openStart + 2])) {
      chunks.push(sanitizedHtml.slice(cursor, openStart + 2));
      cursor = openStart + 2;
      continue;
    }
    const openGt = lower.indexOf(">", openStart + 2);
    if (openGt === -1) {
      chunks.push(sanitizedHtml.slice(cursor));
      break;
    }
    const closeStart = lower.indexOf("</a>", openGt + 1);
    if (closeStart === -1) {
      chunks.push(sanitizedHtml.slice(cursor));
      break;
    }
    chunks.push(sanitizedHtml.slice(cursor, openStart));
    const attrs = sanitizedHtml.slice(openStart + 2, openGt);
    const inner = sanitizedHtml.slice(openGt + 1, closeStart);
    chunks.push(formatAnchorInner(attrs, inner));
    cursor = closeStart + 4;
  }
  return chunks.join("");
};

/** Options for `htmlToPlainText`. */
export interface HtmlToPlainTextOptions {
  /** When `false`, drops anchor `href` URLs and keeps only visible link text. Defaults to `true`. */
  readonly includeLinks?: boolean | undefined;
  /**
   * Maximum HTML nesting depth tracked while stripping hidden preheader
   * elements (`div` and `span`). Defaults to `64`.
   */
  readonly maxDepth?: number | undefined;
}

const DEFAULT_HTML_MAX_DEPTH = 64;

const resolveMaxDepth = (maxDepth: number | undefined): number =>
  maxDepth !== undefined && Number.isFinite(maxDepth) && maxDepth > 0
    ? Math.floor(maxDepth)
    : DEFAULT_HTML_MAX_DEPTH;

export const hasStyleDisplayNone = (styleValue: string): boolean => {
  let start = 0;
  while (start < styleValue.length) {
    const semi = styleValue.indexOf(";", start);
    const end = semi === -1 ? styleValue.length : semi;
    const decl = styleValue.slice(start, end);
    const colon = decl.indexOf(":");
    if (colon !== -1) {
      const prop = decl.slice(0, colon).trim();
      if (prop === "display") {
        let val = decl.slice(colon + 1).trim();
        const bang = val.indexOf("!");
        if (bang !== -1 && val.slice(bang + 1).trim() === "important") {
          val = val.slice(0, bang).trim();
        }
        if (val === "none") {
          return true;
        }
      }
    }
    start = end + 1;
  }
  return false;
};

export const skipHtmlWhitespace = (input: string, start: number): number => {
  let index = start;
  while (index < input.length && isHtmlWhitespace(input[index])) {
    index += 1;
  }
  return index;
};

export const readHtmlAttributeValue = (
  lower: string,
  start: number
): { readonly nextIndex: number; readonly value: string } | null => {
  const quote = lower[start];
  if (quote === '"' || quote === "'") {
    const closeIndex = lower.indexOf(quote, start + 1);
    if (closeIndex === -1) {
      return null;
    }
    return {
      nextIndex: closeIndex + 1,
      value: lower.slice(start + 1, closeIndex),
    };
  }
  let index = start;
  while (
    index < lower.length &&
    !isHtmlWhitespace(lower[index]) &&
    lower[index] !== ">" &&
    lower[index] !== "/"
  ) {
    index += 1;
  }
  return { nextIndex: index, value: lower.slice(start, index) };
};

interface ParsedHiddenOpenTag {
  readonly end: number;
  readonly isHidden: boolean;
  readonly selfClosing: boolean;
}

const matchHiddenTagName = (
  lower: string,
  tagStart: number
): "div" | "span" | null => {
  if (
    lower.startsWith("<div", tagStart) &&
    isTagNameBoundary(lower[tagStart + 4])
  ) {
    return "div";
  }
  if (
    lower.startsWith("<span", tagStart) &&
    isTagNameBoundary(lower[tagStart + 5])
  ) {
    return "span";
  }
  return null;
};

const isHiddenAttribute = (attrName: string, value: string): boolean =>
  (attrName === "data-mq-preheader" && value === "true") ||
  (attrName === "data-mailquilt-preheader" &&
    (value === "true" || value === "")) ||
  (attrName === "style" && hasStyleDisplayNone(value));

const parseHiddenOpeningTag = (
  lower: string,
  tagStart: number,
  tagName: "div" | "span"
): ParsedHiddenOpenTag | null => {
  let index = tagStart + 1 + tagName.length;
  let isHidden = false;

  while (index < lower.length) {
    index = skipHtmlWhitespace(lower, index);
    if (index >= lower.length) {
      return null;
    }
    const ch = lower[index];
    if (ch === ">") {
      return { end: index + 1, isHidden, selfClosing: false };
    }
    if (ch === "/") {
      if (lower[index + 1] === ">") {
        return { end: index + 2, isHidden, selfClosing: true };
      }
      index += 1;
      continue;
    }
    const nameStart = index;
    while (
      index < lower.length &&
      !isHtmlWhitespace(lower[index]) &&
      lower[index] !== "=" &&
      lower[index] !== ">" &&
      lower[index] !== "/"
    ) {
      index += 1;
    }
    if (index === nameStart) {
      index += 1;
      continue;
    }
    const attrName = lower.slice(nameStart, index);
    index = skipHtmlWhitespace(lower, index);
    if (lower[index] === "=") {
      index = skipHtmlWhitespace(lower, index + 1);
      const parsedValue = readHtmlAttributeValue(lower, index);
      if (!parsedValue) {
        return null;
      }
      if (isHiddenAttribute(attrName, parsedValue.value)) {
        isHidden = true;
      }
      index = parsedValue.nextIndex;
    } else if (attrName === "data-mailquilt-preheader") {
      isHidden = true;
    }
  }
  return null;
};

const findMatchingHiddenClose = (
  lower: string,
  contentStart: number,
  tagName: "div" | "span",
  maxDepth: number
): number => {
  const openPrefix = `<${tagName}`;
  const closePrefix = `</${tagName}`;
  let depth = 1;
  let index = contentStart;

  while (index < lower.length) {
    const nextLt = lower.indexOf("<", index);
    if (nextLt === -1) {
      return lower.length;
    }
    if (
      lower.startsWith(openPrefix, nextLt) &&
      isTagNameBoundary(lower[nextLt + openPrefix.length])
    ) {
      const nested = parseHiddenOpeningTag(lower, nextLt, tagName);
      if (!nested) {
        return lower.length;
      }
      if (!nested.selfClosing) {
        depth += 1;
        if (depth > maxDepth) {
          return lower.length;
        }
      }
      index = nested.end;
      continue;
    }
    if (
      lower.startsWith(closePrefix, nextLt) &&
      isTagNameBoundary(lower[nextLt + closePrefix.length])
    ) {
      const closeGt = lower.indexOf(">", nextLt + closePrefix.length);
      if (closeGt === -1) {
        return lower.length;
      }
      depth -= 1;
      index = closeGt + 1;
      if (depth === 0) {
        return index;
      }
      continue;
    }
    index = nextLt + 1;
  }
  return lower.length;
};

const stripPreheaderDivs = (rawHtml: string, maxDepth: number): string => {
  const lower = asciiLowerCase(rawHtml);
  if (
    !lower.includes("data-mq-preheader") &&
    !lower.includes("data-mailquilt-preheader") &&
    !lower.includes("display")
  ) {
    return rawHtml;
  }
  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < rawHtml.length) {
    const nextLt = lower.indexOf("<", cursor);
    if (nextLt === -1) {
      chunks.push(rawHtml.slice(cursor));
      break;
    }
    const tagName = matchHiddenTagName(lower, nextLt);
    if (tagName === null) {
      chunks.push(rawHtml.slice(cursor, nextLt + 1));
      cursor = nextLt + 1;
      continue;
    }
    const open = parseHiddenOpeningTag(lower, nextLt, tagName);
    if (!open) {
      chunks.push(rawHtml.slice(cursor));
      break;
    }
    if (!open.isHidden) {
      chunks.push(rawHtml.slice(cursor, open.end));
      cursor = open.end;
      continue;
    }
    chunks.push(rawHtml.slice(cursor, nextLt));
    cursor = open.selfClosing
      ? open.end
      : findMatchingHiddenClose(lower, open.end, tagName, maxDepth);
  }
  return chunks.join("");
};

/**
 * Strips hidden preheader and `display:none` `<div>`/`<span>` containers with
 * bounded nesting depth. Internal helper shared with `check-deliverability.ts`.
 */
export const stripHiddenPreheaderHtml = (
  rawHtml: string,
  maxDepth?: number
): string => stripPreheaderDivs(rawHtml, resolveMaxDepth(maxDepth));

const stripRawTextElements = (
  rawHtml: string,
  tagName: "head" | "script" | "style"
): string => {
  const lower = asciiLowerCase(rawHtml);
  const openPrefix = `<${tagName}`;
  if (!lower.includes(openPrefix)) {
    return rawHtml;
  }
  const closePrefix = `</${tagName}`;
  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < rawHtml.length) {
    const start = lower.indexOf(openPrefix, cursor);
    if (start === -1) {
      chunks.push(rawHtml.slice(cursor));
      break;
    }
    if (!isTagNameBoundary(lower[start + openPrefix.length])) {
      chunks.push(rawHtml.slice(cursor, start + openPrefix.length));
      cursor = start + openPrefix.length;
      continue;
    }
    const openGt = lower.indexOf(">", start + openPrefix.length);
    if (openGt === -1) {
      chunks.push(rawHtml.slice(cursor));
      break;
    }
    let closeSearch = openGt + 1;
    let closeEnd = -1;
    let noMoreCloseTags = false;
    while (closeSearch < lower.length) {
      const closeStart = lower.indexOf(closePrefix, closeSearch);
      if (closeStart === -1) {
        noMoreCloseTags = true;
        break;
      }
      if (!isTagNameBoundary(lower[closeStart + closePrefix.length])) {
        closeSearch = closeStart + closePrefix.length;
        continue;
      }
      const closeGt = lower.indexOf(">", closeStart + closePrefix.length);
      if (closeGt === -1) {
        noMoreCloseTags = true;
        break;
      }
      closeEnd = closeGt + 1;
      break;
    }
    if (noMoreCloseTags) {
      chunks.push(rawHtml.slice(cursor));
      break;
    }
    if (closeEnd === -1) {
      chunks.push(rawHtml.slice(cursor, openGt + 1));
      cursor = openGt + 1;
      continue;
    }
    chunks.push(rawHtml.slice(cursor, start));
    cursor = closeEnd;
  }
  return chunks.join("");
};

/**
 * Sanitizes email HTML and converts it into readable plain text, preserving
 * link URLs (unless `includeLinks: false`) and Merge Tags.
 *
 * Uses a strictly linear-time scanner to strip `<head>`, `<style>`, `<script>`,
 * and hidden preheader `<div>`/`<span>` elements (`data-mq-preheader="true"`,
 * `data-mailquilt-preheader`, and inline `display:none`), with bounded nesting
 * depth via `maxDepth` (default `64`).
 *
 * @param rawHtml - Raw HTML string to convert.
 * @param options - Optional conversion settings (`includeLinks`, `maxDepth`).
 * @returns Readable plain-text string.
 */
export const htmlToPlainText = (
  rawHtml: string,
  options: HtmlToPlainTextOptions = {}
): string => {
  const { includeLinks = true } = options;
  const maxDepth = resolveMaxDepth(options.maxDepth);
  const withoutRaw = stripRawTextElements(
    stripRawTextElements(stripRawTextElements(rawHtml, "head"), "style"),
    "script"
  );
  const withoutHead = stripPreheaderDivs(withoutRaw, maxDepth);
  const sanitized = sanitizeEmailHtml(withoutHead, {
    allowMsoConditionals: false,
  });
  if (sanitized.trim() === "") {
    return "";
  }
  const withLinks = includeLinks
    ? formatSanitizedAnchors(sanitized)
    : sanitized;
  const withBreaks = withLinks
    .replaceAll(/<br\s*\/?>/giu, "\n")
    .replaceAll(
      /<\/(?:p|div|li|tr|h[1-6]|blockquote|caption|figcaption)>/giu,
      "\n"
    )
    .replaceAll(/<hr\s*\/?>/giu, "\n")
    .replaceAll(/<\/(?:td|th)>/giu, " ")
    .replaceAll(/<[^>]+>/gu, "");
  return decodePlainTextEntities(withBreaks)
    .split("\n")
    .map((line) => line.replaceAll(/[ \t\f\r]+/gu, " ").trim())
    .join("\n")
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim();
};

const formatTableRow = (row: readonly TableCell[]) =>
  row.map(({ text }) => text.replaceAll(/\s+/gu, " ").trim()).join(" | ");

const tableToText = ({
  headerRow = TABLE_LOOK.headerRow,
  rows,
}: Extract<Block, { type: "table" }>["props"]) => {
  if (headerRow && rows.length > 0) {
    const [head, ...body] = rows;
    const headLine = head ? formatTableRow(head) : "";
    if (body.length === 0) {
      return headLine;
    }
    const separator = "-".repeat(Math.max(3, headLine.length));
    return [headLine, separator, ...body.map(formatTableRow)].join("\n");
  }
  return rows.map(formatTableRow).join("\n");
};

const customBlockToText = (
  props: Extract<Block, { type: "custom" }>["props"],
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>,
  renderContext: CustomBlockRenderContext
) => {
  const definition = customBlocks.get(props.customType);
  if (!definition) {
    return "";
  }
  if (definition.renderText) {
    return definition.renderText(props.data, renderContext);
  }
  return htmlToPlainText(definition.renderHtml(props.data, renderContext));
};

const videoToText = (props: Extract<Block, { type: "video" }>["props"]) => {
  const shown = videoShown(props);
  // Until it has a link and a thumbnail, it's left out, as in the HTML.
  if (!shown) {
    return "";
  }
  const alt = props.alt?.trim() ? `[${props.alt}]` : "";
  if (shown.line) {
    return [alt, `${videoLabel(props)}: ${shown.url}`]
      .filter(Boolean)
      .join("\n");
  }
  return alt ? `${alt} (${shown.url})` : shown.url;
};

const imageToText = ({
  alt = "",
  href,
  src,
}: Extract<Block, { type: "image" }>["props"]) => {
  // Until it has a URL, there's no image, as in the HTML.
  if (src === undefined || alt.trim() === "") {
    return "";
  }
  return href === undefined ? `[${alt}]` : `[${alt}] (${href})`;
};

/** A Block as text, or nothing for one with no words. */
const blockToText = (
  block: Block,
  capitals: Capitals,
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>,
  renderContext: CustomBlockRenderContext,
  syntax?: MergeTagSyntax
) => {
  switch (block.type) {
    case "heading": {
      return block.props.content.content
        .map((paragraph) => lineToText(paragraph.content, capitals, syntax))
        .join("\n");
    }
    case "text": {
      return block.props.content.content
        .map((node) =>
          node.type === "paragraph"
            ? lineToText(node.content, undefined, syntax)
            : node.content
                .map(
                  ({ content: [item] }, index) =>
                    `${node.type === "bulletList" ? "-" : `${index + 1}.`} ${lineToText(item.content, undefined, syntax)}`
                )
                .join("\n")
        )
        .join("\n");
    }
    case "button": {
      const { href, label } = block.props;
      const text = href === undefined ? label : `${label}: ${href}`;
      return rewriteMergeTagsInString(text, syntax);
    }
    case "image": {
      return rewriteMergeTagsInString(imageToText(block.props), syntax);
    }
    case "social": {
      return rewriteMergeTagsInString(
        block.props.links
          .flatMap(({ network, url }) =>
            url === undefined ? [] : [`${SOCIAL_NETWORKS[network]}: ${url}`]
          )
          .join("\n"),
        syntax
      );
    }
    case "menu": {
      return rewriteMergeTagsInString(
        menuLinks(block.props)
          .shown.map(({ label, url }) => `${label}: ${url}`)
          .join("\n"),
        syntax
      );
    }
    case "video": {
      return rewriteMergeTagsInString(videoToText(block.props), syntax);
    }
    case "divider":
    case "spacer": {
      return "";
    }
    case "html": {
      return rewriteMergeTagsInString(
        htmlToPlainText(block.props.html),
        syntax
      );
    }
    case "table": {
      return rewriteMergeTagsInString(tableToText(block.props), syntax);
    }
    case "custom": {
      return rewriteMergeTagsInString(
        customBlockToText(block.props, customBlocks, renderContext),
        syntax
      );
    }
    // Never reached, as core checked each Block's type. A type this doesn't
    // handle fails to compile here.
    default: {
      const unknown: never = block;
      throw new Error(`Can't write unknown Block ${JSON.stringify(unknown)}`);
    }
  }
};

const MERGE_TAGS = new RegExp(MERGE_TAG.source, "gu");

/** Options for `renderText`. */
export interface RenderTextOptions {
  /**
   * Sample values for Merge Tags, keyed by tag name. Any `{{name}}` whose
   * trimmed name has a string value in `sampleValues` is replaced with that
   * value; tags not listed stay as written.
   */
  sampleValues?: Readonly<Record<string, string>> | undefined;
  /**
   * Custom Block definitions used to render `custom` Blocks. Built-in Custom
   * Blocks (such as `countdown`) are included automatically unless overridden.
   */
  customBlocks?: readonly CustomBlockDefinition[] | undefined;
  /** Optional translation locale key resolved from `document.translations`. */
  locale?: string | undefined;
  /** Optional ESP syntax for Merge Tags. Overrides `settings.mergeTagSyntax`. */
  mergeTagSyntax?: MergeTagSyntax | undefined;
  /** Optional Test Persona used to evaluate Conditions, expand Loops, and fill Merge Tags. */
  persona?: TestPersona | undefined;
}

const wrapPlainTextDynamic = (
  text: string,
  pair: DynamicWrapperPair | undefined
): string => (pair ? `${pair.open}\n${text}\n${pair.close}` : text);

const renderRowsToText = (
  rows: readonly Row[],
  capitals: Capitals,
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>,
  renderContext: CustomBlockRenderContext,
  syntax: MergeTagSyntax,
  emitDynamic: boolean
): string => {
  const parts: string[] = [];
  for (const row of rows) {
    if (isHiddenOn(row, "desktop")) {
      continue;
    }
    const blockParts: string[] = [];
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (isHiddenOn(block, "desktop")) {
          continue;
        }
        const rendered = blockToText(
          block,
          capitals,
          customBlocks,
          renderContext,
          syntax
        );
        if (rendered.trim() === "") {
          continue;
        }
        blockParts.push(
          emitDynamic && block.props.condition
            ? wrapPlainTextDynamic(
                rendered,
                formatConditionWrapper(block.props.condition, syntax)
              )
            : rendered
        );
      }
    }
    if (blockParts.length === 0) {
      continue;
    }
    let rowText = blockParts.join("\n\n");
    if (emitDynamic) {
      if (row.props.loop) {
        rowText = wrapPlainTextDynamic(
          rowText,
          formatLoopWrapper(row.props.loop, syntax)
        );
      }
      if (row.props.condition) {
        rowText = wrapPlainTextDynamic(
          rowText,
          formatConditionWrapper(row.props.condition, syntax)
        );
      }
    }
    parts.push(rowText);
  }
  return parts.join("\n\n");
};

const applySampleValues = (
  text: string,
  sampleValues: Readonly<Record<string, string>>
) =>
  text.replaceAll(MERGE_TAGS, (tag) => {
    const name = tag.slice(2, -2).trim();
    if (!Object.hasOwn(sampleValues, name)) {
      return tag;
    }
    const sample = sampleValues[name];
    return typeof sample === "string" ? sample : tag;
  });

/**
 * Synchronously writes a saved email (`BlocksDocument` or `HtmlDocument`) as
 * plain text without loading the HTML email compiler. Uses `settings.plainText` when
 * set (applying `locale`, `persona`, `sampleValues`, and `mergeTagSyntax`); otherwise
 * converts desktop-visible Blocks (or HTML) into clean text.
 *
 * @param document - Mailquilt email document (`BlocksDocument`, `HtmlDocument`, or older `v1`–`v6` JSON).
 * @param options - Optional locale, Merge Tag syntax, persona, sample values, and Custom Blocks.
 * @returns Plain-text representation of the email.
 * @throws {MailquiltError} Synchronously if `document` fails `loadDocument()`.
 * @example
 * ```ts
 * const text = renderText(savedEmail, { sampleValues: { first_name: "Ada" } });
 * ```
 */
export const renderText = (
  document: unknown,
  options: RenderTextOptions = {}
): string => {
  const loaded = loadDocument(document);
  if (!loaded.ok) {
    throw new MailquiltError(loaded.code, loaded.reason);
  }
  if (isHtmlDocument(loaded.document)) {
    const { html, settings } = loaded.document;
    const effectiveSyntax =
      options.mergeTagSyntax ?? settings.mergeTagSyntax ?? "handlebars";
    const baseText =
      settings.plainText === undefined
        ? htmlToPlainText(html)
        : settings.plainText;
    let substituted = baseText;
    if (options.persona !== undefined) {
      substituted = substituteString(baseText, options.persona.values);
    } else if (options.sampleValues !== undefined) {
      substituted = applySampleValues(baseText, options.sampleValues);
    }
    return effectiveSyntax === "handlebars"
      ? substituted
      : rewriteMergeTagsInString(substituted, effectiveSyntax);
  }
  const { document: prepared } = prepareDynamicDocument(loaded.document, {
    locale: options.locale,
    persona: options.persona,
    sampleValues: options.sampleValues,
  });
  const { rows, settings } = prepared;
  const effectiveSyntax =
    options.mergeTagSyntax ?? settings.mergeTagSyntax ?? "handlebars";
  if (settings.plainText !== undefined) {
    return effectiveSyntax === "handlebars"
      ? settings.plainText
      : rewriteMergeTagsInString(settings.plainText, effectiveSyntax);
  }
  const capitals = capitalsIn(settings.language);
  const customBlocks = resolveCustomBlockMap(
    options.customBlocks,
    BUILTIN_CUSTOM_BLOCKS
  );
  const renderContext: CustomBlockRenderContext = {
    device: "desktop",
    sampleValues:
      options.persona === undefined ? options.sampleValues : undefined,
    settings,
    style: settings.style ?? {},
  };
  return renderRowsToText(
    rows,
    capitals,
    customBlocks,
    renderContext,
    effectiveSyntax,
    options.persona === undefined && typeof effectiveSyntax === "object"
  );
};
