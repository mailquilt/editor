import type { BlocksDocument } from "@mailquilt/core";

/** Source formats supported by `@mailquilt/importers`. */
export type ImportFormat = "beefree" | "html" | "mjml" | "unlayer";

/** Machine-readable categories for non-fatal import diagnostics. */
export type ImportWarningCode =
  | "dropped-attribute"
  | "dropped-element"
  | "html-fallback"
  | "lossy-layout"
  | "stripped-script"
  | "unknown-block"
  | "unsupported-feature";

/** A non-fatal diagnostic explaining what could not be mapped 1:1 during import. */
export interface ImportWarning {
  readonly code: ImportWarningCode;
  readonly message: string;
  readonly path?: string;
}

/** Shared options for all format importers. */
export interface ImportOptions {
  /**
   * When `true` (default), unrecognized HTML widgets or raw markup are kept in
   * a sanitized `html` Block. When `false`, they are downgraded to plain text.
   */
  readonly allowHtmlFallback?: boolean;
  /** Default BCP 47 language code to apply when the source specifies none. */
  readonly defaultLanguage?: string;
}

/** Options for `importEmail()`. */
export interface ImportEmailOptions extends ImportOptions {
  /** Explicit source format, or `"auto"` (default) to detect automatically. */
  readonly from?: "auto" | ImportFormat;
}

/** Result returned by every importer. `document` is guaranteed to pass `loadBlocksDocument()`. */
export interface ImportResult {
  readonly document: BlocksDocument;
  readonly format: ImportFormat;
  readonly warnings: readonly ImportWarning[];
}
