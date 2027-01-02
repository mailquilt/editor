import type { BlocksDocument } from "@mailquilt/core";

/** Source formats supported by `@mailquilt/importers`. */
export type ImportFormat = "beefree" | "html" | "markdown" | "mjml" | "unlayer";

/** Machine-readable categories for non-fatal import diagnostics. */
export type ImportWarningCode =
  | "dropped-attribute"
  | "dropped-element"
  | "external-esp-asset"
  | "html-fallback"
  | "lossy-layout"
  | "stripped-script"
  | "unknown-block"
  | "unsupported-feature";

/** Machine-readable error code attached to `ImportError` and `safeImportEmail()` failures. */
export type ImportErrorCode =
  | "unknown-format"
  | "unsupported-format"
  | "invalid-input"
  | "invalid-json"
  | "invalid-structure"
  | "validation-failed";

/**
 * Typed error thrown by `importEmail()`, `importHtml()`, `importMjml()`,
 * `importUnlayer()`, `importBeefree()`, and `importMarkdown()` when input
 * cannot be imported.
 *
 * Inspect `error.code` (and optional `error.format`) to branch programmatically
 * without matching error message text.
 */
export class ImportError extends Error {
  /** Machine-readable reason code describing why the import failed. */
  readonly code: ImportErrorCode;
  /** Source format being parsed when the failure occurred, if known. */
  readonly format?: ImportFormat | undefined;

  constructor(
    code: ImportErrorCode,
    message: string,
    options?: ErrorOptions & { format?: ImportFormat | undefined }
  ) {
    super(
      message,
      options?.cause === undefined ? undefined : { cause: options.cause }
    );
    this.name = "ImportError";
    this.code = code;
    if (options?.format !== undefined) {
      this.format = options.format;
    }
  }
}

/** A non-fatal diagnostic explaining what could not be mapped 1:1 during import. */
export interface ImportWarning {
  /** Machine-readable warning category. */
  readonly code: ImportWarningCode;
  /** Plain-English explanation of what changed or could not be mapped 1:1. */
  readonly message: string;
  /** Optional location in the source input (for example `"body.rows[0].columns[1]"` or `"mj-head.mj-style"`). */
  readonly path?: string | undefined;
}

/** Shared options for all format importers. */
export interface ImportOptions {
  /**
   * When `true` (default), unrecognized HTML widgets or raw markup are kept in
   * a sanitized `html` Block. When `false`, they are downgraded to plain text
   * (or dropped if no readable text remains).
   */
  readonly allowHtmlFallback?: boolean | undefined;
  /** Default BCP 47 language code to apply when the source specifies none. */
  readonly defaultLanguage?: string | undefined;
  /**
   * When `true`, inspects imported image, thumbnail, and background URLs and
   * emits non-fatal `external-esp-asset` warnings for known ESP CDN hosts
   * (Mailchimp, Klaviyo, HubSpot). Defaults to `false`.
   */
  readonly flagExternalEspAssets?: boolean | undefined;
  /**
   * When `true`, normalizes common Mailchimp, Klaviyo, and HubSpot merge-tag
   * tokens inside text, headings, button labels/hrefs, image hrefs, and links
   * into canonical Mailquilt Merge Tags. Defaults to `false`.
   */
  readonly normalizeMergeTags?: boolean | undefined;
}

/** Options for `importEmail()` and `safeImportEmail()`. */
export interface ImportEmailOptions extends ImportOptions {
  /** Explicit source format, or `"auto"` (default) to detect automatically. */
  readonly from?: "auto" | ImportFormat | undefined;
}

/** Result returned by every importer. `document` is guaranteed to pass `loadBlocksDocument()`. */
export interface ImportResult {
  /** Validated Format `v7` `BlocksDocument`. */
  readonly document: BlocksDocument;
  /** Format that was parsed (`"beefree"`, `"html"`, `"markdown"`, `"mjml"`, or `"unlayer"`). */
  readonly format: ImportFormat;
  /** Structured warnings for any attributes, layouts, or markup that could not map 1:1. */
  readonly warnings: readonly ImportWarning[];
}

/** Non-throwing discriminated result returned by `safeImportEmail()`. */
export type SafeImportResult =
  | ({ readonly ok: true } & ImportResult)
  | {
      readonly ok: false;
      readonly code: ImportErrorCode;
      readonly message: string;
      readonly format?: ImportFormat | undefined;
    };
