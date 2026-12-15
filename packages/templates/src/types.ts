/** Text or Block alignment. */
export type TemplateAlign = "left" | "center" | "right";

/** Border line styles supported by Format `v7` Boxes and Columns. */
export type TemplateBorderStyle = "solid" | "dashed" | "dotted";

/** Vertical alignment of a Column inside its Row. */
export type TemplateVerticalAlign = "top" | "middle" | "bottom";

/** Device visibility filter for a Row or Block. */
export type TemplateShowOn = "desktop" | "phone";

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
  phone?: TemplatePaddingProps & { fontSize?: number };
  showOn?: TemplateShowOn;
}

/** Heading Block props used by built-in templates. */
export interface TemplateHeadingBlockProps extends TemplateBoxProps {
  align?: TemplateAlign;
  color?: string;
  content: TemplateRichTextHeadingDocument;
  fontSize?: number;
  level: 1 | 2 | 3;
  phone?: TemplatePaddingProps & { fontSize?: number };
  showOn?: TemplateShowOn;
}

/** Button Block props used by built-in templates. */
export interface TemplateButtonBlockProps extends TemplateBoxProps {
  align?: TemplateAlign;
  backgroundColor?: string;
  color?: string;
  href?: string;
  label: string;
  phone?: TemplatePaddingProps & { fontSize?: number };
  showOn?: TemplateShowOn;
}

/** Image Block props used by built-in templates. */
export interface TemplateImageBlockProps extends TemplateBoxProps {
  alt?: string;
  decorative?: boolean;
  href?: string;
  phone?: TemplatePaddingProps & { width?: number };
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
  phone?: TemplatePaddingProps;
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
  phone?: TemplatePaddingProps;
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
  phone?: TemplatePaddingProps & { fontSize?: number };
  showOn?: TemplateShowOn;
}

/** Video Block props used by built-in templates. */
export interface TemplateVideoBlockProps extends TemplateBoxProps {
  alt?: string;
  color?: string;
  label?: string;
  phone?: TemplatePaddingProps;
  play?: "below" | "on" | "none";
  playThumbnail?: string;
  showOn?: TemplateShowOn;
  thumbnail?: string;
  url?: string;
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
  | { id: string; type: "video"; props: TemplateVideoBlockProps };

/** Settings on a Column, structurally assignable to `@mailquilt/core`'s `ColumnProps`. */
export interface TemplateColumnProps
  extends TemplatePaddingProps, TemplateBorderProps {
  backgroundColor?: string;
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
  phone?: TemplatePaddingProps;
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
  | "onboarding"
  | "product"
  | "editorial"
  | "transactional"
  | "engagement";

/** Category IDs for Saved Rows in `@mailquilt/templates`. */
export type SavedRowCategory = "header" | "hero" | "content" | "cta" | "footer";

/** Descriptive metadata for a template or Saved Row category. */
export interface CategoryInfo<Id extends string = string> {
  readonly id: Id;
  readonly label: string;
  readonly description: string;
}

/**
 * A Starter email entry ready for `<mailquilt-editor>`'s `starterEmails` property,
 * directly assignable to `StarterEmail` from `@mailquilt/editor`.
 */
export interface TemplateStarterEmail {
  readonly name: string;
  readonly description: string;
  readonly category: StarterEmailCategory;
  readonly email: TemplateDocument;
}

/**
 * A Saved Row entry ready for `<mailquilt-editor>`'s `savedRows` property,
 * directly assignable to `SavedRow` from `@mailquilt/editor`.
 */
export interface TemplateSavedRow {
  readonly name: string;
  readonly category: SavedRowCategory;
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
