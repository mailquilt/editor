// Checked by `tsc --noEmit -p test`: verifies public types and safeImportEmail
// narrowing stay strict and never collapse to `any`.
import type { BlocksDocument } from "@mailquilt/core";

import {
  detectImportFormat,
  importBeefree,
  ImportError,
  importEmail,
  importHtml,
  importMarkdown,
  importMjml,
  importUnlayer,
  safeImportEmail,
} from "../src/index.js";
import type {
  ImportErrorCode,
  ImportFormat,
  ImportResult,
  ImportWarning,
  SafeImportResult,
} from "../src/index.js";

export const detected: ImportFormat | null = detectImportFormat("<p>Hi</p>");
export const htmlRes: ImportResult = importHtml("<p>Hi</p>");
export const markdownRes: ImportResult = importMarkdown("# Hi\n\nWelcome.");
export const mjmlRes: ImportResult = importMjml(
  "<mjml><mj-body></mj-body></mjml>"
);
export const unlayerRes: ImportResult = importUnlayer({ body: { rows: [] } });
export const beefreeRes: ImportResult = importBeefree({ page: { rows: [] } });
export const autoRes: ImportResult = importEmail("<p>Hi</p>");
export const doc: BlocksDocument = autoRes.document;
export const warnings: readonly ImportWarning[] = autoRes.warnings;
export const err = new ImportError("unknown-format", "Unknown");
export const errCode: ImportErrorCode = err.code;

export const handleSafe = (input: unknown) => {
  const result: SafeImportResult = safeImportEmail(input);
  if (!result.ok) {
    const code: ImportErrorCode = result.code;
    const message: string = result.message;
    return [code, message] as const;
  }
  const document: BlocksDocument = result.document;
  return document;
};

// @ts-expect-error ImportFormat rejects unknown formats.
export const badFormat: ImportFormat = "rtf";

// @ts-expect-error ImportResult.document is BlocksDocument, not a string.
export const badDoc: string = autoRes.document;
