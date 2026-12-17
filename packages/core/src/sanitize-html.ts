import {
  isAllowedImageSrc,
  isAllowedLinkHref,
  MERGE_TAG,
} from "./rich-text.js";

/** Options for `sanitizeEmailHtml`. */
export interface SanitizeEmailHtmlOptions {
  /**
   * Keep valid Outlook MSO conditional comments (`<!--[if mso]>...<![endif]-->`
   * and `<!--[if !mso]><!-->...<!--<![endif]-->`), recursively sanitizing
   * their inner HTML. Defaults to `true`.
   */
  allowMsoConditionals?: boolean;
}

const ALLOWED_TAGS = new Set([
  "a",
  "abbr",
  "b",
  "blockquote",
  "br",
  "caption",
  "center",
  "cite",
  "code",
  "col",
  "colgroup",
  "del",
  "div",
  "em",
  "figcaption",
  "figure",
  "font",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "img",
  "ins",
  "li",
  "mark",
  "ol",
  "p",
  "pre",
  "q",
  "s",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "time",
  "tr",
  "u",
  "ul",
]);

const VOID_TAGS = new Set(["br", "col", "hr", "img"]);

/** Dangerous raw-text elements whose contents end at the first matching closing tag. */
const DROP_RAW_CONTENT_TAGS = new Set([
  "iframe",
  "noembed",
  "noframes",
  "noscript",
  "script",
  "style",
  "textarea",
  "title",
  "xmp",
]);

/** Dangerous container elements that can nest; their entire subtree is stripped. */
const DROP_NESTED_CONTENT_TAGS = new Set([
  "applet",
  "button",
  "form",
  "math",
  "object",
  "select",
  "svg",
  "template",
]);

/** Dangerous void elements with no closing tag. */
const DROP_VOID_TAGS = new Set([
  "area",
  "base",
  "embed",
  "frame",
  "input",
  "keygen",
  "link",
  "meta",
  "param",
  "source",
  "track",
]);

const GLOBAL_ATTRIBUTES = new Set([
  "aria-hidden",
  "aria-label",
  "class",
  "dir",
  "id",
  "lang",
  "role",
  "style",
  "title",
]);

const TAG_ATTRIBUTES: Readonly<Record<string, ReadonlySet<string>>> = {
  a: new Set(["href", "name", "rel", "target"]),
  blockquote: new Set(["cite"]),
  caption: new Set(["align"]),
  col: new Set(["align", "span", "valign", "width"]),
  colgroup: new Set(["align", "span", "valign", "width"]),
  div: new Set(["align"]),
  font: new Set(["color", "face", "size"]),
  h1: new Set(["align"]),
  h2: new Set(["align"]),
  h3: new Set(["align"]),
  h4: new Set(["align"]),
  h5: new Set(["align"]),
  h6: new Set(["align"]),
  hr: new Set(["align", "color", "noshade", "size", "width"]),
  img: new Set(["align", "alt", "border", "height", "src", "width"]),
  li: new Set(["value"]),
  ol: new Set(["reversed", "start", "type"]),
  p: new Set(["align"]),
  q: new Set(["cite"]),
  table: new Set([
    "align",
    "bgcolor",
    "border",
    "cellpadding",
    "cellspacing",
    "height",
    "summary",
    "width",
  ]),
  tbody: new Set(["align", "bgcolor", "valign"]),
  td: new Set([
    "align",
    "bgcolor",
    "colspan",
    "headers",
    "height",
    "nowrap",
    "rowspan",
    "scope",
    "valign",
    "width",
  ]),
  tfoot: new Set(["align", "bgcolor", "valign"]),
  th: new Set([
    "align",
    "bgcolor",
    "colspan",
    "headers",
    "height",
    "nowrap",
    "rowspan",
    "scope",
    "valign",
    "width",
  ]),
  thead: new Set(["align", "bgcolor", "valign"]),
  time: new Set(["datetime"]),
  tr: new Set(["align", "bgcolor", "valign"]),
};

const ALLOWED_REL_TOKENS = new Set([
  "external",
  "nofollow",
  "noopener",
  "noreferrer",
  "sponsored",
  "ugc",
]);

const ALLOWED_ALIGN_VALUES = new Set(["center", "justify", "left", "right"]);
const ALLOWED_VALIGN_VALUES = new Set(["baseline", "bottom", "middle", "top"]);
const ALLOWED_DIR_VALUES = new Set(["auto", "ltr", "rtl"]);
const ALLOWED_TARGET_VALUES = new Set(["_blank", "_self"]);

const ALLOWED_CSS_PROPERTIES = new Set([
  "background",
  "background-color",
  "background-image",
  "background-position",
  "background-repeat",
  "background-size",
  "border",
  "border-bottom",
  "border-bottom-color",
  "border-bottom-left-radius",
  "border-bottom-right-radius",
  "border-bottom-style",
  "border-bottom-width",
  "border-collapse",
  "border-color",
  "border-left",
  "border-left-color",
  "border-left-style",
  "border-left-width",
  "border-radius",
  "border-right",
  "border-right-color",
  "border-right-style",
  "border-right-width",
  "border-spacing",
  "border-style",
  "border-top",
  "border-top-color",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-top-style",
  "border-top-width",
  "border-width",
  "box-sizing",
  "color",
  "display",
  "font",
  "font-family",
  "font-size",
  "font-style",
  "font-weight",
  "height",
  "letter-spacing",
  "line-height",
  "list-style",
  "list-style-position",
  "list-style-type",
  "margin",
  "margin-bottom",
  "margin-left",
  "margin-right",
  "margin-top",
  "max-height",
  "max-width",
  "min-height",
  "min-width",
  "opacity",
  "overflow-wrap",
  "padding",
  "padding-bottom",
  "padding-left",
  "padding-right",
  "padding-top",
  "table-layout",
  "text-align",
  "text-decoration",
  "text-transform",
  "vertical-align",
  "white-space",
  "width",
  "word-break",
  "word-wrap",
]);

const ALLOWED_DISPLAY_VALUES = new Set([
  "block",
  "flex",
  "grid",
  "inline",
  "inline-block",
  "inline-flex",
  "inline-grid",
  "list-item",
  "none",
  "table",
  "table-caption",
  "table-cell",
  "table-column",
  "table-column-group",
  "table-footer-group",
  "table-header-group",
  "table-row",
  "table-row-group",
]);

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  apos: "'",
  bsol: "\\",
  colon: ":",
  commat: "@",
  equals: "=",
  grave: "`",
  gt: ">",
  lpar: "(",
  lt: "<",
  nbsp: "\u00A0",
  newline: "\n",
  num: "#",
  quot: '"',
  rpar: ")",
  semi: ";",
  sol: "/",
  tab: "\t",
};

const MSO_ATOM = String.raw`!?\s*(?:(?:gte|gt|lte|lt)\s+)?(?:mso(?:\s+\d+)?|IE(?:\s+\d+)?)`;
const MSO_TERM = String.raw`(?:\(\s*${MSO_ATOM}\s*\)|${MSO_ATOM})`;
const SAFE_MSO_CONDITION = new RegExp(
  `^\\s*${MSO_TERM}(?:\\s*[|&]\\s*${MSO_TERM})*\\s*$`,
  "u"
);

const MERGE_TAGS_GLOBAL = new RegExp(MERGE_TAG.source, "gu");

const MAX_MSO_DEPTH = 4;

const isAsciiWhitespace = (char: string) =>
  char === " " ||
  char === "\t" ||
  char === "\n" ||
  char === "\r" ||
  char === "\f";

const isAsciiAlpha = (char: string) =>
  (char >= "a" && char <= "z") || (char >= "A" && char <= "Z");

const isTagNameChar = (char: string) =>
  isAsciiAlpha(char) ||
  (char >= "0" && char <= "9") ||
  char === "-" ||
  char === ":";

// oxlint-disable-next-line no-control-regex -- Intentionally matching ASCII control bytes to prevent scheme and CSS escape obfuscation.
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/u;

const stripControlChars = (value: string) =>
  // oxlint-disable-next-line no-control-regex -- Intentionally stripping ASCII control bytes to prevent scheme obfuscation.
  value.replaceAll(/[\u0000-\u001F\u007F]/gu, "");

const decodeEntities = (value: string) =>
  value.replaceAll(
    /&(?:#(?<dec>\d+)|#[xX](?<hex>[\da-fA-F]+)|(?<named>[A-Za-z]+));?/gu,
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
        const key = groups.named.toLowerCase();
        const mapped = Object.hasOwn(NAMED_ENTITIES, key)
          ? NAMED_ENTITIES[key]
          : undefined;
        if (mapped !== undefined && match.endsWith(";")) {
          return mapped;
        }
      }
      return match;
    }
  );

const escapeAttributeValue = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const sanitizeText = (text: string) =>
  text
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll(
      /&(?!(?:#\d+|#[xX][\da-fA-F]+|[A-Za-z][\dA-Za-z]{1,31});)/gu,
      "&amp;"
    );

const decodeCssEscapes = (value: string) =>
  value.replaceAll(
    /\\(?:(?<hex>[\da-fA-F]{1,6})[ \t\r\n\f]?|(?<char>[^\r\n\f\da-fA-F]))/gu,
    (_match, ...args) => {
      const groups = args.at(-1) as { hex?: string; char?: string };
      if (groups.hex !== undefined) {
        const code = Number.parseInt(groups.hex, 16);
        return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code) : "";
      }
      return groups.char ?? "";
    }
  );

const stripCssComments = (value: string) => {
  let result = value;
  while (result.includes("/*")) {
    const start = result.indexOf("/*");
    const end = result.indexOf("*/", start + 2);
    if (end === -1) {
      result = result.slice(0, start);
      break;
    }
    result = result.slice(0, start) + result.slice(end + 2);
  }
  return result.replaceAll("*/", "");
};

const splitCssDeclarations = (css: string) => {
  const parts: string[] = [];
  let start = 0;
  let quote: string | undefined;
  let parenDepth = 0;
  for (let index = 0; index < css.length; index += 1) {
    const char = css[index] as string;
    if (quote !== undefined) {
      // Per CSS Syntax Level 3 §4.3.5, an unescaped newline ends a string as a bad-string token.
      if (char === quote || char === "\n" || char === "\r" || char === "\f") {
        quote = undefined;
      }
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "(") {
      parenDepth += 1;
    } else if (char === ")" && parenDepth > 0) {
      parenDepth -= 1;
    } else if (char === ";" && parenDepth === 0) {
      parts.push(css.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(css.slice(start));
  return parts;
};

const hasUnbalancedQuotes = (value: string) => {
  let quote: string | undefined;
  for (const char of value) {
    if (quote !== undefined) {
      if (char === quote) {
        quote = undefined;
      }
    } else if (char === '"' || char === "'") {
      quote = char;
    }
  }
  return quote !== undefined;
};

const DANGEROUS_CSS_VALUE =
  /(?:expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:|@import|behavior\s*:|-moz-binding|image-set\s*\(|cross-fade\s*\(|element\s*\()/iu;

const URL_CALL_START = /url\s*\(/giu;

const readCssUrlToken = (
  value: string,
  start: number
): { closeIndex: number; rawUrl: string } | undefined => {
  let pos = start;
  while (pos < value.length && /\s/u.test(value[pos] as string)) {
    pos += 1;
  }
  const quote =
    value[pos] === "'" || value[pos] === '"' ? value[pos] : undefined;
  if (quote === undefined) {
    const closeIndex = value.indexOf(")", pos);
    return closeIndex === -1
      ? undefined
      : { closeIndex, rawUrl: value.slice(pos, closeIndex) };
  }
  const endQuote = value.indexOf(quote, pos + 1);
  if (endQuote === -1) {
    return undefined;
  }
  let closeIndex = endQuote + 1;
  while (closeIndex < value.length && /\s/u.test(value[closeIndex] as string)) {
    closeIndex += 1;
  }
  return value[closeIndex] === ")"
    ? { closeIndex, rawUrl: value.slice(pos + 1, endQuote) }
    : undefined;
};

const isSafeCssUrl = (candidate: string): boolean =>
  Boolean(candidate) &&
  !/['"()\\]/u.test(candidate) &&
  isAllowedImageSrc(candidate);

const sanitizeCssUrls = (value: string, allowUrls: boolean) => {
  URL_CALL_START.lastIndex = 0;
  let match = URL_CALL_START.exec(value);
  if (!match) {
    return value;
  }
  if (!allowUrls) {
    return;
  }
  let output = "";
  let cursor = 0;
  while (match) {
    output += value.slice(cursor, match.index);
    const token = readCssUrlToken(value, match.index + match[0].length);
    if (!token) {
      return;
    }
    const candidate = stripControlChars(token.rawUrl.trim());
    if (!isSafeCssUrl(candidate)) {
      return;
    }
    output += `url('${candidate}')`;
    cursor = token.closeIndex + 1;
    URL_CALL_START.lastIndex = cursor;
    match = URL_CALL_START.exec(value);
  }
  output += value.slice(cursor);
  return output;
};

/** Result of `sanitizeEmailHtmlWithReport`. */
export interface SanitizeEmailHtmlReport {
  /** The sanitized HTML string. */
  html: string;
  /** Number of unsafe tags, attributes, or CSS declarations removed. */
  removedCount: number;
}

interface SanitizeCounter {
  removed: number;
}

const sanitizeStyleDeclaration = (
  part: string
): { kind: "empty" } | { kind: "keep"; text: string } | { kind: "removed" } => {
  if (!part.trim()) {
    return { kind: "empty" };
  }
  if (CONTROL_CHAR_PATTERN.test(part)) {
    return { kind: "removed" };
  }
  const colon = part.indexOf(":");
  if (colon === -1) {
    return { kind: "removed" };
  }
  const property = part.slice(0, colon).trim().toLowerCase();
  if (
    !ALLOWED_CSS_PROPERTIES.has(property) &&
    !/^mso-[a-z-]+$/u.test(property)
  ) {
    return { kind: "removed" };
  }
  const value = part.slice(colon + 1).trim();
  if (!value) {
    return { kind: "empty" };
  }
  if (hasUnbalancedQuotes(value)) {
    return { kind: "removed" };
  }
  const withoutMergeTags = value.replaceAll(MERGE_TAGS_GLOBAL, "");
  if (/[<>{}\\]/u.test(withoutMergeTags)) {
    return { kind: "removed" };
  }
  const collapsed = value.replaceAll(/\s+/gu, "");
  if (DANGEROUS_CSS_VALUE.test(value) || DANGEROUS_CSS_VALUE.test(collapsed)) {
    return { kind: "removed" };
  }
  if (property === "display") {
    const base = value
      .replace(/\s*!important\s*$/iu, "")
      .trim()
      .toLowerCase();
    if (!ALLOWED_DISPLAY_VALUES.has(base)) {
      return { kind: "removed" };
    }
  }
  const sanitizedValue = sanitizeCssUrls(
    value,
    property === "background-image" || property === "background"
  );
  if (sanitizedValue === undefined) {
    return { kind: "removed" };
  }
  return { kind: "keep", text: `${property}: ${sanitizedValue}` };
};

const sanitizeStyle = (rawStyle: string, counter?: SanitizeCounter) => {
  const cleaned = stripCssComments(
    decodeCssEscapes(stripControlChars(rawStyle))
  );
  const declarations: string[] = [];
  for (const part of splitCssDeclarations(cleaned)) {
    const result = sanitizeStyleDeclaration(part);
    if (result.kind === "keep") {
      declarations.push(result.text);
    } else if (result.kind === "removed" && counter) {
      counter.removed += 1;
    }
  }
  return declarations.join("; ");
};

const sanitizeUrlAttribute = (
  rawValue: string,
  allow: (url: string) => boolean
) => {
  const cleaned = stripControlChars(rawValue).trim();
  return cleaned && allow(cleaned) ? cleaned : undefined;
};

const isAllowedAttribute = (tag: string, name: string) => {
  if (
    name.startsWith("on") ||
    name === "srcdoc" ||
    name === "formaction" ||
    name === "xlink:href" ||
    name === "xmlns"
  ) {
    return false;
  }
  return (
    GLOBAL_ATTRIBUTES.has(name) ||
    (Object.hasOwn(TAG_ATTRIBUTES, tag) &&
      (TAG_ATTRIBUTES[tag]?.has(name) ?? false))
  );
};

interface ParsedAttribute {
  name: string;
  value: string;
}

type ParseAttributesResult =
  | { attributes: ParsedAttribute[]; end: number; selfClosing: boolean }
  | { broken: "eof" | "lt" };

const skipAsciiWhitespace = (html: string, start: number) => {
  let pos = start;
  while (pos < html.length && isAsciiWhitespace(html[pos] as string)) {
    pos += 1;
  }
  return pos;
};

const readAttributeValue = (
  html: string,
  start: number
): { end: number; rawValue: string } | { broken: "lt" } => {
  const len = html.length;
  let pos = skipAsciiWhitespace(html, start);
  if (pos < len && (html[pos] === '"' || html[pos] === "'")) {
    const quote = html[pos] as string;
    pos += 1;
    const valStart = pos;
    while (pos < len && html[pos] !== quote) {
      pos += 1;
    }
    const rawValue = html.slice(valStart, pos);
    return { end: pos < len ? pos + 1 : pos, rawValue };
  }
  const valStart = pos;
  while (
    pos < len &&
    !isAsciiWhitespace(html[pos] as string) &&
    html[pos] !== ">"
  ) {
    if (html[pos] === "<") {
      return { broken: "lt" };
    }
    pos += 1;
  }
  return { end: pos, rawValue: html.slice(valStart, pos) };
};

const readAttributeName = (
  html: string,
  start: number
): { end: number; name: string } | { broken: "lt" } => {
  let pos = start;
  while (
    pos < html.length &&
    !isAsciiWhitespace(html[pos] as string) &&
    html[pos] !== "=" &&
    html[pos] !== ">" &&
    html[pos] !== "/"
  ) {
    if (html[pos] === "<") {
      return { broken: "lt" };
    }
    pos += 1;
  }
  return { end: pos, name: html.slice(start, pos).toLowerCase() };
};

const parseTagAttributes = (
  html: string,
  start: number
): ParseAttributesResult => {
  const attributes: ParsedAttribute[] = [];
  const seen = new Set<string>();
  let pos = start;
  const len = html.length;

  while (pos < len) {
    pos = skipAsciiWhitespace(html, pos);
    if (pos >= len) {
      return { broken: "eof" };
    }
    const char = html[pos] as string;
    if (char === ">") {
      return { attributes, end: pos + 1, selfClosing: false };
    }
    if (char === "<") {
      return { broken: "lt" };
    }
    if (char === "/") {
      pos += 1;
      if (pos < len && html[pos] === ">") {
        return { attributes, end: pos + 1, selfClosing: true };
      }
      continue;
    }

    const parsedName = readAttributeName(html, pos);
    if ("broken" in parsedName) {
      return parsedName;
    }
    const { name } = parsedName;
    pos = skipAsciiWhitespace(html, parsedName.end);

    let rawValue = "";
    if (pos < len && html[pos] === "=") {
      const parsedVal = readAttributeValue(html, pos + 1);
      if ("broken" in parsedVal) {
        return parsedVal;
      }
      ({ end: pos, rawValue } = parsedVal);
    }
    if (name && !seen.has(name)) {
      seen.add(name);
      attributes.push({ name, value: decodeEntities(rawValue) });
    }
  }
  return { broken: "eof" };
};

const ENUM_ATTRIBUTES: Readonly<Record<string, ReadonlySet<string>>> = {
  align: ALLOWED_ALIGN_VALUES,
  "aria-hidden": new Set(["false", "true"]),
  dir: ALLOWED_DIR_VALUES,
  target: ALLOWED_TARGET_VALUES,
  valign: ALLOWED_VALIGN_VALUES,
};

const sanitizeAttributeValue = (
  name: string,
  value: string
): string | undefined => {
  if (name === "href" || name === "cite") {
    return sanitizeUrlAttribute(value, isAllowedLinkHref);
  }
  if (name === "src") {
    return sanitizeUrlAttribute(value, isAllowedImageSrc);
  }
  if (name === "style") {
    const safe = sanitizeStyle(value);
    return safe || undefined;
  }
  if (name === "rel") {
    const tokens = value
      .trim()
      .toLowerCase()
      .split(/\s+/u)
      .filter((token) => ALLOWED_REL_TOKENS.has(token));
    const unique = [...new Set(tokens)];
    return unique.length > 0 ? unique.join(" ") : undefined;
  }
  const enumSet = ENUM_ATTRIBUTES[name];
  if (enumSet) {
    const lower = value.trim().toLowerCase();
    return enumSet.has(lower) ? lower : undefined;
  }
  return stripControlChars(value);
};

const sanitizeAttributes = (
  tag: string,
  attributes: readonly ParsedAttribute[],
  counter?: SanitizeCounter
) => {
  const kept: [string, string][] = [];
  let hasBlankTarget = false;
  let relIndex = -1;

  for (const { name, value } of attributes) {
    if (!isAllowedAttribute(tag, name)) {
      if (counter) {
        counter.removed += 1;
      }
      continue;
    }
    if (name === "style") {
      const safe = sanitizeStyle(value, counter);
      if (safe) {
        kept.push([name, safe]);
      }
      continue;
    }
    const safe = sanitizeAttributeValue(name, value);
    if (safe === undefined) {
      if (counter) {
        counter.removed += 1;
      }
      continue;
    }
    if (name === "target" && safe === "_blank") {
      hasBlankTarget = true;
    }
    if (name === "rel") {
      relIndex = kept.length;
    }
    kept.push([name, safe]);
  }

  if (tag === "a" && hasBlankTarget) {
    if (relIndex === -1) {
      kept.push(["rel", "noopener noreferrer"]);
    } else {
      const existing = kept[relIndex]?.[1].split(" ") ?? [];
      const merged = [...new Set([...existing, "noopener", "noreferrer"])];
      kept[relIndex] = ["rel", merged.join(" ")];
    }
  }

  return kept
    .map(([name, value]) => ` ${name}="${escapeAttributeValue(value)}"`)
    .join("");
};

/** Finds the end of a comment starting at `start` (after `<!--`), handling both `-->` and `--!>`. */
const findCommentEnd = (html: string, start: number) => {
  let cursor = start;
  while (cursor < html.length) {
    const dashes = html.indexOf("--", cursor);
    if (dashes === -1) {
      return { contentEnd: html.length, end: html.length, isBang: false };
    }
    if (html[dashes + 2] === ">") {
      return { contentEnd: dashes, end: dashes + 3, isBang: false };
    }
    if (html[dashes + 2] === "!" && html[dashes + 3] === ">") {
      return { contentEnd: dashes, end: dashes + 4, isBang: true };
    }
    cursor = dashes + 1;
  }
  return { contentEnd: html.length, end: html.length, isBang: false };
};

const REVEALED_MSO_OPEN = /<!--\[if\s+(?<cond>[^\]<>-]{1,128})\]><!-->/iuy;
const HIDDEN_MSO_OPEN = /<!--\[if\s+(?<cond>[^\]<>-]{1,128})\]>/iuy;
const REVEALED_MSO_TOKEN =
  /<!--\[if\s+[^\]<>-]{1,128}\]><!-->|<!--<!\[endif\]-->/giu;

type RevealedMsoIndex = ReadonlyMap<
  number,
  { contentEnd: number; end: number }
>;

/** Indexes matching `<!--[if ...]><!-->` / `<!--<![endif]-->` pairs in one O(N) pass. */
const buildRevealedMsoIndex = (html: string): RevealedMsoIndex => {
  const matches = new Map<number, { contentEnd: number; end: number }>();
  const stack: number[] = [];
  REVEALED_MSO_TOKEN.lastIndex = 0;
  for (
    let match = REVEALED_MSO_TOKEN.exec(html);
    match !== null;
    match = REVEALED_MSO_TOKEN.exec(html)
  ) {
    if (match[0].toLowerCase().startsWith("<!--[if")) {
      stack.push(match.index);
    } else {
      const openPos = stack.pop();
      if (openPos !== undefined) {
        matches.set(openPos, {
          contentEnd: match.index,
          end: match.index + match[0].length,
        });
      }
    }
  }
  return matches;
};

/** Skips a raw-text dangerous element's content up to its matching closing tag. */
const skipRawElement = (html: string, start: number, tag: string) => {
  const closePattern = new RegExp(`<\\/${tag}(?:[\\s/>]|$)`, "giu");
  closePattern.lastIndex = start;
  const match = closePattern.exec(html);
  if (!match) {
    return html.length;
  }
  const closeEnd = html.indexOf(">", match.index + 2 + tag.length);
  return closeEnd === -1 ? html.length : closeEnd + 1;
};

/** Skips a nested dangerous container element up to its balanced closing tag. */
const skipNestedElement = (html: string, start: number, tag: string) => {
  let depth = 1;
  const pattern = new RegExp(`<(?<close>\\/?)${tag}(?=[\\s/>]|$)`, "giu");
  pattern.lastIndex = start;
  for (
    let match = pattern.exec(html);
    match !== null;
    match = pattern.exec(html)
  ) {
    const isClose = match.groups?.close === "/";
    const tagEnd = html.indexOf(">", match.index);
    if (tagEnd === -1) {
      return html.length;
    }
    if (isClose) {
      depth -= 1;
      if (depth === 0) {
        return tagEnd + 1;
      }
    } else if (html[tagEnd - 1] !== "/") {
      depth += 1;
    }
    pattern.lastIndex = tagEnd + 1;
  }
  return html.length;
};

const sanitizeComment = (
  html: string,
  pos: number,
  allowMsoConditionals: boolean,
  msoDepth: number,
  getRevealedIndex: () => RevealedMsoIndex,
  counter?: SanitizeCounter
): { end: number; output: string } => {
  if (allowMsoConditionals && msoDepth < MAX_MSO_DEPTH) {
    REVEALED_MSO_OPEN.lastIndex = pos;
    const revealedMatch = REVEALED_MSO_OPEN.exec(html);
    if (
      revealedMatch?.groups?.cond &&
      SAFE_MSO_CONDITION.test(revealedMatch.groups.cond)
    ) {
      const innerStart = pos + revealedMatch[0].length;
      const found = getRevealedIndex().get(pos);
      if (found) {
        const cleanCond = revealedMatch.groups.cond.trim();
        const inner = sanitizePass(
          html.slice(innerStart, found.contentEnd),
          true,
          msoDepth + 1,
          counter
        );
        return {
          end: found.end,
          output: `<!--[if ${cleanCond}]><!-->${inner}<!--<![endif]-->`,
        };
      }
    }

    HIDDEN_MSO_OPEN.lastIndex = pos;
    const hiddenMatch = HIDDEN_MSO_OPEN.exec(html);
    if (
      hiddenMatch?.groups?.cond &&
      SAFE_MSO_CONDITION.test(hiddenMatch.groups.cond)
    ) {
      const innerStart = pos + hiddenMatch[0].length;
      const commentEnd = findCommentEnd(html, innerStart);
      if (!commentEnd.isBang) {
        const body = html.slice(innerStart, commentEnd.contentEnd);
        const endifMatch = /<!\[endif\]$/iu.exec(body);
        if (endifMatch) {
          const cleanCond = hiddenMatch.groups.cond.trim();
          const rawInner = body.slice(0, endifMatch.index);
          const inner = sanitizePass(rawInner, false, msoDepth + 1, counter)
            .replaceAll("<!--", "&lt;!--")
            .replaceAll("-->", "--&gt;")
            .replaceAll("--!>", "--!&gt;");
          return {
            end: commentEnd.end,
            output: `<!--[if ${cleanCond}]>${inner}<![endif]-->`,
          };
        }
      }
    }
  }

  const commentEnd = findCommentEnd(html, pos + 4);
  return { end: commentEnd.end, output: "" };
};

const readTagName = (html: string, start: number) => {
  let end = start;
  while (end < html.length && isTagNameChar(html[end] as string)) {
    end += 1;
  }
  return { end, tag: html.slice(start, end).toLowerCase() };
};

const consumeClosingTag = (html: string, pos: number) => {
  const len = html.length;
  const nameStart = pos + 2;
  if (nameStart >= len || !isAsciiAlpha(html[nameStart] as string)) {
    const end = html.indexOf(">", nameStart);
    return { end: end === -1 ? len : end + 1, output: "" };
  }
  const { end: nameEnd, tag } = readTagName(html, nameStart);
  const closeEnd = html.indexOf(">", nameEnd);
  if (closeEnd === -1) {
    return { end: len, output: "" };
  }
  return {
    end: closeEnd + 1,
    output: ALLOWED_TAGS.has(tag) && !VOID_TAGS.has(tag) ? `</${tag}>` : "",
  };
};

const consumeOpeningTag = (
  html: string,
  pos: number,
  counter?: SanitizeCounter
) => {
  const len = html.length;
  const nameStart = pos + 1;
  if (nameStart >= len || !isAsciiAlpha(html[nameStart] as string)) {
    return { end: pos + 1, output: "&lt;" };
  }
  const { end: nameEnd, tag } = readTagName(html, nameStart);
  const parsed = parseTagAttributes(html, nameEnd);
  if ("broken" in parsed) {
    return parsed.broken === "eof"
      ? { end: len, output: "" }
      : { end: pos + 1, output: "&lt;" };
  }
  if (DROP_RAW_CONTENT_TAGS.has(tag)) {
    if (counter) {
      counter.removed += 1;
    }
    return {
      end: skipRawElement(html, parsed.end, tag),
      output: "",
    };
  }
  if (DROP_NESTED_CONTENT_TAGS.has(tag)) {
    if (counter) {
      counter.removed += 1;
    }
    return {
      end: parsed.selfClosing
        ? parsed.end
        : skipNestedElement(html, parsed.end, tag),
      output: "",
    };
  }
  if (DROP_VOID_TAGS.has(tag)) {
    if (counter) {
      counter.removed += 1;
    }
    return { end: parsed.end, output: "" };
  }
  if (!ALLOWED_TAGS.has(tag)) {
    if (counter) {
      counter.removed += 1;
    }
    return { end: parsed.end, output: "" };
  }
  const output = `<${tag}${sanitizeAttributes(tag, parsed.attributes, counter)}>`;
  return { end: parsed.end, output };
};

const sanitizePass = (
  html: string,
  allowMsoConditionals: boolean,
  msoDepth: number,
  counter?: SanitizeCounter
): string => {
  const output: string[] = [];
  let pos = 0;
  const len = html.length;
  let revealedIndex: RevealedMsoIndex | undefined;
  const getRevealedIndex = () => {
    revealedIndex ??= buildRevealedMsoIndex(html);
    return revealedIndex;
  };

  while (pos < len) {
    const nextTag = html.indexOf("<", pos);
    if (nextTag === -1) {
      output.push(sanitizeText(html.slice(pos)));
      break;
    }
    if (nextTag > pos) {
      output.push(sanitizeText(html.slice(pos, nextTag)));
      pos = nextTag;
    }

    if (html.startsWith("<!--", pos)) {
      const result = sanitizeComment(
        html,
        pos,
        allowMsoConditionals,
        msoDepth,
        getRevealedIndex,
        counter
      );
      if (result.output) {
        output.push(result.output);
      }
      pos = result.end;
      continue;
    }
    if (html[pos + 1] === "!" || html[pos + 1] === "?") {
      const end = html.indexOf(">", pos + 2);
      pos = end === -1 ? len : end + 1;
      continue;
    }
    const result =
      html[pos + 1] === "/"
        ? consumeClosingTag(html, pos)
        : consumeOpeningTag(html, pos, counter);
    if (result.output) {
      output.push(result.output);
    }
    pos = result.end;
  }

  return output.join("");
};

/**
 * Sanitizes an email HTML snippet and reports how many unsafe tags, attributes,
 * or CSS declarations were removed.
 */
export const sanitizeEmailHtmlWithReport = (
  html: string,
  options: SanitizeEmailHtmlOptions = {}
): SanitizeEmailHtmlReport => {
  const { allowMsoConditionals = true } = options;
  const withoutNulls = html.replaceAll("\0", "");
  const counter: SanitizeCounter = { removed: 0 };
  const clean = sanitizePass(withoutNulls, allowMsoConditionals, 0, counter);
  return { html: clean, removedCount: counter.removed };
};

/**
 * Sanitizes an email HTML snippet with zero DOM or runtime dependencies, so it
 * runs identically in Node, browsers, and strict CSP environments. Strips
 * dangerous elements and their contents, removes event handlers and unsafe URL
 * schemes, allowlists safe email HTML tags, attributes, and inline CSS
 * properties, preserves Merge Tags (`{{...}}`), and recursively sanitizes
 * Outlook MSO conditional comments.
 */
export const sanitizeEmailHtml = (
  html: string,
  options: SanitizeEmailHtmlOptions = {}
): string => sanitizeEmailHtmlWithReport(html, options).html;
