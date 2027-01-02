import type {
  BrandableDocument,
  BrandTokens,
  TemplateBlock,
  TemplateButtonBlockProps,
  TemplateDocument,
  TemplateImageBlockProps,
  TemplateRichTextDocument,
  TemplateRichTextHeadingDocument,
  TemplateRichTextInline,
  TemplateRichTextMark,
  TemplateRichTextParagraph,
  TemplateRow,
  TemplateSavedRow,
  TemplateStarterEmail,
  TemplateVideoBlockProps,
} from "./types.js";

export type { BrandableDocument, BrandTokens } from "./types.js";

const HEX_6 = /^#(?<r>[0-9a-f]{2})(?<g>[0-9a-f]{2})(?<b>[0-9a-f]{2})$/iu;
const HEX_3 = /^#(?<r>[0-9a-f])(?<g>[0-9a-f])(?<b>[0-9a-f])$/iu;
const RGB_CHANNELS =
  /^rgb\(\s*(?<r>\d{1,3})\s*,\s*(?<g>\d{1,3})\s*,\s*(?<b>\d{1,3})\s*\)$/iu;
const RGBA_CHANNELS =
  /^rgba\(\s*(?<r>\d{1,3})\s*,\s*(?<g>\d{1,3})\s*,\s*(?<b>\d{1,3})\s*,\s*(?<a>\d(?:\.\d{1,3})?)\s*\)$/iu;
const SOLID_COLOR_RE =
  /^(?:#[\dA-Fa-f]{3}(?:[\dA-Fa-f]{3})?|[Rr][Gg][Bb]\(\d{1,3}, ?\d{1,3}, ?\d{1,3}\))$/u;
const COLOR_RE =
  /^(?:#[\dA-Fa-f]{3}(?:[\dA-Fa-f]{3})?|[Rr][Gg][Bb]\(\d{1,3}, ?\d{1,3}, ?\d{1,3}\)|[Rr][Gg][Bb][Aa]\(\d{1,3}, ?\d{1,3}, ?\d{1,3}, ?\d(?:\.\d{1,3})?\))$/u;
const caseInsensitiveWord = (word: string): string =>
  [...word]
    .map((ch) =>
      /[a-z]/iu.test(ch) ? `[${ch.toLowerCase()}${ch.toUpperCase()}]` : ch
    )
    .join("");
const RESERVED_FONT_KEYWORDS = [
  "revert-layer",
  "inherit",
  "initial",
  "unset",
  "revert",
  "default",
]
  .map(caseInsensitiveWord)
  .join("|");
const FONT_ENTRY = String.raw` *(?:'[ ,"-]*\w[\w ,"-]*'|"[ ,'-]*\w[\w ,'-]*"|(?!(?:${RESERVED_FONT_KEYWORDS})(?: *(?:,|$)))(?:[A-Za-z_]|-[A-Za-z_-])[\w-]*(?: +(?:[A-Za-z_]|-[A-Za-z_-])[\w-]*)*) *`;
const FONT_FAMILY_RE = new RegExp(`^${FONT_ENTRY}(?:,${FONT_ENTRY})*$`, "u");
const MERGE_TAG_RE = /\{\{\s*(?<name>[a-zA-Z0-9_.-]+)\s*\}\}/gu;
const PURE_MERGE_TAG_RE = /^\{\{\s*[a-zA-Z0-9_.-]+\s*\}\}$/u;
// oxlint-disable-next-line no-control-regex -- Reject ASCII control characters and whitespace inside URLs.
const CONTROL_OR_SPACE_RE = /[\s\u0000-\u001F\u007F]/u;

const WHITE_RGB: readonly [number, number, number] = [255, 255, 255];
const DEFAULT_TABLE_HEADER_BG = "#f4f5f7";

const rgbToHex = ([r, g, b]: readonly [number, number, number]): string =>
  `#${[r, g, b]
    .map((ch) =>
      Math.max(0, Math.min(255, Math.round(ch)))
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;

const parseRgbOrRgba = (
  trimmed: string,
  backdropRgb: readonly [number, number, number] = WHITE_RGB
): [number, number, number] | null => {
  const mRgb = RGB_CHANNELS.exec(trimmed)?.groups;
  if (mRgb?.r && mRgb.g && mRgb.b) {
    return [
      Math.min(255, Number(mRgb.r)),
      Math.min(255, Number(mRgb.g)),
      Math.min(255, Number(mRgb.b)),
    ];
  }
  const mRgba = RGBA_CHANNELS.exec(trimmed)?.groups;
  if (mRgba?.r && mRgba.g && mRgba.b && mRgba.a) {
    const r = Math.min(255, Number(mRgba.r));
    const g = Math.min(255, Number(mRgba.g));
    const b = Math.min(255, Number(mRgba.b));
    const a = Math.max(0, Math.min(1, Number(mRgba.a)));
    return [
      Math.round(r * a + backdropRgb[0] * (1 - a)),
      Math.round(g * a + backdropRgb[1] * (1 - a)),
      Math.round(b * a + backdropRgb[2] * (1 - a)),
    ];
  }
  return null;
};

const parseColorRgb = (
  color: string,
  backdropRgb: readonly [number, number, number] = WHITE_RGB
): [number, number, number] | null => {
  const trimmed = color.trim();
  const m6 = HEX_6.exec(trimmed)?.groups;
  if (m6?.r && m6.g && m6.b) {
    return [
      Number.parseInt(m6.r, 16),
      Number.parseInt(m6.g, 16),
      Number.parseInt(m6.b, 16),
    ];
  }
  const m3 = HEX_3.exec(trimmed)?.groups;
  if (m3?.r && m3.g && m3.b) {
    return [
      Number.parseInt(m3.r.repeat(2), 16),
      Number.parseInt(m3.g.repeat(2), 16),
      Number.parseInt(m3.b.repeat(2), 16),
    ];
  }
  return parseRgbOrRgba(trimmed, backdropRgb);
};

const compositeSurfaceRgb = (
  surface: string | undefined,
  backdropRgb: readonly [number, number, number]
): readonly [number, number, number] => {
  if (!surface) {
    return backdropRgb;
  }
  return parseColorRgb(surface, backdropRgb) ?? backdropRgb;
};

const linearize = (channel: number): number => {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const relativeLuminance = (
  color: string,
  backdropRgb: readonly [number, number, number] = WHITE_RGB
): number | null => {
  const rgb = parseColorRgb(color, backdropRgb);
  if (!rgb) {
    return null;
  }
  return (
    0.2126 * linearize(rgb[0]) +
    0.7152 * linearize(rgb[1]) +
    0.0722 * linearize(rgb[2])
  );
};

const contrastRatio = (l1: number, l2: number): number => {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
};

const hexContrast = (a: string, b: string): number | null => {
  const bgRgb = parseColorRgb(b);
  if (!bgRgb) {
    return null;
  }
  const la = relativeLuminance(a, bgRgb);
  const lb = relativeLuminance(b);
  if (la === null || lb === null) {
    return null;
  }
  return contrastRatio(la, lb);
};

/**
 * Returns `"#ffffff"` or `"#111113"` — whichever achieves higher WCAG contrast
 * against `backgroundHex` (3-/6-digit hex, `rgb(r, g, b)`, or `rgba(r, g, b, a)`).
 * Falls back to `"#ffffff"` for unrecognized color values.
 */
export const contrastTextColor = (backgroundHex: string): string => {
  const lum = relativeLuminance(backgroundHex);
  if (lum === null) {
    return "#ffffff";
  }
  const whiteRatio = contrastRatio(1, lum);
  const inkRatio = contrastRatio(lum, 0.0056);
  return whiteRatio >= inkRatio ? "#ffffff" : "#111113";
};

const sanitizeRadius = (radius: number | undefined): number | undefined =>
  radius !== undefined && Number.isFinite(radius)
    ? Math.max(0, Math.min(100, Math.round(radius)))
    : undefined;

const validSolidColor = (value: string | undefined): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return SOLID_COLOR_RE.test(trimmed) ? trimmed : undefined;
};

const validColor = (value: string | undefined): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return COLOR_RE.test(trimmed) ? trimmed : undefined;
};

const validFontFamily = (value: string | undefined): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return FONT_FAMILY_RE.test(trimmed) ? trimmed : undefined;
};

const sanitizeBrandTokens = (brand: BrandTokens): BrandTokens => ({
  accentColor: validSolidColor(brand.accentColor),
  buttonBackgroundColor: validSolidColor(brand.buttonBackgroundColor),
  buttonBorderRadius: sanitizeRadius(brand.buttonBorderRadius),
  canvasBackgroundColor: validColor(brand.canvasBackgroundColor),
  darkSurfaceColor: validColor(brand.darkSurfaceColor),
  emailBackgroundColor: validColor(brand.emailBackgroundColor),
  fontFamily: validFontFamily(brand.fontFamily),
  headingFontFamily: validFontFamily(brand.headingFontFamily),
  linkColor: validColor(brand.linkColor),
  textColor: validColor(brand.textColor),
  values: brand.values,
});

const isSafeSubstitutedUrl = (
  value: string,
  kind: "image" | "link"
): boolean => {
  const trimmed = value.trim();
  if (trimmed.length === 0 || CONTROL_OR_SPACE_RE.test(trimmed)) {
    return false;
  }
  if (PURE_MERGE_TAG_RE.test(trimmed)) {
    return true;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    return trimmed.length > (lower.startsWith("https://") ? 8 : 7);
  }
  if (kind === "link") {
    return lower.startsWith("mailto:") || lower.startsWith("tel:");
  }
  return false;
};

const replaceSafeUrl = (
  input: string,
  values: Readonly<Record<string, string>>,
  kind: "image" | "link"
): string => {
  const replaced = replaceTagsInString(input, values).trim();
  return isSafeSubstitutedUrl(replaced, kind) ? replaced : input;
};

const readableColorOn = (
  preferred: string | undefined,
  surface: string
): string => {
  if (preferred) {
    const ratio = hexContrast(preferred, surface);
    if (ratio === null || ratio >= 4.5) {
      return preferred;
    }
  }
  return contrastTextColor(surface);
};

/** Pure ES2023 deep clone for JSON-only Format v7 structures. */
const cloneValue = <T>(value: T): T => {
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item)) as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (entry !== undefined) {
        out[key] = cloneValue(entry);
      }
    }
    return out as T;
  }
  return value;
};

const isDarkHex = (hex: string | undefined): boolean => {
  if (!hex) {
    return false;
  }
  const lum = relativeLuminance(hex);
  return lum !== null && lum < 0.18;
};

const replaceTagsInString = (
  input: string,
  values: Readonly<Record<string, string>>
): string =>
  input.replaceAll(MERGE_TAG_RE, (match, name: string) =>
    Object.hasOwn(values, name) ? (values[name] as string) : match
  );

const replaceNonEmptyString = (
  input: string,
  values: Readonly<Record<string, string>>
): string => {
  const replaced = replaceTagsInString(input, values);
  return replaced.trim().length > 0 ? replaced : input;
};

const replaceMarks = (
  marks: readonly TemplateRichTextMark[] | undefined,
  values: Readonly<Record<string, string>>
): TemplateRichTextMark[] | undefined => {
  if (!marks) {
    return undefined;
  }
  return marks.map((mark) =>
    mark.type === "link"
      ? {
          attrs: { href: replaceSafeUrl(mark.attrs.href, values, "link") },
          type: "link",
        }
      : { ...mark }
  );
};

const replaceInlineNode = (
  node: TemplateRichTextInline,
  values: Readonly<Record<string, string>>
): TemplateRichTextInline | null => {
  const marks = replaceMarks(node.marks, values);
  if (node.type === "mergeTag" && Object.hasOwn(values, node.attrs.name)) {
    const replaced = values[node.attrs.name] as string;
    if (replaced.length === 0) {
      return null;
    }
    return marks === undefined
      ? { text: replaced, type: "text" }
      : { marks, text: replaced, type: "text" };
  }
  if (node.type === "text") {
    const text = replaceTagsInString(node.text, values);
    if (text.length === 0) {
      return null;
    }
    return marks === undefined
      ? { text, type: "text" }
      : { marks, text, type: "text" };
  }
  if (node.type === "mergeTag") {
    return marks === undefined
      ? { attrs: { ...node.attrs }, type: "mergeTag" }
      : { attrs: { ...node.attrs }, marks, type: "mergeTag" };
  }
  return marks === undefined
    ? { type: "hardBreak" }
    : { marks, type: "hardBreak" };
};

const replaceParagraph = (
  paragraph: TemplateRichTextParagraph,
  values: Readonly<Record<string, string>>
): TemplateRichTextParagraph => {
  if (paragraph.content === undefined) {
    return { type: "paragraph" };
  }
  const content: TemplateRichTextInline[] = [];
  for (const node of paragraph.content) {
    const next = replaceInlineNode(node, values);
    if (next !== null) {
      content.push(next);
    }
  }
  return content.length === 0
    ? { type: "paragraph" }
    : { content, type: "paragraph" };
};

const replaceRichTextDoc = (
  document: TemplateRichTextDocument,
  values: Readonly<Record<string, string>>
): TemplateRichTextDocument => ({
  content: document.content.map((node) =>
    node.type === "paragraph"
      ? replaceParagraph(node, values)
      : {
          content: node.content.map((item) => ({
            content: [replaceParagraph(item.content[0], values)],
            type: "listItem",
          })),
          type: node.type,
        }
  ),
  type: "doc",
});

const replaceHeadingDoc = (
  document: TemplateRichTextHeadingDocument,
  values: Readonly<Record<string, string>>
): TemplateRichTextHeadingDocument => ({
  content: document.content.map((para) => replaceParagraph(para, values)),
  type: "doc",
});

interface BlockBrandContext {
  readonly brand: BrandTokens;
  readonly inheritedTextColor: string;
  readonly mode: "document" | "row";
  readonly onDarkRow: boolean;
  readonly paperSwitchedToDark: boolean;
  readonly previousAccent?: string | undefined;
  readonly previousLinkColor?: string | undefined;
  readonly previousTextColor?: string | undefined;
  readonly radius: number | undefined;
  readonly surfaceBg: string;
  readonly surfaceRgb: readonly [number, number, number];
}

const matchesColor = (
  actual: string | undefined,
  expected: string | undefined
): boolean =>
  actual !== undefined &&
  expected !== undefined &&
  actual.toLowerCase() === expected.toLowerCase();

const resolveEffectiveSurface = (
  boxBackgroundColor: string | undefined,
  context: BlockBrandContext
): { hex: string; rgb: readonly [number, number, number] } => {
  if (!boxBackgroundColor) {
    return { hex: context.surfaceBg, rgb: context.surfaceRgb };
  }
  const rgb = compositeSurfaceRgb(boxBackgroundColor, context.surfaceRgb);
  return { hex: rgbToHex(rgb), rgb };
};

const brandTextColor = (
  currentColor: string | undefined,
  boxBackgroundColor: string | undefined,
  context: BlockBrandContext
): string | undefined => {
  const { hex: surface } = resolveEffectiveSurface(boxBackgroundColor, context);
  const surfaceChanged =
    context.paperSwitchedToDark ||
    context.brand.emailBackgroundColor !== undefined ||
    context.brand.darkSurfaceColor !== undefined ||
    context.brand.textColor !== undefined;

  if (currentColor === undefined) {
    if (surfaceChanged) {
      const inheritedRatio = hexContrast(context.inheritedTextColor, surface);
      if (inheritedRatio !== null && inheritedRatio < 4.5) {
        return contrastTextColor(surface);
      }
    }
    return undefined;
  }
  const linkColor = context.brand.linkColor ?? context.brand.accentColor;
  if (
    linkColor &&
    (matchesColor(currentColor, context.previousLinkColor) ||
      matchesColor(currentColor, context.previousAccent)) &&
    !matchesColor(currentColor, context.previousTextColor)
  ) {
    const linkRatio = hexContrast(linkColor, surface);
    if (linkRatio === null || linkRatio >= 4.5) {
      return linkColor;
    }
  }
  if (surfaceChanged) {
    const ratio = hexContrast(currentColor, surface);
    if (ratio !== null && ratio < 4.5) {
      return readableColorOn(context.inheritedTextColor, surface);
    }
  }
  return currentColor;
};

const brandButtonProps = (
  props: TemplateButtonBlockProps,
  { brand, mode, onDarkRow, previousAccent, radius }: BlockBrandContext
): TemplateButtonBlockProps => {
  const next = { ...props };
  if (brand.values) {
    next.label = replaceNonEmptyString(next.label, brand.values);
    if (next.href !== undefined) {
      next.href = replaceSafeUrl(next.href, brand.values, "link");
    }
  }
  if (
    radius !== undefined &&
    (mode === "row" || next.borderRadius !== undefined)
  ) {
    next.borderRadius = radius;
  }
  const buttonColor = brand.buttonBackgroundColor ?? brand.accentColor;
  if (!buttonColor || onDarkRow) {
    return next;
  }
  if (mode === "row") {
    if (next.backgroundColor === undefined) {
      next.backgroundColor = buttonColor;
      next.color = contrastTextColor(buttonColor);
    }
    return next;
  }
  if (
    next.backgroundColor !== undefined &&
    previousAccent !== undefined &&
    matchesColor(next.backgroundColor, previousAccent)
  ) {
    next.backgroundColor = buttonColor;
    next.color = contrastTextColor(buttonColor);
  } else if (next.backgroundColor === undefined) {
    next.color = contrastTextColor(buttonColor);
  }
  return next;
};

const brandImageProps = (
  props: TemplateImageBlockProps,
  values: Readonly<Record<string, string>> | undefined
): TemplateImageBlockProps => {
  const next = { ...props };
  if (!values) {
    return next;
  }
  if (next.src !== undefined) {
    next.src = replaceSafeUrl(next.src, values, "image");
  }
  if (next.href !== undefined) {
    next.href = replaceSafeUrl(next.href, values, "link");
  }
  if (next.alt !== undefined) {
    next.alt = replaceTagsInString(next.alt, values);
  }
  return next;
};

const brandVideoProps = (
  props: TemplateVideoBlockProps,
  context: BlockBrandContext
): TemplateVideoBlockProps => {
  const next = { ...props };
  if (context.brand.values) {
    if (next.url !== undefined) {
      next.url = replaceSafeUrl(next.url, context.brand.values, "link");
    }
    if (next.thumbnail !== undefined) {
      next.thumbnail = replaceSafeUrl(
        next.thumbnail,
        context.brand.values,
        "image"
      );
    }
    if (next.label !== undefined) {
      next.label = replaceNonEmptyString(next.label, context.brand.values);
    }
  }
  const linkColor = context.brand.linkColor ?? context.brand.accentColor;
  if (linkColor && next.color !== undefined) {
    const { hex: surface } = resolveEffectiveSurface(
      next.boxBackgroundColor,
      context
    );
    next.color = readableColorOn(linkColor, surface);
  }
  return next;
};

const brandMenuLinks = (
  links: readonly { label?: string; url?: string }[],
  values: Readonly<Record<string, string>> | undefined
) =>
  values
    ? links.map((item) => ({
        ...(item.label === undefined
          ? {}
          : { label: replaceNonEmptyString(item.label, values) }),
        ...(item.url === undefined
          ? {}
          : { url: replaceSafeUrl(item.url, values, "link") }),
      }))
    : [...links];

const brandSocialLinks = <T extends { url?: string }>(
  links: readonly T[],
  values: Readonly<Record<string, string>> | undefined
): T[] =>
  values
    ? links.map((item) => ({
        ...item,
        ...(item.url === undefined
          ? {}
          : { url: replaceSafeUrl(item.url, values, "link") }),
      }))
    : [...links];

const brandTableProps = (
  props: Extract<TemplateBlock, { type: "table" }>["props"],
  context: BlockBrandContext
): Extract<TemplateBlock, { type: "table" }>["props"] => {
  const nextProps = { ...props };
  const { values } = context.brand;
  if (values) {
    nextProps.rows = nextProps.rows.map((cells) =>
      cells.map((c) => ({
        ...c,
        text: replaceTagsInString(c.text, values),
      }))
    );
  }
  const { hex: surface, rgb: surfaceRgb } = resolveEffectiveSurface(
    nextProps.boxBackgroundColor,
    context
  );
  if (nextProps.striped && isDarkHex(surface)) {
    nextProps.striped = false;
  }
  const nextColor = brandTextColor(
    nextProps.color,
    nextProps.boxBackgroundColor,
    context
  );
  if (nextColor !== undefined) {
    nextProps.color = nextColor;
  }
  const surfaceChanged =
    context.paperSwitchedToDark ||
    context.brand.emailBackgroundColor !== undefined ||
    context.brand.darkSurfaceColor !== undefined ||
    context.brand.textColor !== undefined;
  if (surfaceChanged && nextProps.headerRow !== false) {
    const headerBg = rgbToHex(
      compositeSurfaceRgb(
        nextProps.headerBackgroundColor ?? DEFAULT_TABLE_HEADER_BG,
        surfaceRgb
      )
    );
    const effectiveHeaderColor =
      nextProps.headerTextColor ?? context.inheritedTextColor;
    const headerRatio = hexContrast(effectiveHeaderColor, headerBg);
    if (headerRatio !== null && headerRatio < 4.5) {
      nextProps.headerTextColor = contrastTextColor(headerBg);
    }
  }
  return nextProps;
};

const applyBrandToBlock = (
  block: TemplateBlock,
  context: BlockBrandContext
): TemplateBlock => {
  const { brand, previousAccent } = context;
  const { values } = brand;
  const linkColor = brand.linkColor ?? brand.accentColor;

  switch (block.type) {
    case "text": {
      const nextProps = { ...block.props };
      if (values) {
        nextProps.content = replaceRichTextDoc(nextProps.content, values);
      }
      const nextColor = brandTextColor(
        nextProps.color,
        nextProps.boxBackgroundColor,
        context
      );
      if (nextColor !== undefined) {
        nextProps.color = nextColor;
      }
      return { ...block, props: nextProps };
    }
    case "heading": {
      const nextProps = { ...block.props };
      if (values) {
        nextProps.content = replaceHeadingDoc(nextProps.content, values);
      }
      const nextColor = brandTextColor(
        nextProps.color,
        nextProps.boxBackgroundColor,
        context
      );
      if (nextColor !== undefined) {
        nextProps.color = nextColor;
      }
      return { ...block, props: nextProps };
    }
    case "button": {
      return { ...block, props: brandButtonProps(block.props, context) };
    }
    case "divider": {
      const nextProps = { ...block.props };
      if (
        linkColor &&
        (matchesColor(nextProps.color, context.previousLinkColor) ||
          matchesColor(nextProps.color, previousAccent))
      ) {
        nextProps.color = linkColor;
      }
      return { ...block, props: nextProps };
    }
    case "menu": {
      const nextProps = {
        ...block.props,
        links: brandMenuLinks(block.props.links, values),
      };
      const nextColor = brandTextColor(
        nextProps.color,
        nextProps.boxBackgroundColor,
        context
      );
      if (nextColor !== undefined) {
        nextProps.color = nextColor;
      }
      return { ...block, props: nextProps };
    }
    case "social": {
      return {
        ...block,
        props: {
          ...block.props,
          links: brandSocialLinks(block.props.links, values),
        },
      };
    }
    case "image": {
      return { ...block, props: brandImageProps(block.props, values) };
    }
    case "video": {
      return { ...block, props: brandVideoProps(block.props, context) };
    }
    case "table": {
      return { ...block, props: brandTableProps(block.props, context) };
    }
    default: {
      return block;
    }
  }
};

interface RowHydrationOptions {
  readonly inheritedTextColor: string;
  readonly mode: "document" | "row";
  readonly paperBg: string;
  readonly previousAccent?: string | undefined;
  readonly previousLinkColor?: string | undefined;
  readonly previousTextColor?: string | undefined;
}

const hydrateRowInternal = (
  sourceRow: TemplateRow,
  brand: BrandTokens,
  options: RowHydrationOptions
): TemplateRow => {
  const cloned = cloneValue(sourceRow);
  const wasDark = isDarkHex(cloned.props.backgroundColor);
  let paperSwitchedToDark = false;

  const bgLower = cloned.props.backgroundColor?.toLowerCase();
  const isDefaultPaper =
    bgLower === undefined || bgLower === "#ffffff" || bgLower === "#fff";

  if (wasDark && brand.darkSurfaceColor) {
    cloned.props.backgroundColor = brand.darkSurfaceColor;
  } else if (!wasDark && brand.emailBackgroundColor && isDefaultPaper) {
    if (bgLower === "#ffffff" || bgLower === "#fff") {
      cloned.props.backgroundColor = brand.emailBackgroundColor;
    }
    paperSwitchedToDark = isDarkHex(brand.emailBackgroundColor);
  }

  const paperRgb = compositeSurfaceRgb(options.paperBg, WHITE_RGB);
  const rowSurfaceRgb = compositeSurfaceRgb(
    cloned.props.backgroundColor,
    paperRgb
  );
  const radius = sanitizeRadius(brand.buttonBorderRadius);

  cloned.columns = cloned.columns.map((column) => {
    const columnSurfaceRgb = compositeSurfaceRgb(
      column.props.backgroundColor,
      rowSurfaceRgb
    );
    return {
      ...column,
      blocks: column.blocks.map((block) =>
        applyBrandToBlock(block, {
          brand,
          inheritedTextColor: options.inheritedTextColor,
          mode: options.mode,
          onDarkRow: wasDark,
          paperSwitchedToDark:
            paperSwitchedToDark && column.props.backgroundColor === undefined,
          previousAccent: options.previousAccent,
          previousLinkColor: options.previousLinkColor,
          previousTextColor: options.previousTextColor,
          radius,
          surfaceBg: rgbToHex(columnSurfaceRgb),
          surfaceRgb: columnSurfaceRgb,
        })
      ),
    };
  });
  return cloned;
};

const resolveBrandedLinkColor = (
  currentLinkColor: string | undefined,
  linkColor: string | undefined,
  textColor: string | undefined,
  paperBg: string,
  emailBackgroundChanged: boolean
): string | undefined => {
  if (linkColor) {
    return readableColorOn(linkColor, paperBg) === linkColor
      ? linkColor
      : readableColorOn(textColor, paperBg);
  }
  if (emailBackgroundChanged && currentLinkColor) {
    const linkRatio = hexContrast(currentLinkColor, paperBg);
    if (linkRatio !== null && linkRatio < 4.5) {
      return readableColorOn(textColor, paperBg);
    }
  }
  return currentLinkColor;
};

const buildBrandedStyle = (
  currentStyle: TemplateDocument["settings"]["style"],
  brand: BrandTokens
) => {
  const nextStyle = { ...currentStyle };
  if (brand.emailBackgroundColor) {
    nextStyle.emailBackgroundColor = brand.emailBackgroundColor;
  }
  if (brand.textColor) {
    nextStyle.textColor = brand.textColor;
  }

  const paperBg = nextStyle.emailBackgroundColor ?? "#ffffff";
  if (brand.emailBackgroundColor && !brand.textColor) {
    const currentText = nextStyle.textColor ?? "#1a1a1a";
    const textRatio = hexContrast(currentText, paperBg);
    if (textRatio !== null && textRatio < 4.5) {
      nextStyle.textColor = contrastTextColor(paperBg);
    }
  }
  const inheritedTextColor = nextStyle.textColor ?? "#1a1a1a";

  const buttonColor = brand.buttonBackgroundColor ?? brand.accentColor;
  if (buttonColor) {
    nextStyle.buttonBackgroundColor = buttonColor;
  }

  const nextLinkColor = resolveBrandedLinkColor(
    nextStyle.linkColor,
    brand.linkColor ?? brand.accentColor,
    nextStyle.textColor,
    paperBg,
    brand.emailBackgroundColor !== undefined
  );
  if (nextLinkColor !== undefined) {
    nextStyle.linkColor = nextLinkColor;
  }

  if (brand.headingFontFamily) {
    nextStyle.headingFontFamily = brand.headingFontFamily;
  }
  const radius = sanitizeRadius(brand.buttonBorderRadius);
  if (radius !== undefined) {
    nextStyle.buttonBorderRadius = radius;
  }
  return { inheritedTextColor, nextStyle, paperBg };
};

/**
 * Returns a fresh branded copy of a Format `v7` `TemplateDocument` or
 * `@mailquilt/core` `BlocksDocument` without mutating the original. Updates
 * `settings.style` tokens, dark surface bands, contrast-safe button and link
 * colors, and optional static Merge Tag values.
 */
export const applyBrandToDocument = <T extends BrandableDocument>(
  document: T,
  brand: BrandTokens
): T => {
  const cleanBrand = sanitizeBrandTokens(brand);
  const { rows: sourceRows, ...restDocument } =
    document as unknown as TemplateDocument;
  const cloned = {
    ...cloneValue(restDocument),
    rows: [] as TemplateRow[],
  } as TemplateDocument;
  const previousAccent =
    cloned.settings.style?.buttonBackgroundColor ??
    cloned.settings.style?.linkColor;
  const previousLinkColor = cloned.settings.style?.linkColor;
  const previousTextColor = cloned.settings.style?.textColor;

  if (cleanBrand.canvasBackgroundColor) {
    cloned.settings.backgroundColor = cleanBrand.canvasBackgroundColor;
  }
  if (cleanBrand.fontFamily) {
    cloned.settings.fontFamily = cleanBrand.fontFamily;
  }
  if (cleanBrand.values && cloned.settings.preheader) {
    cloned.settings.preheader = replaceTagsInString(
      cloned.settings.preheader,
      cleanBrand.values
    );
  }

  const { inheritedTextColor, nextStyle, paperBg } = buildBrandedStyle(
    cloned.settings.style,
    cleanBrand
  );
  cloned.settings.style = nextStyle;

  cloned.rows = sourceRows.map((r) =>
    hydrateRowInternal(r, cleanBrand, {
      inheritedTextColor,
      mode: "document",
      paperBg,
      previousAccent,
      previousLinkColor,
      previousTextColor,
    })
  );
  return cloned as unknown as T;
};

/**
 * Returns a fresh branded copy of a `TemplateStarterEmail`, ready to pass
 * directly to `<mailquilt-editor>`'s `starterEmails` property.
 */
export const applyBrand = (
  starter: TemplateStarterEmail,
  brand: BrandTokens
): TemplateStarterEmail => ({
  ...starter,
  email: applyBrandToDocument(starter.email, brand),
  subject: brand.values
    ? replaceTagsInString(starter.subject, brand.values)
    : starter.subject,
  verticals: [...starter.verticals],
});

/**
 * Returns a fresh branded copy of a `TemplateSavedRow`, ready to pass directly
 * to `<mailquilt-editor>`'s `savedRows` property.
 */
export const applyBrandToRow = (
  savedRow: TemplateSavedRow,
  brand: BrandTokens
): TemplateSavedRow => {
  const cleanBrand = sanitizeBrandTokens(brand);
  const bakesButtonStyle = Boolean(
    cleanBrand.buttonBackgroundColor ||
    cleanBrand.accentColor ||
    cleanBrand.buttonBorderRadius !== undefined
  );
  const paperBg = cleanBrand.emailBackgroundColor ?? "#ffffff";
  const inheritedTextColor =
    cleanBrand.textColor ??
    (cleanBrand.emailBackgroundColor
      ? readableColorOn("#1a1a1a", paperBg)
      : "#1a1a1a");
  return {
    ...savedRow,
    inheritsEmailStyle: bakesButtonStyle ? false : savedRow.inheritsEmailStyle,
    row: hydrateRowInternal(savedRow.row, cleanBrand, {
      inheritedTextColor,
      mode: "row",
      paperBg,
    }),
  };
};
