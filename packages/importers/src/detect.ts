import { importBeefree } from "./beefree.js";
import { isRecord } from "./helpers.js";
import { importHtml } from "./html.js";
import { importMjml } from "./mjml.js";
import type {
  ImportEmailOptions,
  ImportFormat,
  ImportResult,
} from "./types.js";
import { importUnlayer } from "./unlayer.js";

const MJML_TAG_PATTERN = /<mjml[\s>]|<mj-body[\s>]|<mj-section[\s>]/iu;
const HTML_TAG_PATTERN =
  /<!doctype\s+html|<html[\s>]|<body[\s>]|<table[\s>]|<div[\s>]|<p[\s>]|<h[1-6][\s>]|<img[\s>]|<a[\s>]/iu;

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

/** Inspects a JSON object or markup string and returns its detected import format, or `null` if unknown. */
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
  if (MJML_TAG_PATTERN.test(trimmed)) {
    return "mjml";
  }
  if (HTML_TAG_PATTERN.test(trimmed)) {
    return "html";
  }
  return null;
};

/**
 * Imports an Unlayer JSON, Beefree JSON, MJML markup, or raw HTML email into a
 * validated Format `v7` `BlocksDocument`. Auto-detects the format when
 * `options.from` is omitted or `"auto"`.
 *
 * @throws {Error} Synchronously if the format cannot be detected, or if the input is empty, invalid JSON, or missing expected root structures.
 */
export const importEmail = (
  input: unknown,
  options: ImportEmailOptions = {}
): ImportResult => {
  const { from = "auto", ...importOptions } = options;
  const format = from === "auto" ? detectImportFormat(input) : from;
  if (format === null) {
    throw new Error(
      "Could not detect email import format. Expected Unlayer JSON, Beefree JSON, MJML, or HTML."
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
        throw new TypeError("MJML input must be a string.");
      }
      return importMjml(input, importOptions);
    }
    case "html": {
      if (typeof input !== "string") {
        throw new TypeError("HTML input must be a string.");
      }
      return importHtml(input, importOptions);
    }
    default: {
      const unknown: never = format;
      throw new Error(`Unsupported import format: ${String(unknown)}`);
    }
  }
};
