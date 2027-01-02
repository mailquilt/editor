import { importBeefree } from "./beefree.js";
import { isRecord } from "./helpers.js";
import { importHtml } from "./html.js";
import { importMarkdown } from "./markdown.js";
import { importMjml } from "./mjml.js";
import { ImportError } from "./types.js";
import type {
  ImportEmailOptions,
  ImportFormat,
  ImportResult,
  SafeImportResult,
} from "./types.js";
import { importUnlayer } from "./unlayer.js";

const MJML_TAG_PATTERN =
  /<mjml[\s>]|<mj-body[\s>]|<mj-section[\s>]|<mj-wrapper[\s>]|<mj-hero[\s>]/iu;
const HTML_TAG_PATTERN =
  /<!doctype\s+html|<html[\s>]|<body[\s>]|<table[\s>]|<div[\s>]|<p[\s>]|<h[1-6][\s>]|<img[\s>]|<a[\s>]|<section[\s>]|<header[\s>]|<footer[\s>]|<article[\s>]|<ul[\s>]|<ol[\s>]|<span[\s>]|<hr[\s/>]|<blockquote[\s>]|<(?:strong|em|b|i|u|br|center|font|main|tr|td|th)[\s/>]/iu;
const HEADING_LINE_PATTERN = /^#{1,6}[ \t]+\S/u;
const HR_LINE_PATTERN = /^(?:---+|\*\*\*+|___+)[ \t]*$/u;
const BULLET_LIST_LINE_PATTERN = /^[-*][ \t]+\S/u;
const ORDERED_LIST_LINE_PATTERN = /^(?<num>\d+)\.[ \t]+\S/u;
const TABLE_DELIM_CELL_PATTERN = /^:?-{1,}:?$/u;
const LINK_SCHEME_PATTERN = /^(?:https?:\/\/|mailto:|tel:|\{\{)/iu;

const findBalancedCloseParen = (line: string, openIndex: number): number => {
  let depth = 1;
  for (let i = openIndex + 1; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "(") {
      depth += 1;
    } else if (ch === ")") {
      depth -= 1;
      if (depth === 0) {
        return i;
      }
    }
  }
  return -1;
};

const isMarkdownButtonLine = (trimmed: string): boolean => {
  if (!trimmed.startsWith("[[")) {
    return false;
  }
  const labelEnd = trimmed.indexOf("]](", 2);
  if (labelEnd <= 2) {
    return false;
  }
  const closeIdx = findBalancedCloseParen(trimmed, labelEnd + 2);
  return closeIdx === trimmed.length - 1 && closeIdx > labelEnd + 3;
};

const isMarkdownImageLine = (trimmed: string): boolean => {
  if (trimmed.startsWith("[![")) {
    const altEnd = trimmed.indexOf("](", 3);
    if (altEnd === -1) {
      return false;
    }
    const imgEnd = findBalancedCloseParen(trimmed, altEnd + 1);
    if (imgEnd === -1 || !trimmed.startsWith("](", imgEnd + 1)) {
      return false;
    }
    const hrefEnd = findBalancedCloseParen(trimmed, imgEnd + 2);
    return hrefEnd === trimmed.length - 1 && hrefEnd > imgEnd + 3;
  }
  if (!trimmed.startsWith("![")) {
    return false;
  }
  const altEnd = trimmed.indexOf("](", 2);
  if (altEnd === -1) {
    return false;
  }
  const srcEnd = findBalancedCloseParen(trimmed, altEnd + 1);
  return srcEnd === trimmed.length - 1 && srcEnd > altEnd + 2;
};

const isMarkdownTableDelimiter = (line: string): boolean => {
  if (!line.includes("|") || !line.includes("-")) {
    return false;
  }
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) {
    trimmed = trimmed.slice(1);
  }
  if (trimmed.endsWith("|")) {
    trimmed = trimmed.slice(0, -1);
  }
  const cells = trimmed.split("|");
  if (cells.length < 2) {
    return false;
  }
  return cells.every((cell) => TABLE_DELIM_CELL_PATTERN.test(cell.trim()));
};

const matchOptionalLinkTitleEnd = (
  line: string,
  start: number
): { readonly closed: boolean; readonly nextIndex: number } => {
  let titleIdx = start;
  while (
    titleIdx < line.length &&
    (line[titleIdx] === " " || line[titleIdx] === "\t")
  ) {
    titleIdx += 1;
  }
  const quote = line[titleIdx];
  if (quote !== '"' && quote !== "'") {
    return { closed: false, nextIndex: start };
  }
  const closeQuote = line.indexOf(quote, titleIdx + 1);
  if (closeQuote === -1) {
    return { closed: false, nextIndex: start };
  }
  let afterQuote = closeQuote + 1;
  while (
    afterQuote < line.length &&
    (line[afterQuote] === " " || line[afterQuote] === "\t")
  ) {
    afterQuote += 1;
  }
  return { closed: line[afterQuote] === ")", nextIndex: afterQuote };
};

const hasMarkdownInlineLink = (line: string): boolean => {
  let pos = 0;
  while (pos < line.length) {
    const closeBracket = line.indexOf("](", pos);
    if (closeBracket === -1) {
      return false;
    }
    pos = closeBracket + 2;
    let openBracket = closeBracket - 1;
    while (openBracket >= 0) {
      const ch = line[openBracket];
      if (ch === "]") {
        openBracket = -1;
        break;
      }
      if (ch === "[") {
        break;
      }
      openBracket -= 1;
    }
    if (openBracket === -1 || openBracket >= closeBracket - 1) {
      continue;
    }
    const urlStart = closeBracket + 2;
    if (!LINK_SCHEME_PATTERN.test(line.slice(urlStart, urlStart + 10))) {
      continue;
    }
    let cursor = urlStart;
    while (cursor < line.length) {
      const ch = line[cursor];
      if (ch === ")") {
        if (cursor > urlStart) {
          return true;
        }
        break;
      }
      if (ch === " " || ch === "\t") {
        if (cursor > urlStart) {
          const title = matchOptionalLinkTitleEnd(line, cursor + 1);
          if (title.closed) {
            return true;
          }
          cursor = title.nextIndex;
        }
        break;
      }
      cursor += 1;
    }
    if (cursor >= line.length) {
      return false;
    }
    pos = cursor + 1;
  }
  return false;
};

const hasMarkdownBold = (line: string): boolean => {
  let pos = 0;
  while (pos < line.length) {
    const open = line.indexOf("**", pos);
    if (open === -1) {
      return false;
    }
    let inner = open + 2;
    while (inner < line.length && line[inner] === "*") {
      inner += 1;
    }
    const close = line.indexOf("**", inner);
    if (close === -1) {
      return false;
    }
    if (close > inner) {
      return true;
    }
    pos = close + 2;
  }
  return false;
};

const isMarkdownOrderedListAt = (
  lines: readonly string[],
  index: number
): boolean => {
  const line = lines[index];
  if (line === undefined) {
    return false;
  }
  const orderedMatch = ORDERED_LIST_LINE_PATTERN.exec(line);
  if (orderedMatch?.groups?.num === undefined) {
    return false;
  }
  if (Number(orderedMatch.groups.num) === 1) {
    return true;
  }
  const prevLine = lines[index - 1];
  const nextLine = lines[index + 1];
  return (
    (prevLine !== undefined && ORDERED_LIST_LINE_PATTERN.test(prevLine)) ||
    (nextLine !== undefined && ORDERED_LIST_LINE_PATTERN.test(nextLine))
  );
};

const isMarkdownLineStart = (line: string, trimmed: string): boolean =>
  HEADING_LINE_PATTERN.test(trimmed) ||
  HR_LINE_PATTERN.test(trimmed) ||
  BULLET_LIST_LINE_PATTERN.test(line) ||
  isMarkdownButtonLine(trimmed) ||
  isMarkdownImageLine(trimmed);

const hasMarkdownSyntax = (normalized: string): boolean => {
  const lines = normalized.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] as string;
    const trimmed = line.trim();
    if (trimmed === "") {
      continue;
    }
    if (
      isMarkdownLineStart(line, trimmed) ||
      hasMarkdownInlineLink(line) ||
      hasMarkdownBold(line) ||
      isMarkdownOrderedListAt(lines, i)
    ) {
      return true;
    }
    const nextLine = lines[i + 1];
    if (
      nextLine !== undefined &&
      line.includes("|") &&
      isMarkdownTableDelimiter(nextLine)
    ) {
      return true;
    }
  }
  return false;
};

const stripHtmlComments = (input: string): string => {
  let out = "";
  let pos = 0;
  while (pos < input.length) {
    const open = input.indexOf("<!--", pos);
    if (open === -1) {
      out += input.slice(pos);
      break;
    }
    out += input.slice(pos, open);
    const close = input.indexOf("-->", open + 4);
    if (close === -1) {
      break;
    }
    pos = close + 3;
  }
  return out;
};

const detectFromObject = (
  record: Record<string, unknown>
): ImportFormat | null => {
  if (isRecord(record.body) && Array.isArray(record.body.rows)) {
    return "unlayer";
  }
  if (isRecord(record.page) && Array.isArray(record.page.rows)) {
    return "beefree";
  }
  return null;
};

/**
 * Inspects a JSON object or markup string and returns its detected import
 * format, or `null` if unrecognized.
 *
 * @param input - Raw email string (JSON, MJML, HTML, or Markdown) or parsed JSON object.
 * @returns Detected `ImportFormat`, or `null` if the format cannot be identified.
 * @example
 * ```ts
 * const format = detectImportFormat(rawInput); // "unlayer" | "beefree" | "mjml" | "html" | "markdown" | null
 * ```
 */
export const detectImportFormat = (input: unknown): ImportFormat | null => {
  if (isRecord(input)) {
    return detectFromObject(input);
  }
  if (typeof input !== "string") {
    return null;
  }
  const trimmed = input.trim();
  if (trimmed === "") {
    return null;
  }
  if (trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isRecord(parsed)) {
        return detectFromObject(parsed);
      }
    } catch {
      return null;
    }
    return null;
  }
  // Strip HTML comments linearly so comments mentioning `<mjml>` do not misclassify HTML.
  const uncommented = stripHtmlComments(trimmed);
  if (MJML_TAG_PATTERN.test(uncommented)) {
    return "mjml";
  }
  if (HTML_TAG_PATTERN.test(uncommented)) {
    return "html";
  }
  const normalizedLines = uncommented
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n");
  if (normalizedLines.trim() !== "" && hasMarkdownSyntax(normalizedLines)) {
    return "markdown";
  }
  return null;
};

/**
 * Imports an Unlayer JSON, Beefree JSON, MJML markup, raw HTML, or Markdown
 * email into a validated Format `v7` `BlocksDocument`. Auto-detects the format
 * when `options.from` is omitted or `"auto"`.
 *
 * For a non-throwing discriminated result (`{ ok: true, ... } | { ok: false, code, message }`),
 * use `safeImportEmail()`.
 *
 * @param input - Raw email string (JSON, MJML, HTML, or Markdown) or parsed Unlayer/Beefree JSON object.
 * @param options - Optional source format override, `allowHtmlFallback`, `defaultLanguage`, `normalizeMergeTags`, and `flagExternalEspAssets`.
 * @returns Validated `ImportResult` containing `{ document, format, warnings }`.
 * @throws {ImportError} Synchronously if the format cannot be detected, or if the input is empty, invalid JSON, or missing expected root structures.
 * @example
 * ```ts
 * const { document, format, warnings } = importEmail(rawInput, {
 *   defaultLanguage: "en",
 * });
 * ```
 */
export const importEmail = (
  input: unknown,
  options: ImportEmailOptions = {}
): ImportResult => {
  const { from = "auto", ...importOptions } = options;
  const format = from === "auto" ? detectImportFormat(input) : from;
  if (format === null) {
    throw new ImportError(
      "unknown-format",
      "Could not detect email import format. Expected Unlayer JSON, Beefree JSON, MJML, HTML, or Markdown."
    );
  }
  switch (format) {
    case "unlayer": {
      return importUnlayer(input, importOptions);
    }
    case "beefree": {
      return importBeefree(input, importOptions);
    }
    case "mjml": {
      if (typeof input !== "string") {
        throw new ImportError("invalid-input", "MJML input must be a string.", {
          format: "mjml",
        });
      }
      return importMjml(input, importOptions);
    }
    case "html": {
      if (typeof input !== "string") {
        throw new ImportError("invalid-input", "HTML input must be a string.", {
          format: "html",
        });
      }
      return importHtml(input, importOptions);
    }
    case "markdown": {
      if (typeof input !== "string") {
        throw new ImportError(
          "invalid-input",
          "Markdown input must be a string.",
          { format: "markdown" }
        );
      }
      return importMarkdown(input, importOptions);
    }
    default: {
      const unknown: never = format;
      throw new ImportError(
        "unsupported-format",
        `Unsupported import format: ${String(unknown)}`
      );
    }
  }
};

/**
 * Non-throwing wrapper around `importEmail()` that returns a discriminated
 * `{ ok: true, document, format, warnings }` or `{ ok: false, code, message, format? }`
 * result instead of throwing `ImportError`.
 *
 * @param input - Raw email string (JSON, MJML, HTML, or Markdown) or parsed Unlayer/Beefree JSON object.
 * @param options - Optional source format override, `allowHtmlFallback`, `defaultLanguage`, `normalizeMergeTags`, and `flagExternalEspAssets`.
 * @returns Discriminated `SafeImportResult`.
 * @example
 * ```ts
 * const result = safeImportEmail(userUpload);
 * if (!result.ok) {
 *   console.error(`Import failed (${result.code}): ${result.message}`);
 * }
 * ```
 */
export const safeImportEmail = (
  input: unknown,
  options: ImportEmailOptions = {}
): SafeImportResult => {
  try {
    return { ...importEmail(input, options), ok: true };
  } catch (error) {
    if (error instanceof ImportError) {
      return {
        code: error.code,
        ...(error.format === undefined ? {} : { format: error.format }),
        message: error.message,
        ok: false,
      };
    }
    return {
      code: "invalid-input",
      message: error instanceof Error ? error.message : String(error),
      ok: false,
    };
  }
};
