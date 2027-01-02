/** Text or Block alignment. */
export type TemplateAlign = "left" | "center" | "right";

/** Border line styles supported by Format `v7` Boxes and Columns. */
export type TemplateBorderStyle = "solid" | "dashed" | "dotted";

/** Vertical alignment of a Column inside its Row. */
export type TemplateVerticalAlign = "top" | "middle" | "bottom";

/** Device visibility filter for a Row or Block. */
export type TemplateShowOn = "desktop" | "phone";

/** Background image sizing options for Rows and Columns. */
export type TemplateBackgroundImageSize = "cover" | "contain" | "auto";

/** Background image positioning options for Rows and Columns. */
export type TemplateBackgroundImagePosition =
  | "top left"
  | "top center"
  | "top right"
  | "center left"
  | "center"
  | "center right"
  | "bottom left"
  | "bottom center"
  | "bottom right";

/** Background image tiling options for Rows and Columns. */
export type TemplateBackgroundImageRepeat =
  | "no-repeat"
  | "repeat"
  | "repeat-x"
  | "repeat-y";

/** Background image settings on a Row or Column. */
export interface TemplateBackgroundImage {
  url: string;
  size?: TemplateBackgroundImageSize;
  position?: TemplateBackgroundImagePosition;
  repeat?: TemplateBackgroundImageRepeat;
}

/** Supported Social Block network identifiers. */
export type TemplateSocialNetwork =
  | "bluesky"
  | "facebook"
  | "instagram"
  | "linkedin"
  | "pinterest"
  | "threads"
  | "tiktok"
  | "website"
  | "x"
  | "youtube";

/** Padding properties shared by Rows, Columns, and Blocks. */
export interface TemplatePaddingProps {
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
}

/** Border properties shared by Columns and Block Boxes. */
export interface TemplateBorderProps {
  borderColor?: string;
  borderStyle?: TemplateBorderStyle;
  borderWidth?: number;
}

/** Box properties available on every Block type in Format `v7`. */
export interface TemplateBoxProps
  extends TemplatePaddingProps, TemplateBorderProps {
  borderRadius?: number;
  boxBackgroundColor?: string;
}

/** Formatting marks on inline rich-text runs. */
export type TemplateRichTextMark =
  | { type: "bold" }
  | { type: "italic" }
  | { type: "underline" }
  | { type: "link"; attrs: { href: string } };

/** Plain text run inside a rich-text paragraph. */
export interface TemplateRichTextText {
  type: "text";
  text: string;
  marks?: TemplateRichTextMark[];
}

/** Line break inside a rich-text paragraph. */
export interface TemplateRichTextHardBreak {
  type: "hardBreak";
  marks?: TemplateRichTextMark[];
}

/** Atomic Merge Tag node inside a rich-text paragraph. */
export interface TemplateRichTextMergeTag {
  type: "mergeTag";
  attrs: { name: string };
  marks?: TemplateRichTextMark[];
}

/** Inline node inside a paragraph. */
export type TemplateRichTextInline =
  | TemplateRichTextText
  | TemplateRichTextHardBreak
  | TemplateRichTextMergeTag;

/** Paragraph node in rich text. */
export interface TemplateRichTextParagraph {
  type: "paragraph";
  content?: TemplateRichTextInline[];
}

/** Single item inside a bulleted or numbered List. */
export interface TemplateRichTextListItem {
  type: "listItem";
  content: [TemplateRichTextParagraph];
}

/** One-level bulleted or numbered List in a Text Block. */
export interface TemplateRichTextList {
  type: "bulletList" | "orderedList";
  content: TemplateRichTextListItem[];
}

/** Rich-text document for a Text Block. */
export interface TemplateRichTextDocument {
  type: "doc";
  content: (TemplateRichTextParagraph | TemplateRichTextList)[];
}

/** Rich-text document for a Heading Block (paragraphs only). */
export interface TemplateRichTextHeadingDocument {
  type: "doc";
  content: TemplateRichTextParagraph[];
}

/** Text Block props used by built-in templates. */
export interface TemplateTextBlockProps extends TemplateBoxProps {
  align?: TemplateAlign;
  color?: string;
  content: TemplateRichTextDocument;
  fontSize?: number;
  phone?: TemplatePaddingProps & { align?: TemplateAlign; fontSize?: number };
  showOn?: TemplateShowOn;
}

/** Heading Block props used by built-in templates. */
export interface TemplateHeadingBlockProps extends TemplateBoxProps {
  align?: TemplateAlign;
  color?: string;
  content: TemplateRichTextHeadingDocument;
  fontSize?: number;
  level: 1 | 2 | 3;
  phone?: TemplatePaddingProps & { align?: TemplateAlign; fontSize?: number };
  showOn?: TemplateShowOn;
}

/** Button Block props used by built-in templates. */
export interface TemplateButtonBlockProps extends TemplateBoxProps {
  align?: TemplateAlign;
  backgroundColor?: string;
  color?: string;
  href?: string;
  label: string;
  phone?: TemplatePaddingProps & { align?: TemplateAlign; fontSize?: number };
  showOn?: TemplateShowOn;
}

/** Image Block props used by built-in templates. */
export interface TemplateImageBlockProps extends TemplateBoxProps {
  align?: TemplateAlign;
  alt?: string;
  decorative?: boolean;
  href?: string;
  phone?: TemplatePaddingProps & { align?: TemplateAlign; width?: number };
  showOn?: TemplateShowOn;
  src?: string;
  width?: number;
}

/** Divider Block props used by built-in templates. */
export interface TemplateDividerBlockProps extends TemplateBoxProps {
  color?: string;
  phone?: TemplatePaddingProps;
  showOn?: TemplateShowOn;
  thickness?: number;
}

/** Spacer Block props used by built-in templates. */
export interface TemplateSpacerBlockProps extends TemplateBoxProps {
  height?: number;
  phone?: TemplatePaddingProps & { height?: number };
  showOn?: TemplateShowOn;
}

/** Single linked social network entry inside a template Social Block. */
export interface TemplateSocialLink {
  network: TemplateSocialNetwork;
  url?: string;
}

/** Social Block props used by built-in templates. */
export interface TemplateSocialBlockProps extends TemplateBoxProps {
  align?: TemplateAlign;
  iconSize?: 32 | 40 | 48;
  iconStyle?: "color" | "white";
  links: TemplateSocialLink[];
  phone?: TemplatePaddingProps & { align?: TemplateAlign };
  showOn?: TemplateShowOn;
}

/** Single navigation item inside a template Menu Block. */
export interface TemplateMenuLink {
  label?: string;
  url?: string;
}

/** Menu Block props used by built-in templates. */
export interface TemplateMenuBlockProps extends TemplateBoxProps {
  align?: TemplateAlign;
  color?: string;
  fontSize?: number;
  gap?: number;
  links: TemplateMenuLink[];
  phone?: TemplatePaddingProps & { align?: TemplateAlign; fontSize?: number };
  showOn?: TemplateShowOn;
}

/** Video Block props used by built-in templates. */
export interface TemplateVideoBlockProps extends TemplateBoxProps {
  alt?: string;
  color?: string;
  label?: string;
  phone?: TemplatePaddingProps & { fontSize?: number };
  play?: "below" | "on" | "none";
  playThumbnail?: string;
  showOn?: TemplateShowOn;
  thumbnail?: string;
  url?: string;
}

/** Single cell inside a template Table Block row. */
export interface TemplateTableCell {
  align?: TemplateAlign;
  text: string;
}

/** Table Block props used by built-in templates. */
export interface TemplateTableBlockProps extends TemplateBoxProps {
  borderColor?: string;
  cellPadding?: number;
  color?: string;
  fontSize?: number;
  headerBackgroundColor?: string;
  headerRow?: boolean;
  headerTextColor?: string;
  phone?: TemplatePaddingProps & { fontSize?: number };
  rows: TemplateTableCell[][];
  showOn?: TemplateShowOn;
  striped?: boolean;
}

/** A Block inside a Column, structurally assignable to `@mailquilt/core`'s `Block`. */
export type TemplateBlock =
  | { id: string; type: "text"; props: TemplateTextBlockProps }
  | { id: string; type: "heading"; props: TemplateHeadingBlockProps }
  | { id: string; type: "button"; props: TemplateButtonBlockProps }
  | { id: string; type: "image"; props: TemplateImageBlockProps }
  | { id: string; type: "divider"; props: TemplateDividerBlockProps }
  | { id: string; type: "spacer"; props: TemplateSpacerBlockProps }
  | { id: string; type: "social"; props: TemplateSocialBlockProps }
  | { id: string; type: "menu"; props: TemplateMenuBlockProps }
  | { id: string; type: "video"; props: TemplateVideoBlockProps }
  | { id: string; type: "table"; props: TemplateTableBlockProps };

/** Settings on a Column, structurally assignable to `@mailquilt/core`'s `ColumnProps`. */
export interface TemplateColumnProps
  extends TemplatePaddingProps, TemplateBorderProps {
  backgroundColor?: string;
  backgroundImage?: TemplateBackgroundImage;
  phone?: TemplatePaddingProps;
  verticalAlign?: TemplateVerticalAlign;
}

/** A Column inside a Row, structurally assignable to `@mailquilt/core`'s `Column`. */
export interface TemplateColumn {
  id: string;
  width: number;
  props: TemplateColumnProps;
  blocks: TemplateBlock[];
}

/** Settings on a Row, structurally assignable to `@mailquilt/core`'s `RowProps`. */
export interface TemplateRowProps extends TemplatePaddingProps {
  backgroundColor?: string;
  backgroundImage?: TemplateBackgroundImage;
  phone?: TemplatePaddingProps;
  reverseOnPhone?: boolean;
  showOn?: TemplateShowOn;
  stackOnPhone?: boolean;
}

/** A Row inside an email, structurally assignable to `@mailquilt/core`'s `Row`. */
export interface TemplateRow {
  id: string;
  props: TemplateRowProps;
  columns: TemplateColumn[];
}

/** Email style defaults, structurally assignable to `@mailquilt/core`'s `EmailStyle`. */
export interface TemplateEmailStyle {
  emailBackgroundColor?: string;
  textColor?: string;
  linkColor?: string;
  buttonBackgroundColor?: string;
  buttonBorderRadius?: number;
  headingFontFamily?: string;
  heading1FontSize?: number;
  heading2FontSize?: number;
  heading3FontSize?: number;
  textFontSize?: number;
}

/** Web font entry, structurally assignable to `@mailquilt/core`'s `WebFont`. */
export interface TemplateWebFont {
  name: string;
  url: string;
}

/** Email settings, structurally assignable to `@mailquilt/core`'s `EmailSettings`. */
export interface TemplateEmailSettings {
  width: number;
  backgroundColor: string;
  fontFamily: string;
  preheader?: string;
  language?: string;
  style?: TemplateEmailStyle;
  fonts?: TemplateWebFont[];
}

/** A Format `v7` email document, structurally assignable to `@mailquilt/core`'s `BlocksDocument`. */
export interface TemplateDocument {
  kind: "blocks";
  version: 7;
  settings: TemplateEmailSettings;
  rows: TemplateRow[];
}

/** Category IDs for Starter emails in `@mailquilt/templates`. */
export type StarterEmailCategory =
  | "wireframes"
  | "auth"
  | "billing"
  | "lifecycle"
  | "editorial"
  | "campaigns";

/** Category IDs for Saved Rows in `@mailquilt/templates`. */
export type SavedRowCategory =
  | "headers"
  | "heroes"
  | "content"
  | "data"
  | "conversion"
  | "footers";

/** Operational email stream determining deliverability and unsubscribe compliance. */
export type TemplateStream =
  | "transactional"
  | "lifecycle"
  | "editorial"
  | "marketing";

/** Design fidelity tier separating unopinionated monochrome skeletons from styled templates. */
export type TemplateTier = "wireframe" | "designed";

/** Industry or product verticals where a template is most relevant. */
export type TemplateVertical =
  | "general"
  | "saas"
  | "ecommerce"
  | "creator"
  | "events"
  | "b2b";

/** Visual and typographic aesthetic tone of a Starter email. */
export type TemplateTone =
  | "plain-letter"
  | "minimal"
  | "editorial"
  | "bold"
  | "tabular";

/** Descriptive metadata for a template or Saved Row category. */
export interface CategoryInfo<Id extends string = string> {
  readonly id: Id;
  readonly label: string;
  readonly description: string;
}

/** Lightweight metadata for a Starter email without its document payload. */
export interface StarterEmailMeta {
  readonly id: string;
  readonly exportName: string;
  readonly name: string;
  readonly description: string;
  readonly useCase: string;
  readonly category: StarterEmailCategory;
  readonly stream: TemplateStream;
  readonly tier: TemplateTier;
  readonly tone: TemplateTone;
  readonly verticals: readonly TemplateVertical[];
  readonly subject: string;
}

/** Lightweight metadata for a Saved Row without its row payload. */
export interface SavedRowMeta {
  readonly id: string;
  readonly exportName: string;
  readonly name: string;
  readonly description: string;
  readonly category: SavedRowCategory;
  readonly inheritsEmailStyle: boolean;
}

/**
 * A Starter email entry ready for `<mailquilt-editor>`'s `starterEmails` property,
 * directly assignable to `StarterEmail` from `@mailquilt/editor`.
 */
export interface TemplateStarterEmail extends StarterEmailMeta {
  readonly email: TemplateDocument;
}

/**
 * A Saved Row entry ready for `<mailquilt-editor>`'s `savedRows` property,
 * directly assignable to `SavedRow` from `@mailquilt/editor`.
 */
export interface TemplateSavedRow extends SavedRowMeta {
  readonly version: 7;
  readonly row: TemplateRow;
}

/**
 * A Merge Tag entry ready for `<mailquilt-editor>`'s `mergeTags` property and
 * `@mailquilt/renderer`'s `checkEmail()`.
 */
export interface TemplateMergeTag {
  readonly name: string;
  readonly label: string;
  readonly sample: string;
  readonly unsubscribe?: true;
}

/** Minimal structural document accepted by `applyBrandToDocument()` (both `TemplateDocument` and `@mailquilt/core`'s `BlocksDocument`). */
export interface BrandableDocument {
  readonly kind: "blocks";
  readonly version: number;
  readonly settings: {
    readonly backgroundColor: string;
    readonly fontFamily: string;
    readonly preheader?: string | undefined;
    readonly style?:
      | {
          readonly emailBackgroundColor?: string | undefined;
          readonly textColor?: string | undefined;
          readonly linkColor?: string | undefined;
          readonly buttonBackgroundColor?: string | undefined;
          readonly buttonBorderRadius?: number | undefined;
          readonly headingFontFamily?: string | undefined;
          readonly heading1FontSize?: number | undefined;
          readonly heading2FontSize?: number | undefined;
          readonly heading3FontSize?: number | undefined;
          readonly textFontSize?: number | undefined;
        }
      | undefined;
  };
  readonly rows: readonly {
    readonly id: string;
    readonly props: {
      readonly backgroundColor?: string | undefined;
    };
    readonly columns: readonly {
      readonly id: string;
      readonly width: number;
      readonly blocks: readonly {
        readonly id: string;
        readonly type: string;
        readonly props: unknown;
      }[];
    }[];
  }[];
}

/** Brand tokens accepted by `applyBrand()`, `applyBrandToDocument()`, and `applyBrandToRow()`. */
export interface BrandTokens {
  /** Primary brand accent color (`#rgb`, `#rrggbb`, or `rgb()`) for buttons and links. */
  readonly accentColor?: string | undefined;
  /** Optional button fill color (`#rgb`, `#rrggbb`, or `rgb()`). Overrides `accentColor` for buttons. */
  readonly buttonBackgroundColor?: string | undefined;
  /** Optional link and accent highlight color (`#rgb`, `#rrggbb`, `rgb()`, or `rgba()`). Overrides `accentColor` for links and accents. */
  readonly linkColor?: string | undefined;
  /** Primary body and heading text color (`#rgb`, `#rrggbb`, `rgb()`, or `rgba()`). */
  readonly textColor?: string | undefined;
  /** Outer workspace canvas background behind the email (`#rgb`, `#rrggbb`, `rgb()`, or `rgba()`). */
  readonly canvasBackgroundColor?: string | undefined;
  /** Inner paper background behind email Rows (`#rgb`, `#rrggbb`, `rgb()`, or `rgba()`). */
  readonly emailBackgroundColor?: string | undefined;
  /** Dark surface background used by dark hero, CTA, and dark footer bands. */
  readonly darkSurfaceColor?: string | undefined;
  /** Primary body font stack (for example `"Arial, Helvetica, sans-serif"`). */
  readonly fontFamily?: string | undefined;
  /** Optional heading font stack (for example `"Georgia, 'Times New Roman', serif"`). */
  readonly headingFontFamily?: string | undefined;
  /** Button corner radius in pixels (`0`–`100`). */
  readonly buttonBorderRadius?: number | undefined;
  /**
   * Optional static values for Merge Tags (for example `{ company_name: "Kestrel" }`).
   * Matching Merge Tags are baked into the returned document; omitted tags remain dynamic.
   */
  readonly values?: Readonly<Record<string, string>> | undefined;
}

/** Filter criteria accepted by `filterStarters()`. */
export interface StarterFilterCriteria {
  readonly category?: StarterEmailCategory | undefined;
  readonly stream?: TemplateStream | undefined;
  readonly tier?: TemplateTier | undefined;
  readonly tone?: TemplateTone | undefined;
  readonly vertical?: TemplateVertical | undefined;
  readonly query?: string | undefined;
}

/** Filter criteria accepted by `filterSavedRows()`. */
export interface SavedRowFilterCriteria {
  readonly category?: SavedRowCategory | undefined;
  readonly inheritsEmailStyle?: boolean | undefined;
  readonly query?: string | undefined;
}
