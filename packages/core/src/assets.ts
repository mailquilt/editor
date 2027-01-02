import { BUILTIN_CUSTOM_BLOCKS } from "./countdown-block.js";
import { resolveCustomBlockMap } from "./custom-blocks.js";
import type { CustomBlockDefinition } from "./custom-blocks.js";
import type {
  Block,
  BlocksDocument,
  EmailDocument,
  HtmlDocument,
} from "./document.js";
import { isHtmlDocument } from "./document.js";

/**
 * Callback passed to `rewriteAssetUrls()`.
 *
 * - Return a non-empty string to replace the URL.
 * - Return `undefined` to leave the URL unchanged.
 * - Return `null` or `""` to remove the asset reference safely.
 */
export type AssetUrlMapper = (url: string) => string | null | undefined;

/** Options for `collectAssetUrls()` and `rewriteAssetUrls()`. */
export interface AssetUrlOptions {
  /** Optional Host app Custom Block definitions layered over `BUILTIN_CUSTOM_BLOCKS`. */
  readonly customBlocks?: readonly CustomBlockDefinition[] | undefined;
}

const isAsciiUpper = (code: number): boolean => code >= 65 && code <= 90;

const isAsciiLower = (code: number): boolean => code >= 97 && code <= 122;

const isAsciiAlphaCode = (code: number): boolean =>
  isAsciiUpper(code) || isAsciiLower(code);

const isAsciiDigitCode = (code: number): boolean => code >= 48 && code <= 57;

const codeAt = (input: string, index: number): number =>
  input.codePointAt(index) ?? -1;

const isAsciiTagNameCode = (code: number): boolean =>
  isAsciiAlphaCode(code) ||
  isAsciiDigitCode(code) ||
  code === 45 ||
  code === 58 ||
  code === 95;

const isAsciiIdentCode = (code: number): boolean =>
  isAsciiAlphaCode(code) ||
  isAsciiDigitCode(code) ||
  code === 45 ||
  code === 95;

const isAsciiHexCode = (code: number): boolean =>
  isAsciiDigitCode(code) ||
  (code >= 65 && code <= 70) ||
  (code >= 97 && code <= 102);

const isAsciiWhitespaceCode = (code: number): boolean =>
  code === 32 || code === 9 || code === 10 || code === 13 || code === 12;

const isAsciiControlCode = (code: number): boolean =>
  (code >= 0 && code <= 31) || code === 127;

const isAttrNameTerminatorCode = (code: number): boolean =>
  isAsciiWhitespaceCode(code) || code === 61 || code === 62 || code === 47;

/**
 * ASCII-only lowercasing for slices so UTF-16 code-unit lengths never shift
 * (unlike `String.prototype.toLowerCase()` on characters such as Turkish `İ`).
 */
const asciiLower = (input: string): string => {
  let out = "";
  let changed = false;
  let last = 0;
  for (let index = 0; index < input.length; index += 1) {
    const code = codeAt(input, index);
    if (isAsciiUpper(code)) {
      if (!changed) {
        changed = true;
      }
      out += input.slice(last, index) + String.fromCodePoint(code + 32);
      last = index + 1;
    }
  }
  return changed ? out + input.slice(last) : input;
};

const asciiStartsWithAt = (
  input: string,
  pos: number,
  lowerNeedle: string
): boolean => {
  if (pos + lowerNeedle.length > input.length) {
    return false;
  }
  for (let index = 0; index < lowerNeedle.length; index += 1) {
    const code = codeAt(input, pos + index);
    const normalized = isAsciiUpper(code) ? code + 32 : code;
    if (normalized !== codeAt(lowerNeedle, index)) {
      return false;
    }
  }
  return true;
};

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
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

const LEGACY_SEMICOLON_OPTIONAL = new Set(["amp", "apos", "gt", "lt", "quot"]);

interface MappedText {
  readonly text: string;
  readonly rawStart: number[];
  readonly rawEnd: number[];
  readonly escaped?: boolean[];
  readonly lineBreakBefore?: boolean[];
  readonly tokenBreakBefore?: boolean[];
}

const pushMapped = (
  chars: string[],
  rawStart: number[],
  rawEnd: number[],
  value: string,
  start: number,
  end: number,
  escaped?: boolean[],
  isEscaped = false
): void => {
  for (const unit of value.split("")) {
    chars.push(unit);
    rawStart.push(start);
    rawEnd.push(end);
    if (escaped) {
      escaped.push(isEscaped);
    }
  }
};

const parseNumericEntityAt = (
  input: string,
  start: number
): { decoded: string; end: number } | undefined => {
  const len = input.length;
  let pos = start + 2;
  const first = codeAt(input, pos);
  const isHex = first === 120 || first === 88;
  if (isHex) {
    pos += 1;
  }
  const digitsStart = pos;
  let sigStart = -1;
  while (pos < len) {
    const code = codeAt(input, pos);
    if (!(isHex ? isAsciiHexCode(code) : isAsciiDigitCode(code))) {
      break;
    }
    if (sigStart === -1 && code !== 48) {
      sigStart = pos;
    }
    pos += 1;
  }
  if (pos === digitsStart) {
    return undefined;
  }
  const sigLen = sigStart === -1 ? 0 : pos - sigStart;
  let codePoint = 0;
  if (sigLen > 8) {
    codePoint = 0x11_00_00;
  } else if (sigLen > 0) {
    codePoint = Number.parseInt(input.slice(sigStart, pos), isHex ? 16 : 10);
  }
  const hasSemi = codeAt(input, pos) === 59;
  const decoded =
    codePoint > 0 && codePoint <= 0x10_ff_ff
      ? String.fromCodePoint(codePoint)
      : "";
  return { decoded, end: hasSemi ? pos + 1 : pos };
};

const parseNamedEntityAt = (
  input: string,
  start: number
): { decoded: string; end: number } | undefined => {
  const nameStart = start + 1;
  const maxName = Math.min(input.length, nameStart + 16);
  let pos = nameStart;
  while (pos < maxName && isAsciiAlphaCode(codeAt(input, pos))) {
    pos += 1;
  }
  if (pos === nameStart) {
    return undefined;
  }
  const hasSemi = codeAt(input, pos) === 59;
  const name = asciiLower(input.slice(nameStart, pos));
  if (
    !Object.hasOwn(NAMED_HTML_ENTITIES, name) ||
    (!hasSemi && !LEGACY_SEMICOLON_OPTIONAL.has(name))
  ) {
    return undefined;
  }
  return {
    decoded: NAMED_HTML_ENTITIES[name] as string,
    end: hasSemi ? pos + 1 : pos,
  };
};

const parseEntityAt = (
  input: string,
  start: number
): { decoded: string; end: number } | undefined => {
  if (start + 1 >= input.length) {
    return undefined;
  }
  return codeAt(input, start + 1) === 35
    ? parseNumericEntityAt(input, start)
    : parseNamedEntityAt(input, start);
};

const decodeHtmlEntities = (input: string): string => {
  if (!input.includes("&")) {
    return input;
  }
  let out = "";
  let pos = 0;
  while (pos < input.length) {
    const amp = input.indexOf("&", pos);
    if (amp === -1) {
      out += input.slice(pos);
      break;
    }
    out += input.slice(pos, amp);
    const entity = parseEntityAt(input, amp);
    if (entity) {
      out += entity.decoded;
      pos = entity.end;
    } else {
      out += "&";
      pos = amp + 1;
    }
  }
  return out;
};

const decodeHtmlEntitiesWithSpans = (
  input: string,
  baseOffset: number
): MappedText => {
  const chars: string[] = [];
  const rawStart: number[] = [];
  const rawEnd: number[] = [];
  let pos = 0;
  while (pos < input.length) {
    const ch = input[pos] as string;
    if (ch === "&") {
      const entity = parseEntityAt(input, pos);
      if (entity) {
        if (entity.decoded.length > 0) {
          pushMapped(
            chars,
            rawStart,
            rawEnd,
            entity.decoded,
            baseOffset + pos,
            baseOffset + entity.end
          );
        }
        pos = entity.end;
        continue;
      }
    }
    chars.push(ch);
    rawStart.push(baseOffset + pos);
    rawEnd.push(baseOffset + pos + 1);
    pos += 1;
  }
  return { rawEnd, rawStart, text: chars.join("") };
};

const isCssNewlineCode = (code: number): boolean =>
  code === 10 || code === 13 || code === 12;

const isSingleAsciiControl = (value: string): boolean =>
  value.length === 1 && isAsciiControlCode(codeAt(value, 0));

const decodeCssEscapeAt = (
  input: string,
  pos: number,
  inQuote: 0 | 34 | 39
): { decoded: string; escLast: number; nextPos: number } => {
  const len = input.length;
  let cursor = pos + 1;
  let hexEnd = cursor;
  const maxHex = Math.min(len, cursor + 6);
  while (hexEnd < maxHex && isAsciiHexCode(codeAt(input, hexEnd))) {
    hexEnd += 1;
  }
  if (hexEnd > cursor) {
    const codePoint = Number.parseInt(input.slice(cursor, hexEnd), 16);
    cursor = hexEnd;
    const wsCode = codeAt(input, cursor);
    if (wsCode === 13 && codeAt(input, cursor + 1) === 10) {
      cursor += 2;
    } else if (isAsciiWhitespaceCode(wsCode)) {
      cursor += 1;
    }
    const decoded =
      codePoint > 0 && codePoint <= 0x10_ff_ff
        ? String.fromCodePoint(codePoint)
        : "";
    return {
      decoded: isSingleAsciiControl(decoded) ? "" : decoded,
      escLast: cursor - 1,
      nextPos: cursor,
    };
  }
  const nextCode = codeAt(input, cursor);
  if (inQuote !== 0 && isCssNewlineCode(nextCode)) {
    const step = nextCode === 13 && codeAt(input, cursor + 1) === 10 ? 2 : 1;
    return { decoded: "", escLast: cursor + step - 1, nextPos: cursor + step };
  }
  const decoded = input[cursor] as string;
  return {
    decoded: isSingleAsciiControl(decoded) ? "" : decoded,
    escLast: cursor,
    nextPos: cursor + 1,
  };
};

const normalizeCssWithSpans = (mapped: MappedText): MappedText => {
  const { rawEnd: srcEnd, rawStart: srcStart, text: input } = mapped;
  const chars: string[] = [];
  const rawStart: number[] = [];
  const rawEnd: number[] = [];
  const escaped: boolean[] = [];
  const lineBreakBefore: boolean[] = [];
  const tokenBreakBefore: boolean[] = [];
  const len = input.length;
  let pos = 0;
  let inQuote: 0 | 34 | 39 = 0;
  let pendingLineBreak = false;
  let pendingTokenBreak = false;

  while (pos < len) {
    const code = codeAt(input, pos);
    // Strip ASCII control characters to match CSS sanitizer normalization.
    // Per CSS Syntax Level 3 §4.3.5, unescaped newlines terminate strings,
    // and stripped whitespace (\t, \n, \r, \f) still separates tokens.
    if (isAsciiControlCode(code)) {
      if (isCssNewlineCode(code)) {
        inQuote = 0;
        pendingLineBreak = true;
      }
      if (isAsciiWhitespaceCode(code)) {
        pendingTokenBreak = true;
      }
      pos += 1;
      continue;
    }
    // Strip CSS comments /* ... */ only outside quoted strings; stripped
    // comments still separate adjacent tokens.
    if (inQuote === 0 && code === 47 && codeAt(input, pos + 1) === 42) {
      const close = input.indexOf("*/", pos + 2);
      if (close === -1) {
        break;
      }
      pendingTokenBreak = true;
      pos = close + 2;
      continue;
    }
    // Decode CSS backslash escapes while preserving `escaped` so quote matching
    // inside url("...") and strings never breaks on escaped quotes or backslashes.
    if (code === 92 && pos + 1 < len) {
      const esc = decodeCssEscapeAt(input, pos, inQuote);
      if (esc.decoded.length > 0) {
        const prevLen = chars.length;
        pushMapped(
          chars,
          rawStart,
          rawEnd,
          esc.decoded,
          srcStart[pos] as number,
          srcEnd[esc.escLast] as number,
          escaped,
          true
        );
        for (let i = prevLen; i < chars.length; i += 1) {
          lineBreakBefore.push(i === prevLen && pendingLineBreak);
          tokenBreakBefore.push(i === prevLen && pendingTokenBreak);
        }
        pendingLineBreak = false;
        pendingTokenBreak = false;
      }
      pos = esc.nextPos;
      continue;
    }
    if (code === 34 || code === 39) {
      if (inQuote === 0) {
        inQuote = code;
      } else if (inQuote === code) {
        inQuote = 0;
      }
    }
    chars.push(input[pos] as string);
    rawStart.push(srcStart[pos] as number);
    rawEnd.push(srcEnd[pos] as number);
    escaped.push(false);
    lineBreakBefore.push(pendingLineBreak);
    tokenBreakBefore.push(pendingTokenBreak);
    pendingLineBreak = false;
    pendingTokenBreak = false;
    pos += 1;
  }

  return {
    escaped,
    lineBreakBefore,
    rawEnd,
    rawStart,
    text: chars.join(""),
    tokenBreakBefore,
  };
};

interface CssUrlSpan {
  readonly rawStart: number;
  readonly rawEnd: number;
  readonly url: string;
  readonly closed: boolean;
}

const isUnescapedChar = (
  text: string,
  escaped: readonly boolean[],
  index: number,
  targetCode: number
): boolean => codeAt(text, index) === targetCode && !escaped[index];

const readCssUrlToken = (
  css: string,
  escaped: readonly boolean[],
  lineBreakBefore: readonly boolean[],
  start: number
): { closeIndex: number; closed: boolean; rawUrl: string } => {
  const len = css.length;
  let pos = start;
  while (pos < len && isAsciiWhitespaceCode(codeAt(css, pos))) {
    pos += 1;
  }
  const code = codeAt(css, pos);
  if ((code === 34 || code === 39) && !escaped[pos]) {
    let endQuote = pos + 1;
    while (endQuote < len) {
      if (lineBreakBefore[endQuote]) {
        return { closeIndex: endQuote, closed: false, rawUrl: "" };
      }
      if (isUnescapedChar(css, escaped, endQuote, code)) {
        break;
      }
      endQuote += 1;
    }
    if (endQuote >= len) {
      return {
        closeIndex: len,
        closed: false,
        rawUrl: css.slice(pos + 1),
      };
    }
    let afterQuote = endQuote + 1;
    while (afterQuote < len && isAsciiWhitespaceCode(codeAt(css, afterQuote))) {
      afterQuote += 1;
    }
    if (afterQuote < len && isUnescapedChar(css, escaped, afterQuote, 41)) {
      return {
        closeIndex: afterQuote + 1,
        closed: true,
        rawUrl: css.slice(pos + 1, endQuote),
      };
    }
    return { closeIndex: endQuote + 1, closed: false, rawUrl: "" };
  }
  let closeParen = pos;
  while (closeParen < len && !isUnescapedChar(css, escaped, closeParen, 41)) {
    closeParen += 1;
  }
  if (closeParen >= len) {
    return { closeIndex: len, closed: false, rawUrl: css.slice(pos) };
  }
  return {
    closeIndex: closeParen + 1,
    closed: true,
    rawUrl: css.slice(pos, closeParen),
  };
};

const skipCssQuotedString = (
  css: string,
  escaped: readonly boolean[],
  lineBreakBefore: readonly boolean[],
  start: number,
  quoteCode: number
): number => {
  let pos = start + 1;
  while (pos < css.length) {
    if (lineBreakBefore[pos]) {
      return pos;
    }
    if (isUnescapedChar(css, escaped, pos, quoteCode)) {
      return pos + 1;
    }
    pos += 1;
  }
  return pos;
};

const scanCssUrlSpans = (mapped: MappedText): CssUrlSpan[] => {
  const norm = normalizeCssWithSpans(mapped);
  const { text: css, rawStart, rawEnd } = norm;
  const escaped = norm.escaped ?? [];
  const lineBreakBefore = norm.lineBreakBefore ?? [];
  const tokenBreakBefore = norm.tokenBreakBefore ?? [];
  const spans: CssUrlSpan[] = [];
  const len = css.length;
  let pos = 0;

  while (pos < len) {
    const code = codeAt(css, pos);
    // Skip quoted CSS strings outside url(...) so literal "url(" inside font-family
    // or content values cannot swallow real url(...) calls that follow. Unescaped
    // newlines terminate strings per CSS Syntax Level 3 §4.3.5.
    if ((code === 34 || code === 39) && !escaped[pos]) {
      pos = skipCssQuotedString(css, escaped, lineBreakBefore, pos, code);
      continue;
    }
    if (
      (code === 117 || code === 85) &&
      (pos === 0 ||
        tokenBreakBefore[pos] ||
        !isAsciiIdentCode(codeAt(css, pos - 1))) &&
      asciiStartsWithAt(css, pos, "url")
    ) {
      let afterUrl = pos + 3;
      while (afterUrl < len && isAsciiWhitespaceCode(codeAt(css, afterUrl))) {
        afterUrl += 1;
      }
      if (afterUrl < len && isUnescapedChar(css, escaped, afterUrl, 40)) {
        const { closeIndex, closed, rawUrl } = readCssUrlToken(
          css,
          escaped,
          lineBreakBefore,
          afterUrl + 1
        );
        const trimmed = rawUrl.trim();
        if (trimmed.length > 0 && closeIndex > pos) {
          spans.push({
            closed,
            rawEnd: rawEnd[closeIndex - 1] as number,
            rawStart: rawStart[pos] as number,
            url: trimmed,
          });
        }
        pos = closeIndex;
        continue;
      }
    }
    pos += 1;
  }

  return spans;
};

const identityMappedText = (input: string, baseOffset: number): MappedText => {
  const rawStart = Array.from(
    { length: input.length },
    (_, index) => baseOffset + index
  );
  const rawEnd = Array.from(
    { length: input.length },
    (_, index) => baseOffset + index + 1
  );
  return { rawEnd, rawStart, text: input };
};

interface TextReplacement {
  readonly start: number;
  readonly end: number;
  readonly replacement: string;
}

const escapeHtmlAttr = (value: string, quote: '"' | "'"): string => {
  const base = value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return quote === '"'
    ? base.replaceAll('"', "&quot;")
    : base.replaceAll("'", "&#39;");
};

const escapeCssDoubleQuotedUrl = (value: string): string =>
  value
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("<", "\\3c ")
    .replaceAll("\n", "\\a ")
    .replaceAll("\r", "\\d ")
    .replaceAll("\f", "\\c ");

const skipAsciiWhitespace = (html: string, start: number): number => {
  let pos = start;
  while (pos < html.length && isAsciiWhitespaceCode(codeAt(html, pos))) {
    pos += 1;
  }
  return pos;
};

const readAttrValue = (
  html: string,
  start: number
): {
  abortedAtTag: boolean;
  end: number;
  quote: '"' | "'" | undefined;
  valEnd: number;
  valStart: number;
} => {
  const quoteChar = html[start];
  if (quoteChar === '"' || quoteChar === "'") {
    const close = html.indexOf(quoteChar, start + 1);
    if (close === -1) {
      return {
        abortedAtTag: false,
        end: html.length,
        quote: quoteChar,
        valEnd: html.length,
        valStart: start + 1,
      };
    }
    return {
      abortedAtTag: false,
      end: close + 1,
      quote: quoteChar,
      valEnd: close,
      valStart: start + 1,
    };
  }
  let pos = start;
  while (pos < html.length) {
    const code = codeAt(html, pos);
    if (isAsciiWhitespaceCode(code) || code === 62 || code === 60) {
      break;
    }
    pos += 1;
  }
  return {
    abortedAtTag: codeAt(html, pos) === 60,
    end: pos,
    quote: undefined,
    valEnd: pos,
    valStart: start,
  };
};

const findClosingRawTag = (
  html: string,
  start: number,
  lowerTagName: string
): number => {
  const tagLen = lowerTagName.length;
  let pos = start;
  while (pos < html.length) {
    const closeStart = html.indexOf("</", pos);
    if (closeStart === -1) {
      return -1;
    }
    if (asciiStartsWithAt(html, closeStart + 2, lowerTagName)) {
      const afterCode = codeAt(html, closeStart + 2 + tagLen);
      if (
        afterCode === -1 ||
        afterCode === 62 ||
        afterCode === 47 ||
        isAsciiWhitespaceCode(afterCode)
      ) {
        return closeStart;
      }
    }
    pos = closeStart + 2;
  }
  return -1;
};

const skipComment = (html: string, start: number): number => {
  // Unwrap MSO conditional comment openers (`<!--[if ...]>`) so inner markup is scanned.
  if (
    asciiStartsWithAt(html, start + 4, "[if") &&
    isAsciiWhitespaceCode(codeAt(html, start + 7))
  ) {
    const openerEnd = html.indexOf(">", start + 8);
    return openerEnd === -1 ? html.length : openerEnd + 1;
  }
  if (html.startsWith("<!-->", start)) {
    return start + 5;
  }
  if (html.startsWith("<!--->", start)) {
    return start + 6;
  }
  let cursor = start + 4;
  while (cursor < html.length) {
    const dashes = html.indexOf("--", cursor);
    if (dashes === -1) {
      return html.length;
    }
    if (codeAt(html, dashes + 2) === 62) {
      return dashes + 3;
    }
    if (codeAt(html, dashes + 2) === 33 && codeAt(html, dashes + 3) === 62) {
      return dashes + 4;
    }
    cursor = dashes + 1;
  }
  return html.length;
};

interface ScanHtmlCallbacks {
  readonly onUrlAttr?: (info: {
    readonly attrLeadStart: number;
    readonly nameStart: number;
    readonly attrEnd: number;
    readonly valStart: number;
    readonly valEnd: number;
    readonly quote: '"' | "'" | undefined;
    readonly url: string;
  }) => void;
  readonly onStyleAttr?: (info: {
    readonly valStart: number;
    readonly valEnd: number;
    readonly quote: '"' | "'" | undefined;
    readonly spans: readonly CssUrlSpan[];
  }) => void;
  readonly onStyleBlock?: (spans: readonly CssUrlSpan[]) => void;
}

const emitScannedAttribute = (
  html: string,
  tagName: string,
  attrName: string,
  attrLeadStart: number,
  nameStart: number,
  parsed: ReturnType<typeof readAttrValue>,
  callbacks: ScanHtmlCallbacks
): void => {
  const { end, quote, valEnd, valStart } = parsed;
  if ((tagName === "img" && attrName === "src") || attrName === "background") {
    const decoded = decodeHtmlEntities(html.slice(valStart, valEnd)).trim();
    if (decoded.length > 0) {
      callbacks.onUrlAttr?.({
        attrEnd: end,
        attrLeadStart:
          attrLeadStart < nameStart && codeAt(html, attrLeadStart) !== 47
            ? attrLeadStart
            : nameStart,
        nameStart,
        quote,
        url: decoded,
        valEnd,
        valStart,
      });
    }
    return;
  }
  if (attrName === "style") {
    const rawStyle = html.slice(valStart, valEnd);
    const spans = scanCssUrlSpans(
      decodeHtmlEntitiesWithSpans(rawStyle, valStart)
    );
    if (spans.length > 0) {
      callbacks.onStyleAttr?.({ quote, spans, valEnd, valStart });
    }
  }
};

const skipAttrGap = (html: string, start: number): number => {
  let pos = start;
  while (pos < html.length) {
    const code = codeAt(html, pos);
    if (!isAsciiWhitespaceCode(code) && code !== 47) {
      break;
    }
    pos += 1;
  }
  return pos;
};

const scanTagAttributes = (
  html: string,
  start: number,
  tagName: string,
  callbacks: ScanHtmlCallbacks
): number => {
  let pos = start;
  while (pos < html.length) {
    const attrLeadStart = pos;
    pos = skipAttrGap(html, pos);
    const boundary = codeAt(html, pos);
    if (boundary === -1 || boundary === 62) {
      return pos + 1;
    }
    if (boundary === 60) {
      return pos;
    }
    const nameStart = pos;
    while (pos < html.length) {
      const code = codeAt(html, pos);
      if (isAttrNameTerminatorCode(code) || code === 60) {
        break;
      }
      pos += 1;
    }
    const attrName = asciiLower(html.slice(nameStart, pos));
    pos = skipAsciiWhitespace(html, pos);
    if (codeAt(html, pos) !== 61) {
      continue;
    }
    pos = skipAsciiWhitespace(html, pos + 1);
    const parsed = readAttrValue(html, pos);
    pos = parsed.end;
    emitScannedAttribute(
      html,
      tagName,
      attrName,
      attrLeadStart,
      nameStart,
      parsed,
      callbacks
    );
    if (parsed.abortedAtTag) {
      return pos;
    }
  }
  return html.length;
};

const scanRawTagBody = (
  html: string,
  bodyStart: number,
  tagName: "script" | "style",
  callbacks: ScanHtmlCallbacks
): number => {
  const closeIdx = findClosingRawTag(html, bodyStart, tagName);
  if (tagName === "style") {
    const cssEnd = closeIdx === -1 ? html.length : closeIdx;
    const spans = scanCssUrlSpans(
      identityMappedText(html.slice(bodyStart, cssEnd), bodyStart)
    );
    if (spans.length > 0) {
      callbacks.onStyleBlock?.(spans);
    }
  }
  if (closeIdx === -1) {
    return html.length;
  }
  const closeGt = html.indexOf(">", closeIdx + 2 + tagName.length);
  return closeGt === -1 ? html.length : closeGt + 1;
};

const scanHtml = (html: string, callbacks: ScanHtmlCallbacks): void => {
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
    const nextCode = codeAt(html, lt + 1);
    if (nextCode === 47 || nextCode === 33 || nextCode === 63) {
      const gt = html.indexOf(">", lt + 2);
      pos = gt === -1 ? html.length : gt + 1;
      continue;
    }
    if (!isAsciiAlphaCode(nextCode)) {
      pos = lt + 1;
      continue;
    }
    const nameStart = lt + 1;
    let nameEnd = nameStart;
    while (nameEnd < html.length && isAsciiTagNameCode(codeAt(html, nameEnd))) {
      nameEnd += 1;
    }
    const tagName = asciiLower(html.slice(nameStart, nameEnd));
    if (tagName === "script" || tagName === "style") {
      const bodyStart = scanTagAttributes(
        html,
        nameEnd,
        tagName,
        tagName === "script" ? {} : callbacks
      );
      pos =
        bodyStart < html.length && codeAt(html, bodyStart - 1) === 62
          ? scanRawTagBody(html, bodyStart, tagName, callbacks)
          : bodyStart;
      continue;
    }
    pos = scanTagAttributes(html, nameEnd, tagName, callbacks);
  }
};

/**
 * Extracts `<img src>`, `background` attributes, MSO conditional markup, and
 * inline/`<style>` CSS `url(...)` references from raw HTML using a strictly
 * linear-time scanner. Skips HTML comments (except MSO conditional openers) and
 * `<script>` tags.
 *
 * For Mailquilt's own packages: exported via `@mailquilt/core/internal`.
 */
export const scanHtmlAssetUrls = (html: string): string[] => {
  const urls: string[] = [];
  scanHtml(html, {
    onStyleAttr: ({ spans }) => {
      for (const span of spans) {
        urls.push(span.url);
      }
    },
    onStyleBlock: (spans) => {
      for (const span of spans) {
        urls.push(span.url);
      }
    },
    onUrlAttr: ({ url }) => {
      urls.push(url);
    },
  });
  return urls;
};

const applyReplacements = (
  input: string,
  replacements: readonly TextReplacement[]
): string => {
  if (replacements.length === 0) {
    return input;
  }
  let out = "";
  let cursor = 0;
  for (const { start, end, replacement } of replacements) {
    if (start < cursor) {
      continue;
    }
    out += input.slice(cursor, start) + replacement;
    cursor = end;
  }
  return out + input.slice(cursor);
};

const rewriteHtmlAssetUrls = (html: string, mapper: AssetUrlMapper): string => {
  const replacements: TextReplacement[] = [];

  scanHtml(html, {
    onStyleAttr: ({ quote, spans, valEnd, valStart }) => {
      const styleReplacements: TextReplacement[] = [];
      const attrQuote = quote ?? '"';
      for (const span of spans) {
        if (!span.closed) {
          continue;
        }
        const mapped = mapper(span.url);
        if (mapped === undefined) {
          continue;
        }
        const cssReplacement =
          mapped === null || mapped === ""
            ? "none"
            : `url("${escapeCssDoubleQuotedUrl(mapped)}")`;
        styleReplacements.push({
          end: span.rawEnd,
          replacement: escapeHtmlAttr(cssReplacement, attrQuote),
          start: span.rawStart,
        });
      }
      if (styleReplacements.length === 0) {
        return;
      }
      if (quote === undefined) {
        const rawStyle = html.slice(valStart, valEnd);
        let rewritten = "";
        let cursor = 0;
        for (const item of styleReplacements) {
          const start = item.start - valStart;
          const end = item.end - valStart;
          if (start < cursor) {
            continue;
          }
          rewritten +=
            rawStyle.slice(cursor, start).replaceAll('"', "&quot;") +
            item.replacement;
          cursor = end;
        }
        rewritten += rawStyle.slice(cursor).replaceAll('"', "&quot;");
        replacements.push({
          end: valEnd,
          replacement: `"${rewritten}"`,
          start: valStart,
        });
      } else {
        for (const item of styleReplacements) {
          replacements.push(item);
        }
      }
    },
    onStyleBlock: (spans) => {
      for (const span of spans) {
        if (!span.closed) {
          continue;
        }
        const mapped = mapper(span.url);
        if (mapped === undefined) {
          continue;
        }
        const replacement =
          mapped === null || mapped === ""
            ? "none"
            : `url("${escapeCssDoubleQuotedUrl(mapped)}")`;
        replacements.push({
          end: span.rawEnd,
          replacement,
          start: span.rawStart,
        });
      }
    },
    onUrlAttr: ({
      attrEnd,
      attrLeadStart,
      nameStart,
      quote,
      url,
      valEnd,
      valStart,
    }) => {
      const mapped = mapper(url);
      if (mapped === undefined) {
        return;
      }
      if (mapped === null || mapped === "") {
        const nextCode = codeAt(html, attrEnd);
        const needsSeparator =
          attrLeadStart < nameStart &&
          nextCode !== -1 &&
          !isAsciiWhitespaceCode(nextCode) &&
          nextCode !== 62 &&
          nextCode !== 47;
        replacements.push({
          end: attrEnd,
          replacement: needsSeparator ? " " : "",
          start: attrLeadStart,
        });
        return;
      }
      if (quote === undefined) {
        replacements.push({
          end: valEnd,
          replacement: `"${escapeHtmlAttr(mapped, '"')}"`,
          start: valStart,
        });
        return;
      }
      replacements.push({
        end: valEnd,
        replacement: escapeHtmlAttr(mapped, quote),
        start: valStart,
      });
    },
  });

  return applyReplacements(html, replacements);
};

const addNonEmptyUrl = (
  seen: Set<string>,
  ordered: string[],
  value: unknown
): void => {
  if (
    typeof value === "string" &&
    value.trim().length > 0 &&
    !seen.has(value)
  ) {
    seen.add(value);
    ordered.push(value);
  }
};

const collectBlockAssetUrls = (
  block: Block,
  seen: Set<string>,
  ordered: string[],
  customBlockMap: ReadonlyMap<string, CustomBlockDefinition>
): void => {
  switch (block.type) {
    case "image": {
      addNonEmptyUrl(seen, ordered, block.props.src);
      return;
    }
    case "video": {
      addNonEmptyUrl(seen, ordered, block.props.thumbnail);
      addNonEmptyUrl(seen, ordered, block.props.playThumbnail);
      return;
    }
    case "html": {
      for (const url of scanHtmlAssetUrls(block.props.html)) {
        addNonEmptyUrl(seen, ordered, url);
      }
      return;
    }
    case "custom": {
      const def = customBlockMap.get(block.props.customType);
      if (!def) {
        return;
      }
      for (const field of def.fields) {
        if (
          field.type === "image" &&
          Object.hasOwn(block.props.data, field.key)
        ) {
          addNonEmptyUrl(seen, ordered, block.props.data[field.key]);
        }
      }
      break;
    }
    default: {
      break;
    }
  }
};

/**
 * Collects deduplicated asset URLs in deterministic document order across
 * Image Blocks, Video thumbnails (`thumbnail` and `playThumbnail`), Row and
 * Column `backgroundImage` props, HTML Blocks and `HtmlDocument.html`
 * (`<img src>`, `background`, inline/`<style>` CSS `url(...)`), and Custom
 * Block fields of `type: "image"` (including `BUILTIN_CUSTOM_BLOCKS`).
 *
 * Empty and whitespace-only values are skipped; non-empty URLs including
 * `data:` URIs found in HTML/CSS are returned so hosts can audit or rewrite
 * them. Never mutates the input document.
 */
export const collectAssetUrls = (
  document: EmailDocument,
  options?: AssetUrlOptions
): readonly string[] => {
  const seen = new Set<string>();
  const ordered: string[] = [];

  if (isHtmlDocument(document)) {
    for (const url of scanHtmlAssetUrls(document.html)) {
      addNonEmptyUrl(seen, ordered, url);
    }
    return ordered;
  }

  const customBlockMap = resolveCustomBlockMap(
    options?.customBlocks,
    BUILTIN_CUSTOM_BLOCKS
  );
  for (const row of document.rows) {
    addNonEmptyUrl(seen, ordered, row.props.backgroundImage?.url);
    for (const column of row.columns) {
      addNonEmptyUrl(seen, ordered, column.props.backgroundImage?.url);
      for (const block of column.blocks) {
        collectBlockAssetUrls(block, seen, ordered, customBlockMap);
      }
    }
  }
  return ordered;
};

const rewriteBackgroundImage = (
  props: { backgroundImage?: { url: string } },
  mapper: AssetUrlMapper
): void => {
  const bg = props.backgroundImage;
  if (!bg || bg.url.trim().length === 0) {
    return;
  }
  const mapped = mapper(bg.url);
  if (mapped === undefined) {
    return;
  }
  if (mapped === null || mapped === "") {
    delete props.backgroundImage;
    return;
  }
  bg.url = mapped;
};

const rewriteVideoUrls = (
  block: Extract<Block, { type: "video" }>,
  mapper: AssetUrlMapper
): void => {
  const { props } = block;
  let removedThumbnail = false;
  if (
    typeof props.thumbnail === "string" &&
    props.thumbnail.trim().length > 0
  ) {
    const mapped = mapper(props.thumbnail);
    if (mapped === null || mapped === "") {
      delete props.thumbnail;
      removedThumbnail = true;
    } else if (mapped !== undefined) {
      props.thumbnail = mapped;
    }
  }
  if (removedThumbnail) {
    delete props.playThumbnail;
    if (props.play === "on") {
      props.play = "below";
    }
    return;
  }
  if (
    typeof props.playThumbnail === "string" &&
    props.playThumbnail.trim().length > 0
  ) {
    const mapped = mapper(props.playThumbnail);
    if (mapped === null || mapped === "") {
      delete props.playThumbnail;
    } else if (mapped !== undefined) {
      props.playThumbnail = mapped;
    }
  }
};

const rewriteBlockAssetUrls = (
  block: Block,
  mapper: AssetUrlMapper,
  customBlockMap: ReadonlyMap<string, CustomBlockDefinition>
): void => {
  switch (block.type) {
    case "image": {
      if (
        typeof block.props.src === "string" &&
        block.props.src.trim().length > 0
      ) {
        const mapped = mapper(block.props.src);
        if (mapped === null || mapped === "") {
          delete block.props.src;
        } else if (mapped !== undefined) {
          block.props.src = mapped;
        }
      }
      return;
    }
    case "video": {
      rewriteVideoUrls(block, mapper);
      return;
    }
    case "html": {
      block.props.html = rewriteHtmlAssetUrls(block.props.html, mapper);
      return;
    }
    case "custom": {
      const def = customBlockMap.get(block.props.customType);
      if (!def) {
        return;
      }
      const dataMap = new Map<string, unknown>(
        Object.entries(block.props.data)
      );
      let changed = false;
      for (const field of def.fields) {
        if (field.type !== "image" || !dataMap.has(field.key)) {
          continue;
        }
        const current = dataMap.get(field.key);
        if (typeof current !== "string" || current.trim().length === 0) {
          continue;
        }
        const mapped = mapper(current);
        if (mapped === null || mapped === "") {
          dataMap.delete(field.key);
          changed = true;
        } else if (mapped !== undefined) {
          dataMap.set(field.key, mapped);
          changed = true;
        }
      }
      if (changed) {
        block.props.data = Object.fromEntries(dataMap);
      }
      break;
    }
    default: {
      break;
    }
  }
};

/**
 * Deep-clones `document` and rewrites every asset URL matched by
 * `collectAssetUrls()`. Never mutates the input document.
 *
 * - Returning `undefined` from `mapper` leaves that URL untouched.
 * - Returning a non-empty string replaces the URL (with proper HTML/CSS
 *   escaping inside HTML Blocks and `HtmlDocument.html`).
 * - Returning `null` or `""` removes the reference safely so valid documents
 *   continue to pass `loadDocument()`: deletes optional props (`image.src`,
 *   `video.thumbnail`, `video.playThumbnail`, Custom Block image fields),
 *   deletes the entire `backgroundImage` object on Rows/Columns, resets
 *   `video.play` from `"on"` to `"below"` and clears `playThumbnail` when
 *   `thumbnail` is removed, removes `<img src>`/`background` attributes, and
 *   replaces CSS `url(...)` with `none`.
 */
export const rewriteAssetUrls = <T extends EmailDocument>(
  document: T,
  mapper: AssetUrlMapper,
  options?: AssetUrlOptions
): T => {
  const cloned = structuredClone(document);

  if (isHtmlDocument(cloned)) {
    const htmlDoc: HtmlDocument = cloned;
    htmlDoc.html = rewriteHtmlAssetUrls(htmlDoc.html, mapper);
    return cloned;
  }

  const blocksDoc: BlocksDocument = cloned;
  const customBlockMap = resolveCustomBlockMap(
    options?.customBlocks,
    BUILTIN_CUSTOM_BLOCKS
  );
  for (const row of blocksDoc.rows) {
    rewriteBackgroundImage(row.props, mapper);
    for (const column of row.columns) {
      rewriteBackgroundImage(column.props, mapper);
      for (const block of column.blocks) {
        rewriteBlockAssetUrls(block, mapper, customBlockMap);
      }
    }
  }
  return cloned;
};
