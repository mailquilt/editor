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
  /<!doctype\s+html|<html[\s>]|<body[\s>]|<table[\s>]|<div[\s>]|<p[\s>]|<h[1-6][\s>]|<img[\s>]|<a[\s>]|<section[\s>]|<header[\s>]|<footer[\s>]|<article[\s>]|<ul[\s>]|<ol[\s>]|<span[\s>]|<hr[\s/>]|<blockquote[\s>]/iu;
const MARKDOWN_SYNTAX_PATTERN =
  /(?:^#{1,6}[ \t]+\S|^\[\[[^\]]+\]\]\([^)\n]+\)[ \t]*$|^\[?!\[[^\]]*\]\([^)\n]+\)(?:\]\([^)\n]+\))?[ \t]*$|^(?:---+|\*\*\*+|___+)[ \t]*$|^[-*][ \t]+\S|^\d+\.[ \t]+\S|^\|?.+\|.+\n\|?[ \t]*:?-{1,}:?[ \t]*(?:\|[ \t]*:?-{1,}:?[ \t]*)+\|?[ \t]*$|\[[^\]\n]+\]\((?:https?:\/\/|mailto:|tel:|\{\{)[^)\s]+\)|\*\*[^*\n]+\*\*)/imu;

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
  const normalizedLines = uncommented.replaceAll("\r\n", "\n");
  if (
    normalizedLines.trim() !== "" &&
    MARKDOWN_SYNTAX_PATTERN.test(normalizedLines)
  ) {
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
