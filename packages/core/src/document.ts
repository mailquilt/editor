import type { BlockProps, BlockType } from "./blocks.js";
import type { ColumnProps } from "./column-settings.js";
import type { BuiltinMergeTagSyntax } from "./dynamic.js";
import type { RowProps } from "./row-settings.js";
import type { TextDirection, TranslationVariant } from "./translations.js";

/** The version of the saved format that this code writes. */
export const DOCUMENT_VERSION = 7;

export const createId = () => {
  // getRandomValues, unlike randomUUID, also works on plain-HTTP host pages.
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    ""
  );
};

/**
 * The look every Block in an email uses unless it sets its own (ADR 0022). Each
 * field left out gives the built-in look.
 */
export interface EmailStyle {
  /** Behind the email's Rows. The page around them is the settings' `backgroundColor`. */
  emailBackgroundColor?: string;
  /** Text Blocks, Headings, Menu links and, without `linkColor`, a Video's line. */
  textColor?: string;
  /** Links in text and a Video's line. Without it, a link is in its Block's text color. */
  linkColor?: string;
  buttonBackgroundColor?: string;
  /** In pixels. */
  buttonBorderRadius?: number;
  /** Headings. The body font is the settings' `fontFamily`. */
  headingFontFamily?: string;
  /** Heading level 1 size in pixels (`1`–`200`). @defaultValue `32` */
  heading1FontSize?: number;
  /** Heading level 2 size in pixels (`1`–`200`). @defaultValue `24` */
  heading2FontSize?: number;
  /** Heading level 3 size in pixels (`1`–`200`). @defaultValue `20` */
  heading3FontSize?: number;
  /** Body size in pixels (`1`–`200`) for Text Blocks, Buttons, Menu links, and a Video's line. @defaultValue `16` */
  textFontSize?: number;
}

/**
 * A web font the email uses, which the export loads from `url`, a stylesheet
 * that declares the font, such as Google Fonts'. A font family that names it
 * carries its fallbacks, as in `'Fraunces', Georgia, serif`.
 */
export interface WebFont {
  /** The font's family name, as its stylesheet declares it. */
  name: string;
  /** An `https:` URL. */
  url: string;
}

export interface EmailSettings {
  /** Email content width in pixels (integer `1`–`1200`). */
  width: number;
  /** The page, around the email. */
  backgroundColor: string;
  /** The body font. */
  fontFamily: string;
  preheader?: string;
  language?: string;
  /** Reading direction (`ltr` or `rtl`). Defaults to `ltr`. */
  direction?: TextDirection;
  /** Default ESP Merge Tag syntax when rendering template output. */
  mergeTagSyntax?: BuiltinMergeTagSyntax;
  /** Custom plain-text body. Unset, `renderText` generates it from the Blocks. */
  plainText?: string;
  style?: EmailStyle;
  /** The web fonts the body or heading font names. Each other one is dropped. */
  fonts?: WebFont[];
}

/** A Block of any type, whose props are its own type's. */
export type Block = {
  [Type in BlockType]: { id: string; type: Type; props: BlockProps[Type] };
}[BlockType];

export interface Column {
  id: string;
  /** Percentage. A Row's Column widths add up to 100. */
  width: number;
  props: ColumnProps;
  blocks: Block[];
}

export interface Row {
  id: string;
  props: RowProps;
  columns: Column[];
}

export interface BlocksDocument {
  kind: "blocks";
  version: number;
  settings: EmailSettings;
  rows: Row[];
  /** Optional multi-language copy variants sharing this document's layout. */
  translations?: Record<string, TranslationVariant>;
}

/** Settings stored on an `HtmlDocument` (`kind: "html"`). */
export interface HtmlEmailSettings {
  preheader?: string;
  language?: string;
  /** Reading direction (`ltr` or `rtl`). Defaults to `ltr`. */
  direction?: TextDirection;
  /** Default ESP Merge Tag syntax when rendering template output. */
  mergeTagSyntax?: BuiltinMergeTagSyntax;
  /** Custom plain-text body. Unset, `renderText` extracts text from the HTML. */
  plainText?: string;
}

/** A raw HTML email authored in Full HTML Mode (Format `v7`). */
export interface HtmlDocument {
  kind: "html";
  version: number;
  /** Raw email HTML authored in Full HTML Mode. */
  html: string;
  settings: HtmlEmailSettings;
  /**
   * Optional snapshot of the Blocks email before switching to Full HTML Mode,
   * enabling lossless revert back to Blocks.
   */
  previousBlocks?: BlocksDocument;
}

/** Any saved Mail Quilt email: either structured Blocks or raw Full HTML. */
export type EmailDocument = BlocksDocument | HtmlDocument;

/** Type guard narrowing an `EmailDocument` to `HtmlDocument`. */
export const isHtmlDocument = (
  document: EmailDocument
): document is HtmlDocument => document.kind === "html";

/** Type guard narrowing an `EmailDocument` to `BlocksDocument`. */
export const isBlocksDocument = (
  document: EmailDocument
): document is BlocksDocument => document.kind === "blocks";
