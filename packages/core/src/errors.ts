/**
 * Machine-readable error code returned by `loadDocument()`, `loadBlocksDocument()`,
 * `loadHtmlDocument()`, and `toBlocksDocument()` when an email document is refused.
 */
export type LoadErrorCode =
  | "not-an-object"
  | "unsupported-version"
  | "wrong-document-kind"
  | "migration-failed"
  | "invalid-schema"
  | "duplicate-id"
  | "invalid-column-widths"
  | "no-previous-blocks";

/**
 * Error thrown by throwing Mail Quilt APIs such as `createEditor()`,
 * `createHtmlEditor()`, `toHtmlDocument()`, `renderEmail()`, `renderText()`,
 * and `checkEmail()` when a document fails validation.
 *
 * Inspect `error.code` to branch programmatically without matching message text.
 */
export class MailQuiltError extends Error {
  /** Machine-readable reason code describing why the operation failed. */
  readonly code: LoadErrorCode;

  constructor(code: LoadErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "MailQuiltError";
    this.code = code;
  }
}
