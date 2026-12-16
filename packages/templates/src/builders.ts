import type {
  TemplateBlock,
  TemplateButtonBlockProps,
  TemplateColumn,
  TemplateColumnProps,
  TemplateDividerBlockProps,
  TemplateDocument,
  TemplateEmailSettings,
  TemplateHeadingBlockProps,
  TemplateImageBlockProps,
  TemplateMenuBlockProps,
  TemplateMenuLink,
  TemplateRichTextDocument,
  TemplateRichTextHardBreak,
  TemplateRichTextHeadingDocument,
  TemplateRichTextInline,
  TemplateRichTextList,
  TemplateRichTextMark,
  TemplateRichTextMergeTag,
  TemplateRichTextParagraph,
  TemplateRichTextText,
  TemplateRow,
  TemplateRowProps,
  TemplateSavedRow,
  TemplateSocialBlockProps,
  TemplateSocialLink,
  TemplateSpacerBlockProps,
  TemplateStarterEmail,
  TemplateTableBlockProps,
  TemplateTableCell,
  TemplateTextBlockProps,
  TemplateVideoBlockProps,
} from "./types.js";

export const FONT_SANS = "Arial, Helvetica, sans-serif";
export const FONT_SERIF = "Georgia, 'Times New Roman', serif";
export const FONT_MONO = "'Courier New', Courier, monospace";
export const FONT_TAHOMA = "Tahoma, Verdana, sans-serif";
export const FONT_VERDANA = "Verdana, Geneva, sans-serif";

/** CSS-shorthand padding helper (`pad(all)`, `pad(y, x)`, `pad(t, x, b)`, `pad(t, r, b, l)`). */
export const pad = (
  top: number,
  right = top,
  bottom = top,
  left = right
): {
  paddingBottom: number;
  paddingLeft: number;
  paddingRight: number;
  paddingTop: number;
} => ({
  paddingBottom: bottom,
  paddingLeft: left,
  paddingRight: right,
  paddingTop: top,
});

/** Symmetric horizontal padding helper (`paddingLeft` and `paddingRight`). */
export const padX = (
  x: number
): { paddingLeft: number; paddingRight: number } => ({
  paddingLeft: x,
  paddingRight: x,
});

/** Symmetric vertical padding helper (`paddingTop` and `paddingBottom`). */
export const padY = (
  y: number
): { paddingTop: number; paddingBottom: number } => ({
  paddingBottom: y,
  paddingTop: y,
});

type InlineInput = string | TemplateRichTextInline;

const toInline = (item: InlineInput): TemplateRichTextInline =>
  typeof item === "string" ? { text: item, type: "text" } : item;

export const textRun = (
  text: string,
  marks?: TemplateRichTextMark[]
): TemplateRichTextText =>
  marks === undefined ? { text, type: "text" } : { marks, text, type: "text" };

export const bold = (text: string): TemplateRichTextText =>
  textRun(text, [{ type: "bold" }]);

export const italic = (text: string): TemplateRichTextText =>
  textRun(text, [{ type: "italic" }]);

export const linkText = (
  text: string,
  href: string,
  extraMarks: readonly Exclude<TemplateRichTextMark, { type: "link" }>[] = []
): TemplateRichTextText => ({
  marks: [...extraMarks, { attrs: { href }, type: "link" }],
  text,
  type: "text",
});

export const tag = (
  name: string,
  marks?: TemplateRichTextMark[]
): TemplateRichTextMergeTag =>
  marks === undefined
    ? { attrs: { name }, type: "mergeTag" }
    : { attrs: { name }, marks, type: "mergeTag" };

export const tagLink = (
  name: string,
  href: string,
  extraMarks: readonly Exclude<TemplateRichTextMark, { type: "link" }>[] = []
): TemplateRichTextMergeTag => ({
  attrs: { name },
  marks: [...extraMarks, { attrs: { href }, type: "link" }],
  type: "mergeTag",
});

export const br = (): TemplateRichTextHardBreak => ({ type: "hardBreak" });

export const p = (...items: InlineInput[]): TemplateRichTextParagraph =>
  items.length === 0
    ? { type: "paragraph" }
    : { content: items.map(toInline), type: "paragraph" };

export const ul = (
  ...items: TemplateRichTextParagraph[]
): TemplateRichTextList => ({
  content: items.map((paragraph) => ({
    content: [paragraph],
    type: "listItem",
  })),
  type: "bulletList",
});

export const ol = (
  ...items: TemplateRichTextParagraph[]
): TemplateRichTextList => ({
  content: items.map((paragraph) => ({
    content: [paragraph],
    type: "listItem",
  })),
  type: "orderedList",
});

export const doc = (
  ...content: (TemplateRichTextParagraph | TemplateRichTextList)[]
): TemplateRichTextDocument => ({
  content,
  type: "doc",
});

export const headingDoc = (
  ...content: TemplateRichTextParagraph[]
): TemplateRichTextHeadingDocument => ({
  content,
  type: "doc",
});

export const headingBlock = (
  id: string,
  level: 1 | 2 | 3,
  content: TemplateRichTextHeadingDocument,
  props: Omit<TemplateHeadingBlockProps, "content" | "level"> = {}
): TemplateBlock => ({
  id,
  props: { ...props, content, level },
  type: "heading",
});

export const textBlock = (
  id: string,
  content: TemplateRichTextDocument,
  props: Omit<TemplateTextBlockProps, "content"> = {}
): TemplateBlock => ({
  id,
  props: { ...props, content },
  type: "text",
});

export const buttonBlock = (
  id: string,
  label: string,
  href: string,
  props: Omit<TemplateButtonBlockProps, "href" | "label"> = {}
): TemplateBlock => ({
  id,
  props: { ...props, href, label },
  type: "button",
});

export const dividerBlock = (
  id: string,
  props: TemplateDividerBlockProps = {}
): TemplateBlock => ({
  id,
  props,
  type: "divider",
});

export const spacerBlock = (
  id: string,
  props: TemplateSpacerBlockProps = {}
): TemplateBlock => ({
  id,
  props,
  type: "spacer",
});

export const imageBlock = (
  id: string,
  props: TemplateImageBlockProps
): TemplateBlock => ({
  id,
  props,
  type: "image",
});

export const menuBlock = (
  id: string,
  links: TemplateMenuLink[],
  props: Omit<TemplateMenuBlockProps, "links"> = {}
): TemplateBlock => ({
  id,
  props: { ...props, links },
  type: "menu",
});

export const socialBlock = (
  id: string,
  links: TemplateSocialLink[],
  props: Omit<TemplateSocialBlockProps, "links"> = {}
): TemplateBlock => ({
  id,
  props: { ...props, links },
  type: "social",
});

export const videoBlock = (
  id: string,
  props: TemplateVideoBlockProps
): TemplateBlock => ({
  id,
  props,
  type: "video",
});

export const tableBlock = (
  id: string,
  rows: TemplateTableCell[][],
  props: Omit<TemplateTableBlockProps, "rows"> = {}
): TemplateBlock => ({
  id,
  props: { ...props, rows },
  type: "table",
});

export const cell = (
  text: string,
  align?: TemplateTableCell["align"]
): TemplateTableCell => (align === undefined ? { text } : { align, text });

export const col = (
  id: string,
  width: number,
  blocks: TemplateBlock[],
  props: TemplateColumnProps = {}
): TemplateColumn => ({
  blocks,
  id,
  props,
  width,
});

export const row = (
  id: string,
  columns: TemplateColumn[],
  props: TemplateRowProps = {}
): TemplateRow => ({
  columns,
  id,
  props,
});

export const singleColRow = (
  id: string,
  columnId: string,
  blocks: TemplateBlock[],
  rowProps: TemplateRowProps = {},
  columnProps: TemplateColumnProps = {}
): TemplateRow => row(id, [col(columnId, 100, blocks, columnProps)], rowProps);

export const emailDoc = (
  settings: TemplateEmailSettings,
  rows: TemplateRow[]
): TemplateDocument => ({
  kind: "blocks",
  rows,
  settings,
  version: 7,
});

const deepFreeze = <T>(value: T): T => {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) {
    return value;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      deepFreeze(item);
    }
  } else {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      deepFreeze(entry);
    }
  }
  return Object.freeze(value);
};

export const defineSavedRow = (
  meta: Omit<TemplateSavedRow, "row" | "version">,
  build: () => TemplateRow
): TemplateSavedRow =>
  deepFreeze({
    ...meta,
    row: build(),
    version: 7,
  });

export const defineStarterEmail = (
  meta: Omit<TemplateStarterEmail, "email">,
  build: () => TemplateDocument
): TemplateStarterEmail =>
  deepFreeze({
    ...meta,
    email: build(),
  });
