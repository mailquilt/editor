import type { BlockProps, BlockType } from "./blocks.js";
import type { ColumnProps } from "./column-settings.js";
import type { BuiltinMergeTagSyntax } from "./dynamic.js";
import type {
  RichTextDocument,
  RichTextHeadingDocument,
  RichTextParagraph,
} from "./rich-text.js";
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
 * The email-wide look that every Block inherits unless the Block sets its own
 * override. Leaving any field unset uses the built-in default.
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

/** Document-level settings stored on a `BlocksDocument`. */
export interface EmailSettings {
  /** Email content width in pixels (integer `1`–`1200`). */
  width: number;
  /** Page background color behind the centered email card. */
  backgroundColor: string;
  /** Default body CSS font-family list. */
  fontFamily: string;
  /** Optional inbox preview snippet shown beside the subject line. */
  preheader?: string;
  /** Optional BCP 47 language code (for example `"en"`, `"pt-BR"`) or a single Merge Tag. */
  language?: string;
  /** Reading direction (`"ltr"` or `"rtl"`). Defaults to `"ltr"`. */
  direction?: TextDirection;
  /** Default ESP Merge Tag syntax when rendering template output. */
  mergeTagSyntax?: BuiltinMergeTagSyntax;
  /** Custom plain-text body. Unset, `renderText()` generates it from the Blocks. */
  plainText?: string;
  /** Shared colors, fonts, text sizes, and button corner defaults inherited by Blocks. */
  style?: EmailStyle;
  /** Web fonts referenced by `fontFamily` or `style.headingFontFamily`. Unused fonts are pruned automatically. */
  fonts?: WebFont[];
}

/** A Block of any type, whose `props` are narrowed by its `type` discriminant. */
export type Block = {
  [Type in BlockType]: { id: string; type: Type; props: BlockProps[Type] };
}[BlockType];

/**
 * Narrows `Block` to a single Block type by discriminant.
 *
 * @example
 * ```ts
 * type ButtonBlock = BlockOf<"button">;
 * ```
 */
export type BlockOf<Type extends BlockType> = Extract<Block, { type: Type }>;

/** A vertical slot inside a `Row` that holds ordered `Block`s. */
export interface Column {
  /** Stable, unique Column ID within the email. */
  id: string;
  /** Width percentage (`1`–`100`). A Row's Column widths always sum to `100`. */
  width: number;
  /** Visual, padding, border, and vertical-alignment settings for this Column. */
  props: ColumnProps;
  /** Ordered Blocks inside this Column. */
  blocks: Block[];
}

/** A horizontal group of 1 to 4 `Column`s in a `BlocksDocument`. */
export interface Row {
  /** Stable, unique Row ID within the email. */
  id: string;
  /** Visual, responsive, dynamic, and governance settings for this Row. */
  props: RowProps;
  /** Ordered Columns whose `width` values sum to `100`. */
  columns: Column[];
}

/** A structured Format `v7` Mailquilt email composed of Rows, Columns, and Blocks. */
export interface BlocksDocument {
  /** Discriminant identifying structured Blocks documents. */
  kind: "blocks";
  /** Document format version (currently `7`; older `v1`–`v6` documents migrate automatically in `loadDocument()`). */
  version: number;
  /** Email-wide settings (width, background, fonts, preheader, language, style). */
  settings: EmailSettings;
  /** Ordered Rows in the email. An empty array shows the Starter email picker in `<mailquilt-editor>`. */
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

/** Any saved Mailquilt email: either structured Blocks or raw Full HTML. */
export type EmailDocument = BlocksDocument | HtmlDocument;

/** Type guard narrowing an `EmailDocument` to `HtmlDocument`. */
export const isHtmlDocument = (
  document: EmailDocument
): document is HtmlDocument => document.kind === "html";

/** Type guard narrowing an `EmailDocument` to `BlocksDocument`. */
export const isBlocksDocument = (
  document: EmailDocument
): document is BlocksDocument => document.kind === "blocks";

const paragraphHasContent = (paragraph: RichTextParagraph): boolean =>
  (paragraph.content ?? []).some(
    (node) =>
      node.type === "mergeTag" ||
      (node.type === "text" && node.text.trim().length > 0)
  );

const richTextHasContent = (
  content: RichTextDocument | RichTextHeadingDocument
): boolean =>
  content.content.some((node) =>
    node.type === "paragraph"
      ? paragraphHasContent(node)
      : node.content.some((item) => paragraphHasContent(item.content[0]))
  );

const blockHasContent = (block: Block): boolean => {
  switch (block.type) {
    case "text":
    case "heading": {
      return richTextHasContent(block.props.content);
    }
    case "button": {
      return Boolean(block.props.label.trim() || block.props.href?.trim());
    }
    case "image": {
      return Boolean(block.props.src?.trim());
    }
    case "video":
    case "divider":
    case "spacer":
    case "custom": {
      return true;
    }
    case "social": {
      return block.props.links.length > 0;
    }
    case "menu": {
      return block.props.links.some((link) =>
        Boolean(link.label?.trim() || link.url?.trim())
      );
    }
    case "table": {
      return block.props.rows.some((row) =>
        row.some((cell) => cell.text.trim().length > 0)
      );
    }
    case "html": {
      return block.props.html.trim().length > 0;
    }
    default: {
      return false;
    }
  }
};

/**
 * Whether an `EmailDocument` contains any user-authored content beyond a blank
 * starter document (such as an empty `createEmail()` text paragraph or
 * whitespace-only `HtmlDocument`).
 */
export const hasDocumentContent = (document: EmailDocument): boolean => {
  if (isHtmlDocument(document)) {
    return document.html.trim().length > 0;
  }
  for (const row of document.rows) {
    if (row.props.backgroundImage?.url.trim()) {
      return true;
    }
    for (const column of row.columns) {
      if (column.props.backgroundImage?.url.trim()) {
        return true;
      }
      if (column.blocks.some(blockHasContent)) {
        return true;
      }
    }
  }
  return false;
};
