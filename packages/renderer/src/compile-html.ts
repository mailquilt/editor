import { BUILTIN_CUSTOM_BLOCKS, sanitizeEmailHtml } from "@mailquilt/core";
import type {
  BackgroundImage,
  Block,
  BlocksDocument,
  Column,
  CustomBlockDefinition,
  EmailSettings,
  EmailStyle,
  MergeTagSyntax,
  Row,
  TestPersona,
} from "@mailquilt/core";
import {
  BACKGROUND_IMAGE_DEFAULTS,
  blockBoxStyles,
  blockStyles,
  BUTTON_CORNERS,
  columnStyles,
  EMAIL_LOOK,
  fontFamilyNames,
  linkColor,
  menuLinks,
  onPhone,
  playMarkColor,
  resolveCustomBlockMap,
  rowStyles,
  sameFontName,
  SOCIAL_NETWORKS,
  socialIcons,
  TABLE_LOOK,
  videoAlt,
  videoLabel,
  videoShown,
} from "@mailquilt/core/internal";
import type { BlockProps } from "@mailquilt/core/internal";

import { over, solidBackground, WHITE } from "./color.js";
import type { Rgba } from "./color.js";
import {
  formatConditionWrapper,
  formatLoopWrapper,
  prepareDynamicDocument,
  rewriteMergeTagsInString,
} from "./dynamic-render.js";
import type { DynamicWrapperPair } from "./dynamic-render.js";
import { escapeAttribute, escapeText } from "./escape.js";
import { socialIconUrl } from "./social-icons.js";
import {
  compileHeadingHtml,
  compileRichTextHtml,
  listIndent,
  plainTextToHtml,
} from "./text-to-html.js";
import type { TextCss } from "./text-to-html.js";

// Direct email-client HTML compiler: emits the table, Outlook MSO conditional,
// VML background, and responsive CSS markup directly from a validated
// `BlocksDocument` without an intermediate MJML/DOM pass.

/** Marks a Column that shares its Row, for phone stacking media queries (ADR 0005). */
const SHARED_COLUMN = "mq-column";

/** Invisible preview padding appended after preheader text to push body text out of inbox snippets. */
const PREHEADER_PADDING = "&#847;&zwnj;&nbsp;".repeat(40);

/** Marks a Column holding a Block with rounded corners. */
const ROUNDED_COLUMN = "mq-round";

/** Marks a Column with a background image. */
const COLUMN_BG = "mq-col-bg";

/** Marks a Block whose Box has a border or rounded corners. */
const BOXED_BLOCK = "mq-box";

/** Marks a Video Block with a play bar row under its thumbnail. */
const VIDEO_LINE = "mq-video";

/** Hides a Row or Block below the phone width. */
const HIDDEN_ON_PHONES = "mq-hide-phone";

/** Shows a Row or Block only below the phone width. */
const SHOWN_ON_PHONES = "mq-show-phone";
const SHOWN_ON_PHONES_BLOCK = "mq-show-phone-block";

/** Prefix for numbered Phone override classes. */
const PHONE_VALUES = "mq-phone-";

/** How the email is rendered, apart from the email itself. */
export interface RenderEmailOptions {
  /**
   * The URL of a folder holding the Social Block's icons, copied from this
   * package's `icons`, in place of jsDelivr.
   */
  socialIconsUrl?: string | undefined;
  /**
   * Custom Block definitions used to render `custom` Blocks. Built-in Custom
   * Blocks (such as `countdown`) are included automatically unless overridden.
   */
  customBlocks?: readonly CustomBlockDefinition[] | undefined;
  /** Optional translation locale key (e.g. `"ar"`, `"fr"`) resolved from `document.translations`. */
  locale?: string | undefined;
  /** Optional ESP syntax for Merge Tags, Display Conditions, and Loops. Overrides `settings.mergeTagSyntax`. */
  mergeTagSyntax?: MergeTagSyntax | undefined;
  /** Optional Test Persona used to evaluate Conditions, expand Loops, and fill Merge Tags. */
  persona?: TestPersona | undefined;
  /**
   * Optional sample values for Merge Tags, keyed by tag name. Any `{{name}}`
   * present in `sampleValues` is substituted (safely escaped) when `persona`
   * is not set; unknown tags remain untouched.
   */
  sampleValues?: Readonly<Record<string, string>> | undefined;
}

/** Options for interactive editor preview rendering via `renderPreview()`. */
export interface RenderPreviewOptions extends RenderEmailOptions {
  /** Target preview device passed to Custom Block `renderCanvas()`. Defaults to `"desktop"`. */
  device?: "desktop" | "phone" | undefined;
  /** Emits `data-mq-row-id`, `data-mq-column-id`, `data-mq-block-id`, and `data-mq-block-type` attributes. Defaults to `true`. */
  editorIds?: boolean | undefined;
  /**
   * Returns a scoped `<style>...<div data-mq-preview-root="true">...</div>`
   * fragment (without `<!doctype html>`, `<html>`, `<head>`, or `<body>`) for
   * direct Shadow DOM or container mounting without an `<iframe>`. Defaults to `false`.
   */
  fragment?: boolean | undefined;
  /** Includes Outlook MSO conditional markup and VML backgrounds. Defaults to `false` in preview mode for cleaner browser DOM. */
  includeOutlookVml?: boolean | undefined;
  /** Renders clickable placeholders for empty canvas, empty Columns, empty Image/Social/Video/Menu Blocks, and unregistered Custom Blocks. Defaults to `true`. */
  placeholders?: boolean | undefined;
}

interface PreviewConfig {
  readonly device: "desktop" | "phone";
  readonly editorIds: boolean;
  readonly fragment: boolean;
  readonly includeOutlookVml: boolean;
  readonly placeholders: boolean;
}

interface CompileContext {
  columnWidths: Set<string>;
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>;
  emitDynamic: boolean;
  fontFamily: string;
  hasHeading: boolean;
  hasHiddenOnPhone: boolean;
  hasImage: boolean;
  hasPhoneOnlyBlock: boolean;
  hasPhoneOnlyRow: boolean;
  headingFontFamily: string;
  isRtl: boolean;
  mergeTagSyntax: MergeTagSyntax;
  page: Rgba;
  phoneRules: string[];
  preview?: PreviewConfig | undefined;
  sampleValues: Readonly<Record<string, string>> | undefined;
  sectionDefaultBg: string | undefined;
  settings: EmailSettings;
  socialIconsUrl: string | undefined;
  style: EmailStyle;
}

interface BlockRenderContext {
  colInnerWidth: number;
  inOutlook: boolean;
  rowHiddenOnPhone: boolean;
}

const PADDING = [
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
] as const;

const ROW_PADDING_ORDER = [
  "padding-bottom",
  "padding-left",
  "padding-right",
  "padding-top",
] as const;

const SHORT_HEX = /^#(?<r>[\da-f])(?<g>[\da-f])(?<b>[\da-f])$/iu;

/** Expands 3-digit `#rgb` hex colors to 6-digit `#rrggbb` for legacy email clients. */
const expandShortHex = (color: string) =>
  color.replace(SHORT_HEX, "#$<r>$<r>$<g>$<g>$<b>$<b>");

/** Escapes a URL for safe single-quoted CSS `url('...')` inside a double-quoted `style` attribute. */
const escapeCssSingleUrl = (url: string) =>
  escapeAttribute(
    url
      .replaceAll("\\", "\\\\")
      .replaceAll("'", "\\'")
      .replaceAll(")", "\\)")
      .replaceAll("\n", "\\a ")
      .replaceAll("\r", "\\d ")
      .replaceAll("\f", "\\c ")
  );

const widthClassName = (width: string) =>
  `mj-column-per-${width.replace(".", "-")}`;

const joinClasses = (...classes: (string | false | undefined)[]) =>
  classes.filter((name): name is string => Boolean(name));

const outlookClasses = (classes: readonly string[]) =>
  classes.map((name) => `${name}-outlook`).join(" ");

const wrapDynamic = (html: string, pair: DynamicWrapperPair | undefined) =>
  pair ? `${pair.open}${html}${pair.close}` : html;

const changedOnPhone = (
  desktop: Record<string, string>,
  phone: Record<string, string>,
  properties: readonly string[]
) =>
  properties
    .filter((property) => phone[property] !== desktop[property])
    .flatMap((property) =>
      phone[property] === undefined
        ? []
        : [`${property}:${phone[property]} !important;`]
    )
    .join("");

const phoneClass = (
  context: CompileContext,
  rules: (selector: string) => readonly string[]
) => {
  const name = `${PHONE_VALUES}${context.phoneRules.length + 1}`;
  const made = rules(`.${name}`);
  if (made.length === 0) {
    return;
  }
  context.phoneRules.push(made.join(" "));
  return name;
};

const ownPadding = ({ props, type }: Pick<Block, "props" | "type">) => {
  if (type === "social") {
    return socialIcons(props as BlockProps["social"]).blockPadding;
  }
  return type === "menu"
    ? menuLinks(props as BlockProps["menu"]).blockPadding
    : undefined;
};

const rule = (selector: string, declarations: string) =>
  declarations ? [`${selector} { ${declarations} }`] : [];

const phoneAlignRules = (
  block: Block,
  selector: string,
  desktopLook: Record<string, string>,
  phoneLook: Record<string, string>,
  isRtl: boolean
): string[] => {
  const effectiveDesktop = withRtlDefaultAlign(block, desktopLook, isRtl);
  const effectivePhone = withRtlDefaultAlign(onPhone(block), phoneLook, isRtl);
  const desktopAlign =
    effectiveDesktop["text-align"] ??
    (block.type === "image" ? "center" : undefined);
  const phoneAlign =
    effectivePhone["text-align"] ??
    (block.type === "image" ? "center" : undefined);
  if (phoneAlign === undefined || phoneAlign === desktopAlign) {
    return [];
  }
  switch (block.type) {
    case "text":
    case "menu": {
      return [
        `${selector}, ${selector} > div { text-align:${phoneAlign} !important; }`,
      ];
    }
    case "heading": {
      return [
        `${selector}, ${selector} > div, ${selector} h${block.props.level} { text-align:${phoneAlign} !important; }`,
      ];
    }
    case "button":
    case "image": {
      let tableMargin =
        "margin-left:0 !important;margin-right:auto !important;";
      if (phoneAlign === "center") {
        tableMargin =
          "margin-left:auto !important;margin-right:auto !important;";
      } else if (phoneAlign === "right") {
        tableMargin = "margin-left:auto !important;margin-right:0 !important;";
      }
      return [
        `${selector} { text-align:${phoneAlign} !important; }`,
        `${selector} > table { ${tableMargin} }`,
      ];
    }
    case "social": {
      return [`${selector} { text-align:${phoneAlign} !important; }`];
    }
    default: {
      return [];
    }
  }
};

const blockPhoneRules = (block: Block, style: EmailStyle, isRtl: boolean) => {
  const phone = onPhone(block);
  return (selector: string) => {
    const own = ownPadding(block);
    const padding =
      own === undefined
        ? changedOnPhone(blockBoxStyles(block), blockBoxStyles(phone), PADDING)
        : changedOnPhone(
            { padding: own },
            { padding: ownPadding(phone) as string },
            ["padding"]
          );
    const desktopLook = blockStyles(block, style);
    const phoneLook = blockStyles(phone, style);
    const { width } = phone.props as { width?: number };
    const fontDeclarations = changedOnPhone(desktopLook, phoneLook, [
      "font-size",
      "line-height",
    ]);
    let fontRules: string[];
    if (block.type !== "video") {
      fontRules = rule(`${selector} *`, fontDeclarations);
    } else if (videoShown(block.props)?.line) {
      fontRules = rule(`${selector} a`, fontDeclarations);
    } else {
      fontRules = [];
    }
    return [
      ...rule(selector, padding),
      ...fontRules,
      ...phoneAlignRules(block, selector, desktopLook, phoneLook, isRtl),
      ...(block.type === "text" &&
      block.props.content.content.some(({ type }) => type !== "paragraph")
        ? (() => {
            const marginProp = isRtl ? "margin-right" : "margin-left";
            return rule(
              `${selector} ul, ${selector} ol`,
              changedOnPhone(
                {
                  [marginProp]: `${listIndent(desktopLook["font-size"] as string)}px`,
                },
                {
                  [marginProp]: `${listIndent(phoneLook["font-size"] as string)}px`,
                },
                [marginProp]
              )
            );
          })()
        : []),
      ...(block.type === "spacer" &&
      phoneLook.height !== undefined &&
      phoneLook.height !== desktopLook.height
        ? [
            `${selector} > div { height:${phoneLook.height} !important;line-height:${phoneLook.height} !important; }`,
          ]
        : []),
      ...(block.type === "image" &&
      width !== undefined &&
      width !== block.props.width
        ? [
            `${selector} table { width:100% !important; max-width:${width}px !important; }`,
            `${selector} td { width:auto !important; }`,
          ]
        : []),
    ];
  };
};

const boxPhoneRules =
  (desktop: Record<string, string>, phone: Record<string, string>) =>
  (selector: string) =>
    rule(
      `${selector} > table > tbody > tr > td`,
      changedOnPhone(desktop, phone, PADDING)
    );

const withoutBackgroundImageCss = ({
  "background-image": _image,
  "background-position": _position,
  "background-repeat": _repeat,
  "background-size": _size,
  ...rest
}: Record<string, string>) => rest;

const serializePaddings = (
  styles: Record<string, string>,
  order: readonly string[] = PADDING
) =>
  order
    .flatMap((side) =>
      styles[side] === undefined
        ? []
        : [`${side}:${escapeAttribute(styles[side])};`]
    )
    .join("");

const withRtlDefaultAlign = (
  block: Block,
  blockCss: Record<string, string>,
  isRtl: boolean
) => {
  if (!isRtl) {
    return blockCss;
  }
  const explicitAlign = (block.props as { align?: string }).align;
  if (explicitAlign !== undefined) {
    return blockCss;
  }
  return blockCss["text-align"] === "left"
    ? { ...blockCss, "text-align": "right" }
    : blockCss;
};

interface BlockCellMeta {
  classAttr: string;
  prefixStyle: string;
  sidePaddings: string;
}

const blockCellMeta = (
  block: Block,
  context: CompileContext,
  rowHiddenOnPhone: boolean,
  marker?: string
): BlockCellMeta => {
  const {
    border,
    "border-radius": corners,
    "background-color": background,
    ...padding
  } = blockBoxStyles(block);
  const boxDecls = [
    border === undefined ? "" : `border:${escapeAttribute(border)};`,
    corners === undefined ? "" : `border-radius:${escapeAttribute(corners)};`,
  ].join("");
  const bgDecl =
    background === undefined
      ? ""
      : `background:${escapeAttribute(expandShortHex(background))};`;
  const blockHiddenOnPhone =
    (block.props as { showOn?: string }).showOn === "desktop";
  if (blockHiddenOnPhone) {
    context.hasHiddenOnPhone = true;
  }
  const hiddenOnPhone = rowHiddenOnPhone || blockHiddenOnPhone;
  const classes = joinClasses(
    boxDecls && BOXED_BLOCK,
    marker,
    blockHiddenOnPhone && HIDDEN_ON_PHONES,
    !hiddenOnPhone &&
      "phone" in block.props &&
      phoneClass(context, blockPhoneRules(block, context.style, context.isRtl))
  );
  const classAttr = classes.length > 0 ? ` class="${classes.join(" ")}"` : "";
  const sidePaddings =
    ownPadding(block) === undefined ? serializePaddings(padding) : "";
  return {
    classAttr,
    prefixStyle: `${boxDecls}${bgDecl}`,
    sidePaddings,
  };
};

const renderBlockRow = (
  cell: string,
  isPhoneOnly: boolean,
  inOutlook: boolean,
  blockAttrs = ""
) => {
  if (!isPhoneOnly) {
    return `<tr${blockAttrs}>${cell}</tr>`;
  }
  const row = `<tr${blockAttrs} class="${SHOWN_ON_PHONES_BLOCK}" style="display:none;">${cell}</tr>`;
  return inOutlook ? `<!--[if !mso]><!-->${row}<!--<![endif]-->` : row;
};

const renderTextCell = (
  meta: BlockCellMeta,
  innerHtml: string,
  options: {
    align: string;
    color: string;
    fontFamily: string;
    fontSize: string;
    fontWeight?: string | undefined;
    lineHeight: string;
    padding: string;
  }
) => {
  const {
    align,
    color,
    fontFamily,
    fontSize,
    fontWeight,
    lineHeight,
    padding,
  } = options;
  const weightDecl =
    fontWeight === undefined
      ? ""
      : `font-weight:${escapeAttribute(fontWeight)};`;
  const tdStyle = `${meta.prefixStyle}font-size:0px;padding:${escapeAttribute(padding)};${meta.sidePaddings}word-break:break-word;`;
  const divStyle = `font-family:${escapeAttribute(fontFamily)};font-size:${escapeAttribute(fontSize)};${weightDecl}line-height:${escapeAttribute(lineHeight)};text-align:${escapeAttribute(align)};color:${escapeAttribute(expandShortHex(color))};`;
  return `<td align="${escapeAttribute(align)}"${meta.classAttr} style="${tdStyle}" ><div style="${divStyle}" >${innerHtml}</div></td>`;
};

const renderMenuHtml = (
  { linkPadding, shown }: ReturnType<typeof menuLinks>,
  {
    color,
    "font-size": fontSize,
    "line-height": lineHeight,
    "text-align": align,
  }: Record<string, string>,
  fontFamily: string,
  isRtl: boolean,
  inOutlook: boolean,
  mergeTagSyntax?: MergeTagSyntax
) => {
  const dirAttr = isRtl ? ' dir="rtl"' : "";
  const dirStyle = isRtl ? "direction:rtl;" : "";
  const cell = `padding:0px ${linkPadding}px;`;
  const links = shown.map(({ label, url }) => {
    const formattedUrl = rewriteMergeTagsInString(url, mergeTagSyntax);
    return `<a href="${escapeAttribute(formattedUrl)}" target="_blank" style="${escapeAttribute(`display:inline-block;color:${color};font-family:${fontFamily};font-size:${fontSize};line-height:${lineHeight};text-decoration:none;word-break:break-word;overflow-wrap:anywhere;${cell}`)}">${plainTextToHtml(label, mergeTagSyntax)}</a>`;
  });
  if (!inOutlook) {
    return `<div${dirAttr} style="font-size:0px !important;line-height:0px !important;${dirStyle}">${links.join(" ")}</div>`;
  }
  return `<div${dirAttr} style="font-size:0px !important;line-height:0px !important;${dirStyle}"><!--[if mso | IE]><table${dirAttr} role="presentation" border="0" cellpadding="0" cellspacing="0" align="${escapeAttribute(align as string)}"><tr><td style="${cell}"><![endif]-->${links.join(` <!--[if mso | IE]></td><td style="${cell}"><![endif]-->`)}<!--[if mso | IE]></td></tr></table><![endif]--></div>`;
};

const renderButtonCell = (
  block: Extract<Block, { type: "button" }>,
  meta: BlockCellMeta,
  context: CompileContext
) => {
  const styles = withRtlDefaultAlign(
    block,
    blockStyles(block, context.style),
    context.isRtl
  );
  const align = styles["text-align"] ?? "left";
  const bg = escapeAttribute(
    expandShortHex(styles["background-color"] ?? "#2563eb")
  );
  const color = escapeAttribute(expandShortHex(styles.color ?? "#ffffff"));
  const fontSize = escapeAttribute(styles["font-size"] ?? EMAIL_LOOK.fontSize);
  const radius = escapeAttribute(
    styles["border-radius"] ?? `${BUTTON_CORNERS}px`
  );
  const fontFamily = escapeAttribute(context.fontFamily);
  const { href, label } = block.props;
  const formattedLabel = plainTextToHtml(label, context.mergeTagSyntax);
  const formattedHref =
    href === undefined
      ? undefined
      : rewriteMergeTagsInString(href, context.mergeTagSyntax);
  const tdStyle = `${meta.prefixStyle}font-size:0px;padding:${EMAIL_LOOK.blockPadding};${meta.sidePaddings}word-break:break-word;`;
  const dirAttr = context.isRtl ? ' dir="rtl"' : "";
  const dirStyle = context.isRtl ? "direction:rtl;" : "";
  const innerStyle = `display:inline-block;background:${bg};color:${color};font-family:${fontFamily};font-size:${fontSize};font-weight:normal;line-height:${EMAIL_LOOK.lineHeight};margin:0;text-decoration:none;text-transform:none;padding:10px 25px;mso-padding-alt:0px;border-radius:${radius};${dirStyle}`;
  const content =
    formattedHref === undefined
      ? `<p${dirAttr} style="${innerStyle}" > ${formattedLabel} </p>`
      : `<a${dirAttr} href="${escapeAttribute(formattedHref)}" style="${innerStyle}" target="_blank" > ${formattedLabel} </a>`;
  return `<td align="${escapeAttribute(align)}"${meta.classAttr} style="${tdStyle}" ><table${dirAttr} border="0" cellpadding="0" cellspacing="0" role="presentation" style="border-collapse:separate;line-height:100%;" ><tbody><tr><td${dirAttr} align="center" bgcolor="${bg}" role="presentation" style="border:none;border-radius:${radius};cursor:auto;mso-padding-alt:10px 25px;background:${bg};" valign="middle" >${content}</td></tr></tbody></table></td>`;
};

const renderImageCell = (
  meta: BlockCellMeta,
  options: {
    align: string;
    alt: string;
    colInnerWidth: number;
    extraRow?: string | undefined;
    href?: string | undefined;
    padLeft: number;
    padRight: number;
    src: string;
    width?: number | undefined;
  }
) => {
  const {
    align,
    alt,
    colInnerWidth,
    extraRow = "",
    href,
    padLeft,
    padRight,
    src,
    width,
  } = options;
  const maxWidth = Math.trunc(colInnerWidth) - padLeft - padRight;
  const imgWidth = width === undefined ? maxWidth : Math.min(width, maxWidth);
  const tdStyle = `${meta.prefixStyle}font-size:0px;padding:${EMAIL_LOOK.blockPadding};${meta.sidePaddings}word-break:break-word;`;
  const img = `<img alt="${escapeAttribute(alt)}" src="${escapeAttribute(src)}" style="border:0;display:block;outline:none;text-decoration:none;height:auto;width:100%;font-size:13px;" width="${imgWidth}" height="auto" />`;
  const linked =
    href === undefined
      ? img
      : `<a href="${escapeAttribute(href)}" target="_blank" >${img}</a>`;
  return `<td align="${escapeAttribute(align)}"${meta.classAttr} style="${tdStyle}" ><table border="0" cellpadding="0" cellspacing="0" role="presentation" style="border-collapse:collapse;border-spacing:0px;" ><tbody><tr><td  style="width:${imgWidth}px;">${linked}</td></tr>${extraRow}</tbody></table></td>`;
};

const renderVideoLine = (
  props: BlockProps["video"],
  url: string,
  {
    color,
    "font-size": fontSize,
    "line-height": lineHeight,
  }: Record<string, string>,
  fontFamily: string,
  mergeTagSyntax?: MergeTagSyntax
) =>
  `<tr><td align="center" style="padding:12px 0px 0px 0px;"><a href="${escapeAttribute(url)}" style="${escapeAttribute(`color:${color};font-family:${fontFamily};font-size:${fontSize};line-height:${lineHeight};text-decoration:none;`)}" target="_blank"><span aria-hidden="true" style="${escapeAttribute(`display:inline-block;width:24px;height:24px;border-radius:12px;background-color:${color};color:${playMarkColor(color as string, props.boxBackgroundColor)};font-size:10px;line-height:24px;text-align:center;vertical-align:middle;`)}">&#9654;&#65038;</span>&nbsp;&nbsp;<span style="text-decoration:underline;vertical-align:middle;word-break:break-word;overflow-wrap:anywhere;">${plainTextToHtml(videoLabel(props), mergeTagSyntax)}</span></a></td></tr>`;

const renderDividerCell = (
  block: Extract<Block, { type: "divider" }>,
  meta: BlockCellMeta,
  context: CompileContext,
  { colInnerWidth, inOutlook }: BlockRenderContext
) => {
  const styles = blockStyles(block, context.style);
  const borderWidth = escapeAttribute(styles["border-width"] ?? "1px");
  const borderColor = escapeAttribute(
    expandShortHex(styles["border-color"] ?? "#d4d4d8")
  );
  const padLeft = block.props.paddingLeft ?? 16;
  const padRight = block.props.paddingRight ?? 16;
  const msoWidth = Math.trunc(colInnerWidth) - padLeft - padRight;
  const tdStyle = `${meta.prefixStyle}font-size:0px;padding:${EMAIL_LOOK.blockPadding};${meta.sidePaddings}word-break:break-word;`;
  const line = `<p style="border-top:solid ${borderWidth} ${borderColor};font-size:1px;margin:0px auto;width:100%;" ></p>`;
  const mso = inOutlook
    ? `<!--[if mso | IE]><table align="center" border="0" cellpadding="0" cellspacing="0" style="border-top:solid ${borderWidth} ${borderColor};font-size:1px;margin:0px auto;width:${msoWidth}px;" role="presentation" width="${msoWidth}px" ><tr><td style="height:0;line-height:0;"> &nbsp; </td></tr></table><![endif]-->`
    : "";
  return `<td align="center"${meta.classAttr} style="${tdStyle}" >${line}${mso}</td>`;
};

const renderSpacerCell = (
  block: Extract<Block, { type: "spacer" }>,
  meta: BlockCellMeta,
  context: CompileContext
) => {
  const height = escapeAttribute(
    blockStyles(block, context.style).height ?? "24px"
  );
  const tdStyle = `${meta.prefixStyle}font-size:0px;${meta.sidePaddings}word-break:break-word;`;
  return `<td${meta.classAttr} style="${tdStyle}" ><div style="height:${height};line-height:${height};" >&#8202;</div></td>`;
};

const socialLinksWithUrl = (links: BlockProps["social"]["links"]) =>
  links.filter(
    (link): link is typeof link & { url: string } => link.url !== undefined
  );

const renderSocialCell = (
  block: Extract<Block, { type: "social" }>,
  links: ReturnType<typeof socialLinksWithUrl>,
  meta: BlockCellMeta,
  context: CompileContext,
  inOutlook: boolean
) => {
  const align = escapeAttribute(
    withRtlDefaultAlign(
      block,
      blockStyles(block, context.style),
      context.isRtl
    )["text-align"] ?? "left"
  );
  const { blockPadding, iconPadding, size, style } = socialIcons(block.props);
  const items = links.map(({ network, url }) => {
    const label = SOCIAL_NETWORKS[network];
    const iconSrc = socialIconUrl(network, style, context.socialIconsUrl);
    const formattedUrl = rewriteMergeTagsInString(url, context.mergeTagSyntax);
    return `<table align="${align}" border="0" cellpadding="0" cellspacing="0" role="presentation" style="float:none;display:inline-table;" ><tbody><tr ><td  style="padding:${iconPadding}px;vertical-align:middle;"><table border="0" cellpadding="0" cellspacing="0" role="presentation" style="border-radius:0;width:${size}px;" ><tbody><tr><td  style="font-size:0;height:${size}px;vertical-align:middle;width:${size}px;"><a  href="${escapeAttribute(formattedUrl)}" target="_blank"><img alt="${escapeAttribute(label)}" src="${escapeAttribute(iconSrc)}" style="border:0;border-radius:0;display:block;" width="${size}" /></a></td></tr></tbody></table></td></tr></tbody></table>`;
  });
  const body = inOutlook
    ? `<!--[if mso | IE]><table align="${align}" border="0" cellpadding="0" cellspacing="0" role="presentation" ><tr><td><![endif]-->${items.join("<!--[if mso | IE]></td><td><![endif]-->")}<!--[if mso | IE]></td></tr></table><![endif]-->`
    : items.join("");
  const tdStyle = `${meta.prefixStyle}font-size:0px;padding:${escapeAttribute(blockPadding)};word-break:break-word;`;
  return `<td align="${align}"${meta.classAttr} style="${tdStyle}" >${body}</td>`;
};

const renderTableHtml = (
  props: BlockProps["table"],
  blockCss: Record<string, string>,
  { fontFamily, isRtl, mergeTagSyntax, style }: CompileContext
) => {
  const {
    borderColor = TABLE_LOOK.borderColor,
    cellPadding = TABLE_LOOK.cellPadding,
    headerBackgroundColor = TABLE_LOOK.headerBackgroundColor,
    headerRow = TABLE_LOOK.headerRow,
    headerTextColor = style.textColor ?? TABLE_LOOK.headerTextColor,
    rows,
    striped = TABLE_LOOK.striped,
  } = props;
  const bodyColor = blockCss.color as string;
  const fontSize = blockCss["font-size"] as string;
  const lineHeight = blockCss["line-height"] as string;
  const defaultAlign = isRtl ? "right" : "left";
  const dirAttr = isRtl ? ' dir="rtl"' : "";
  const dirStyle = isRtl ? "direction:rtl;" : "";
  const baseCell = `border:1px solid ${borderColor};font-family:${fontFamily};font-size:${fontSize};line-height:${lineHeight};padding:${cellPadding}px;`;

  const renderCells = (
    cells: readonly { align?: string | undefined; text: string }[],
    tag: "th" | "td",
    extraStyle: string
  ) =>
    `<tr>${cells
      .map(({ align = defaultAlign, text }) => {
        const scope = tag === "th" ? ' scope="col"' : "";
        return `<${tag}${scope} align="${align}" style="${escapeAttribute(`${baseCell}${extraStyle}text-align:${align};`)}">${plainTextToHtml(text, mergeTagSyntax)}</${tag}>`;
      })
      .join("")}</tr>`;

  const headRows = headerRow ? rows.slice(0, 1) : [];
  const bodyRows = headerRow ? rows.slice(1) : rows;
  const thead =
    headRows.length > 0
      ? `<thead>${headRows
          .map((row) =>
            renderCells(
              row,
              "th",
              `background-color:${headerBackgroundColor};color:${headerTextColor};font-weight:700;`
            )
          )
          .join("")}</thead>`
      : "";
  const tbody =
    bodyRows.length > 0
      ? `<tbody>${bodyRows
          .map((row, index) => {
            const stripeBg =
              striped && index % 2 === 1
                ? `background-color:${TABLE_LOOK.stripeBackgroundColor};`
                : "";
            return renderCells(row, "td", `${stripeBg}color:${bodyColor};`);
          })
          .join("")}</tbody>`
      : "";

  return `<table${dirAttr} role="table" cellpadding="0" cellspacing="0" border="0" width="100%" style="${escapeAttribute(`border-collapse:collapse;width:100%;font-family:${fontFamily};font-size:${fontSize};line-height:${lineHeight};${dirStyle}`)}">${thead}${tbody}</table>`;
};

const renderRawTextBlockCell = (
  block: Extract<Block, { type: "custom" | "html" }>,
  rawHtml: string,
  context: CompileContext,
  rowHiddenOnPhone: boolean
) => {
  const sanitized = sanitizeEmailHtml(rawHtml);
  if (sanitized.trim() === "") {
    return "";
  }
  const formatted = rewriteMergeTagsInString(sanitized, context.mergeTagSyntax);
  const meta = blockCellMeta(block, context, rowHiddenOnPhone);
  return renderTextCell(meta, formatted, {
    align: "left",
    color: "#000000",
    fontFamily: context.fontFamily,
    fontSize: "13px",
    lineHeight: "1",
    padding: EMAIL_LOOK.blockPadding,
  });
};

const renderTextBlockCell = (
  block: Extract<Block, { type: "text" }>,
  context: CompileContext,
  rowHiddenOnPhone: boolean
) => {
  const { fontFamily, isRtl, mergeTagSyntax, style } = context;
  const textCss = withRtlDefaultAlign(
    block,
    blockStyles(block, style),
    isRtl
  ) as TextCss;
  const meta = blockCellMeta(block, context, rowHiddenOnPhone);
  return renderTextCell(
    meta,
    compileRichTextHtml(
      block.props.content,
      fontFamily,
      textCss,
      linkColor(block.props, style, textCss.color),
      { direction: context.settings.direction, mergeTagSyntax }
    ),
    {
      align: textCss["text-align"] ?? "left",
      color: textCss.color,
      fontFamily,
      fontSize: textCss["font-size"],
      lineHeight: textCss["line-height"],
      padding: EMAIL_LOOK.blockPadding,
    }
  );
};

const renderHeadingBlockCell = (
  block: Extract<Block, { type: "heading" }>,
  context: CompileContext,
  rowHiddenOnPhone: boolean
) => {
  context.hasHeading = true;
  const { fontFamily, headingFontFamily, isRtl, mergeTagSyntax, style } =
    context;
  const textCss = withRtlDefaultAlign(
    block,
    blockStyles(block, style),
    isRtl
  ) as TextCss & { "font-weight": string };
  const meta = blockCellMeta(block, context, rowHiddenOnPhone);
  return renderTextCell(
    meta,
    compileHeadingHtml(
      block.props,
      headingFontFamily,
      textCss,
      linkColor(block.props, style, textCss.color),
      { direction: context.settings.direction, mergeTagSyntax }
    ),
    {
      align: textCss["text-align"] ?? "left",
      color: textCss.color,
      fontFamily,
      fontSize: textCss["font-size"],
      fontWeight: textCss["font-weight"],
      lineHeight: textCss["line-height"],
      padding: EMAIL_LOOK.blockPadding,
    }
  );
};

const renderMenuBlockCell = (
  block: Extract<Block, { type: "menu" }>,
  context: CompileContext,
  { inOutlook, rowHiddenOnPhone }: BlockRenderContext
) => {
  const menu = menuLinks(block.props);
  if (menu.shown.length === 0) {
    return "";
  }
  const { fontFamily, isRtl, style } = context;
  const blockCss = withRtlDefaultAlign(block, blockStyles(block, style), isRtl);
  const meta = blockCellMeta(block, context, rowHiddenOnPhone);
  return renderTextCell(
    meta,
    renderMenuHtml(
      menu,
      blockCss,
      fontFamily,
      isRtl,
      inOutlook,
      context.mergeTagSyntax
    ),
    {
      align: blockCss["text-align"] ?? "left",
      color: blockCss.color ?? "#000000",
      fontFamily,
      fontSize: blockCss["font-size"] ?? EMAIL_LOOK.fontSize,
      lineHeight: blockCss["line-height"] ?? EMAIL_LOOK.lineHeight,
      padding: menu.blockPadding,
    }
  );
};

const renderVideoBlockCell = (
  block: Extract<Block, { type: "video" }>,
  context: CompileContext,
  { colInnerWidth, rowHiddenOnPhone }: BlockRenderContext
) => {
  const shown = videoShown(block.props);
  if (!shown) {
    return "";
  }
  context.hasImage = true;
  const blockCss = blockStyles(block, context.style);
  const meta = blockCellMeta(
    block,
    context,
    rowHiddenOnPhone,
    shown.line ? VIDEO_LINE : undefined
  );
  const formattedUrl = rewriteMergeTagsInString(
    shown.url,
    context.mergeTagSyntax
  );
  const formattedPicture = rewriteMergeTagsInString(
    shown.picture,
    context.mergeTagSyntax
  );
  return renderImageCell(meta, {
    align: "center",
    alt: rewriteMergeTagsInString(
      videoAlt(block.props),
      context.mergeTagSyntax
    ),
    colInnerWidth,
    extraRow: shown.line
      ? renderVideoLine(
          block.props,
          formattedUrl,
          blockCss,
          context.fontFamily,
          context.mergeTagSyntax
        )
      : undefined,
    href: formattedUrl,
    padLeft: block.props.paddingLeft ?? 16,
    padRight: block.props.paddingRight ?? 16,
    src: formattedPicture,
  });
};

const renderTableBlockCell = (
  block: Extract<Block, { type: "table" }>,
  context: CompileContext,
  rowHiddenOnPhone: boolean
) => {
  const { fontFamily, isRtl, style } = context;
  const blockCss = withRtlDefaultAlign(block, blockStyles(block, style), isRtl);
  const meta = blockCellMeta(block, context, rowHiddenOnPhone);
  return renderTextCell(meta, renderTableHtml(block.props, blockCss, context), {
    align: blockCss["text-align"] ?? "left",
    color: blockCss.color ?? "#000000",
    fontFamily,
    fontSize: blockCss["font-size"] ?? EMAIL_LOOK.fontSize,
    lineHeight: blockCss["line-height"] ?? EMAIL_LOOK.lineHeight,
    padding: EMAIL_LOOK.blockPadding,
  });
};

const renderCustomBlockCell = (
  block: Extract<Block, { type: "custom" }>,
  context: CompileContext,
  rowHiddenOnPhone: boolean
) => {
  const definition = context.customBlocks.get(block.props.customType);
  if (!definition) {
    return "";
  }
  const renderFn =
    context.preview && definition.renderCanvas
      ? definition.renderCanvas
      : definition.renderHtml;
  const rendered = renderFn(block.props.data, {
    device: context.preview?.device ?? "desktop",
    sampleValues: context.sampleValues,
    settings: context.settings,
    style: context.style,
  });
  return renderRawTextBlockCell(block, rendered, context, rowHiddenOnPhone);
};

const renderBlockCell = (
  block: Block,
  context: CompileContext,
  renderCtx: BlockRenderContext
): string => {
  const { colInnerWidth, inOutlook, rowHiddenOnPhone } = renderCtx;

  switch (block.type) {
    case "text": {
      return renderTextBlockCell(block, context, rowHiddenOnPhone);
    }
    case "heading": {
      return renderHeadingBlockCell(block, context, rowHiddenOnPhone);
    }
    case "button": {
      return renderButtonCell(
        block,
        blockCellMeta(block, context, rowHiddenOnPhone),
        context
      );
    }
    case "image": {
      const { alt = "", href, src } = block.props;
      if (src === undefined) {
        return "";
      }
      context.hasImage = true;
      return renderImageCell(blockCellMeta(block, context, rowHiddenOnPhone), {
        align: block.props.align ?? "center",
        alt: rewriteMergeTagsInString(alt, context.mergeTagSyntax),
        colInnerWidth,
        href:
          href === undefined
            ? undefined
            : rewriteMergeTagsInString(href, context.mergeTagSyntax),
        padLeft: block.props.paddingLeft ?? 16,
        padRight: block.props.paddingRight ?? 16,
        src: rewriteMergeTagsInString(src, context.mergeTagSyntax),
        width: block.props.width,
      });
    }
    case "divider": {
      return renderDividerCell(
        block,
        blockCellMeta(block, context, rowHiddenOnPhone),
        context,
        renderCtx
      );
    }
    case "spacer": {
      return renderSpacerCell(
        block,
        blockCellMeta(block, context, rowHiddenOnPhone),
        context
      );
    }
    case "social": {
      const links = socialLinksWithUrl(block.props.links);
      if (links.length === 0) {
        return "";
      }
      return renderSocialCell(
        block,
        links,
        blockCellMeta(block, context, rowHiddenOnPhone),
        context,
        inOutlook
      );
    }
    case "menu": {
      return renderMenuBlockCell(block, context, renderCtx);
    }
    case "video": {
      return renderVideoBlockCell(block, context, renderCtx);
    }
    case "html": {
      return renderRawTextBlockCell(
        block,
        block.props.html,
        context,
        rowHiddenOnPhone
      );
    }
    case "table": {
      return renderTableBlockCell(block, context, rowHiddenOnPhone);
    }
    case "custom": {
      return renderCustomBlockCell(block, context, rowHiddenOnPhone);
    }
    default: {
      const unknown: never = block;
      throw new Error(`Can't render unknown Block ${JSON.stringify(unknown)}`);
    }
  }
};

const renderPreviewPlaceholderCell = (block: Block) => {
  const label =
    block.type === "custom"
      ? `Custom block: ${escapeText(block.props.customType)}`
      : `Empty ${escapeText(block.type)} block`;
  return `<td data-mq-placeholder="true" style="padding:16px;text-align:center;font-family:system-ui,sans-serif;font-size:12px;color:#64748b;background-color:#f8fafc;border:1px dashed #cbd5e1;">${label}</td>`;
};

const previewBlockAttrs = (block: Block, context: CompileContext): string => {
  if (!context.preview?.editorIds) {
    return "";
  }
  const { showOn } = block.props as { showOn?: string };
  const customAttr =
    block.type === "custom"
      ? ` data-mq-custom-type="${escapeAttribute(block.props.customType)}"`
      : "";
  const showOnAttr = showOn
    ? ` data-mq-show-on="${escapeAttribute(showOn)}"`
    : "";
  return ` data-mq-block-id="${escapeAttribute(block.id)}" data-mq-block-type="${escapeAttribute(block.type)}"${customAttr}${showOnAttr}`;
};

const renderBlock = (
  block: Block,
  context: CompileContext,
  renderCtx: BlockRenderContext
) => {
  const isPhoneOnly = block.props.showOn === "phone";
  const innerOutlook = isPhoneOnly ? false : renderCtx.inOutlook;
  let cell = renderBlockCell(block, context, {
    ...renderCtx,
    inOutlook: innerOutlook,
  });
  if (!cell) {
    if (context.preview?.placeholders) {
      cell = renderPreviewPlaceholderCell(block);
    } else {
      return "";
    }
  }
  if (isPhoneOnly && !renderCtx.rowHiddenOnPhone) {
    context.hasPhoneOnlyBlock = true;
  }
  const hideAsPhoneOnly = isPhoneOnly && context.preview?.placeholders !== true;
  let output = renderBlockRow(
    cell,
    hideAsPhoneOnly,
    renderCtx.inOutlook,
    previewBlockAttrs(block, context)
  );
  if (context.emitDynamic && block.props.condition) {
    output = wrapDynamic(
      output,
      formatConditionWrapper(block.props.condition, context.mergeTagSyntax)
    );
  }
  return output;
};

/** Normalizes a CSS background-position value to `X Y` order for email HTML and Outlook VML. */
const normalizeBgPosition = (position: string): [x: string, y: string] => {
  const parts = position.trim().split(/\s+/u);
  const first = parts[0] ?? "center";
  const second = parts[1] ?? "center";
  if (first === "top" || first === "bottom") {
    return [second, first];
  }
  if (second === "left" || second === "right") {
    return [second, first];
  }
  return [first, second];
};

const vmlOriginAxis = (pos: string) => {
  if (pos === "left" || pos === "top") {
    return -0.5;
  }
  if (pos === "right" || pos === "bottom") {
    return 0.5;
  }
  return 0;
};

const renderSectionVml = (
  bg: BackgroundImage,
  widthPx: number,
  fallbackColor: string | undefined,
  mergeTagSyntax?: MergeTagSyntax
) => {
  const position = bg.position ?? BACKGROUND_IMAGE_DEFAULTS.position;
  const repeat = bg.repeat ?? BACKGROUND_IMAGE_DEFAULTS.repeat;
  const size = bg.size ?? BACKGROUND_IMAGE_DEFAULTS.size;
  const [posX, posY] = normalizeBgPosition(position);
  const isFrame =
    repeat === "no-repeat" && (size === "cover" || size === "contain");
  const origin = isFrame
    ? `${vmlOriginAxis(posX)}, ${vmlOriginAxis(posY)}`
    : "0.5, 0";
  const colorAttr =
    fallbackColor === undefined
      ? ""
      : ` color="${escapeAttribute(fallbackColor)}"`;
  let aspectAttr = "";
  if (isFrame) {
    aspectAttr =
      size === "cover"
        ? ' size="1,1" aspect="atleast"'
        : ' size="1,1" aspect="atmost"';
  }
  const vmlType = isFrame ? "frame" : "tile";
  const bgUrl = rewriteMergeTagsInString(bg.url, mergeTagSyntax);
  const escapedUrl = escapeAttribute(bgUrl);
  return {
    bgPosCss: `${posX} ${posY}`,
    bgUrl,
    repeat,
    size,
    vmlClose: "</v:textbox></v:rect>",
    vmlOpen: `<v:rect style="width:${widthPx}px;" xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false"><v:fill origin="${origin}" position="${origin}" src="${escapedUrl}"${colorAttr} type="${vmlType}"${aspectAttr} /><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0">`,
  };
};

const renderColumnVml = (
  bg: BackgroundImage,
  widthPx: number,
  fallbackColor: string | undefined,
  mergeTagSyntax?: MergeTagSyntax
) => {
  const position = bg.position ?? BACKGROUND_IMAGE_DEFAULTS.position;
  const repeat = bg.repeat ?? BACKGROUND_IMAGE_DEFAULTS.repeat;
  const size = bg.size ?? BACKGROUND_IMAGE_DEFAULTS.size;
  const bgUrl = rewriteMergeTagsInString(bg.url, mergeTagSyntax);
  const escapedUrl = escapeAttribute(bgUrl);
  const cssUrl = escapeCssSingleUrl(bgUrl);
  const colorPrefix =
    fallbackColor === undefined ? "" : `${escapeAttribute(fallbackColor)} `;
  const cssBg = `background:${colorPrefix}url('${cssUrl}') ${position} / ${size} ${repeat};background-position:${position};background-repeat:${repeat};background-size:${size};`;
  const vmlType = repeat === "no-repeat" ? "frame" : "tile";
  let vmlAspect = "";
  if (repeat === "no-repeat") {
    if (size === "cover") {
      vmlAspect = ' size="1,1" aspect="atleast"';
    } else if (size === "contain") {
      vmlAspect = ' size="1,1" aspect="atmost"';
    }
  }
  const colorAttr =
    fallbackColor === undefined
      ? ""
      : ` color="${escapeAttribute(fallbackColor)}"`;
  return {
    cssBg,
    escapedUrl,
    vmlClose: "<!--[if mso | IE]></v:textbox></v:rect><![endif]-->",
    vmlOpen: `<!--[if mso | IE]><v:rect style="width:${widthPx}px;" xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false"><v:fill origin="0, 0" position="0, 0" src="${escapedUrl}"${colorAttr} type="${vmlType}"${vmlAspect} /><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0"><![endif]-->`,
  };
};

interface RenderedColumn {
  html: string;
  msoCellOpen: string;
}

const renderColumnInner = (options: {
  backgroundColor: string | undefined;
  backgroundImage: BackgroundImage | undefined;
  behindColumn: Rgba;
  blocksHtml: string;
  hasExplicitPadding: boolean;
  hasGutter: boolean;
  inOutlook: boolean;
  mergeTagSyntax?: MergeTagSyntax | undefined;
  rounded: boolean;
  rowInnerWidth: number;
  styles: Record<string, string>;
  vAlign: string;
  width: number;
}) => {
  const {
    backgroundColor,
    backgroundImage,
    behindColumn,
    blocksHtml,
    hasExplicitPadding,
    hasGutter,
    inOutlook,
    mergeTagSyntax,
    rounded,
    rowInnerWidth,
    styles,
    vAlign,
    width,
  } = options;
  const bgDecl =
    backgroundColor === undefined
      ? ""
      : `background-color:${escapeAttribute(expandShortHex(backgroundColor))};`;
  const borderDecl =
    styles.border === undefined
      ? ""
      : `border:${escapeAttribute(styles.border)};`;
  const separateDecl = rounded ? "border-collapse:separate;" : "";

  if (!hasGutter) {
    return {
      innerTable: `<table border="0" cellpadding="0" cellspacing="0" role="presentation" style="${separateDecl}${bgDecl}${borderDecl}vertical-align:${vAlign};" width="100%" ><tbody>${blocksHtml}</tbody></table>`,
      vmlClose: "",
      vmlOpen: "",
    };
  }

  const blocksTable = `<table border="0" cellpadding="0" cellspacing="0" role="presentation" style="${separateDecl}" width="100%" ><tbody>${blocksHtml}</tbody></table>`;
  const padDecls = hasExplicitPadding
    ? serializePaddings(styles)
    : "padding:0px;";

  if (backgroundImage === undefined) {
    const tdStyle = `${bgDecl}${borderDecl}vertical-align:${vAlign};${padDecls}`;
    return {
      innerTable: `<table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" ><tbody><tr><td  style="${tdStyle}">${blocksTable}</td></tr></tbody></table>`,
      vmlClose: "",
      vmlOpen: "",
    };
  }

  const vml = renderColumnVml(
    backgroundImage,
    Math.max(1, Math.floor((rowInnerWidth * width) / 100)),
    backgroundColor === undefined
      ? undefined
      : solidBackground(backgroundColor, behindColumn),
    mergeTagSyntax
  );
  const tdStyle = `${borderDecl}vertical-align:${vAlign};${padDecls}${vml.cssBg}`;
  return {
    innerTable: `<table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" ><tbody><tr><td background="${vml.escapedUrl}"  style="${tdStyle}">${blocksTable}</td></tr></tbody></table>`,
    vmlClose: inOutlook ? vml.vmlClose : "",
    vmlOpen: inOutlook ? vml.vmlOpen : "",
  };
};

const EMPTY_COLUMN_PLACEHOLDER =
  '<tr><td data-mq-empty-column="true" style="padding:16px;text-align:center;font-family:system-ui,sans-serif;font-size:12px;color:#64748b;border:1px dashed #cbd5e1;">Empty column</td></tr>';

const columnEditorIdAttr = (
  columnId: string,
  context: CompileContext
): string =>
  context.preview?.editorIds
    ? ` data-mq-column-id="${escapeAttribute(columnId)}"`
    : "";

const joinColumnBlocksHtml = (
  renderedBlocks: readonly string[],
  context: CompileContext
): string =>
  renderedBlocks.length === 0 && context.preview?.placeholders
    ? EMPTY_COLUMN_PLACEHOLDER
    : renderedBlocks.join("");

const renderColumn = (
  column: Column,
  context: CompileContext,
  options: {
    behindColumn: Rgba;
    inGroup: boolean;
    inOutlook: boolean;
    msoCellDir: string | undefined;
    rowHiddenOnPhone: boolean;
    rowInnerWidth: number;
    shared: boolean;
  }
): RenderedColumn => {
  const {
    behindColumn,
    inGroup,
    inOutlook,
    msoCellDir,
    rowHiddenOnPhone,
    rowInnerWidth,
    shared,
  } = options;
  const { blocks, props, width } = column;
  const { backgroundColor, backgroundImage, phone, verticalAlign } = props;
  const styles = withoutBackgroundImageCss(columnStyles(column));
  const widthStr = String(width);
  context.columnWidths.add(widthStr);
  const widthClass = widthClassName(widthStr);

  const phoneName =
    !rowHiddenOnPhone &&
    phone &&
    phoneClass(context, boxPhoneRules(styles, columnStyles(onPhone(column))));
  const hasBackgroundImage = backgroundImage !== undefined;
  const hasExplicitPadding = PADDING.some((side) => side in styles);
  const hasGutter =
    hasExplicitPadding || Boolean(phoneName) || hasBackgroundImage;
  const vAlign = verticalAlign ?? "top";

  const colOuterWidth = (rowInnerWidth * width) / 100;
  const colInnerWidth =
    colOuterWidth -
    (props.borderWidth ?? 0) * 2 -
    (props.paddingLeft ?? 0) -
    (props.paddingRight ?? 0);

  const renderedBlocks = blocks.map((block) =>
    renderBlock(block, context, {
      colInnerWidth,
      inOutlook,
      rowHiddenOnPhone,
    })
  );
  const rounded = blocks.some(
    (block, index) =>
      renderedBlocks[index] !== "" &&
      blockBoxStyles(block)["border-radius"] !== undefined
  );

  const extraClasses = joinClasses(
    rounded && ROUNDED_COLUMN,
    shared && SHARED_COLUMN,
    hasBackgroundImage && COLUMN_BG,
    phoneName
  );
  const divClasses = [widthClass, "mj-outlook-group-fix", ...extraClasses].join(
    " "
  );
  const dirAttr = context.isRtl ? ' dir="rtl"' : "";
  const divDir = context.isRtl ? "rtl" : "ltr";
  const divAlign = context.isRtl ? "right" : "left";
  const divWidth = inGroup ? `${widthStr}%` : "100%";
  const maxWidthDecl = shared
    ? `max-width:${Math.floor(rowInnerWidth * width) / 100}px;`
    : "";

  const blocksHtml = joinColumnBlocksHtml(renderedBlocks, context);

  const { innerTable, vmlClose, vmlOpen } = renderColumnInner({
    backgroundColor,
    backgroundImage,
    behindColumn,
    blocksHtml,
    hasExplicitPadding,
    hasGutter,
    inOutlook,
    mergeTagSyntax: context.mergeTagSyntax,
    rounded,
    rowInnerWidth,
    styles,
    vAlign,
    width,
  });

  const colIdAttr = columnEditorIdAttr(column.id, context);
  const divHtml = `${vmlOpen}<div${dirAttr}${colIdAttr} class="${divClasses}" style="font-size:0px;text-align:${divAlign};direction:${divDir};display:inline-block;vertical-align:${vAlign};width:${divWidth};${maxWidthDecl}" >${innerTable}</div>${vmlClose}`;

  const msoWidth = Math.round(colOuterWidth);
  const msoDirAttr = msoCellDir === undefined ? "" : ` dir="${msoCellDir}"`;
  const msoClassAttr = inGroup
    ? ""
    : ` class="${outlookClasses(extraClasses)}"`;
  const msoCellOpen = `<td${msoDirAttr}${msoClassAttr} style="vertical-align:${vAlign};width:${msoWidth}px;" >`;

  return { html: divHtml, msoCellOpen };
};

const stacksColumns = ({ columns, props }: Row) =>
  columns.length > 1 && props.stackOnPhone !== false;

const innerWidth = ({ props }: Row, emailWidth: number) => {
  const { paddingLeft = 0, paddingRight = 0 } = props;
  return emailWidth - paddingLeft - paddingRight;
};

const wrapRowDynamic = (output: string, row: Row, context: CompileContext) => {
  if (!context.emitDynamic) {
    return output;
  }
  let wrapped = output;
  if (row.props.loop) {
    wrapped = wrapDynamic(
      wrapped,
      formatLoopWrapper(row.props.loop, context.mergeTagSyntax)
    );
  }
  if (row.props.condition) {
    wrapped = wrapDynamic(
      wrapped,
      formatConditionWrapper(row.props.condition, context.mergeTagSyntax)
    );
  }
  return wrapped;
};

const renderRowColumns = (
  row: Row,
  context: CompileContext,
  options: {
    behindColumns: Rgba;
    hasBackgroundImage: boolean;
    inOutlook: boolean;
    reverse: boolean;
    rowHiddenOnPhone: boolean;
    rowInnerWidth: number;
    rtlSection: boolean;
    shared: boolean;
  }
) => {
  const {
    behindColumns,
    hasBackgroundImage,
    inOutlook,
    reverse,
    rowHiddenOnPhone,
    rowInnerWidth,
    rtlSection,
    shared,
  } = options;
  const tableAlign = hasBackgroundImage ? 'align="center" ' : "";
  const orderedColumns = reverse ? row.columns.toReversed() : row.columns;
  const isGroup = row.props.stackOnPhone === false;

  if (isGroup) {
    context.columnWidths.add("100");
    const renderedCols = orderedColumns.map((column) =>
      renderColumn(column, context, {
        behindColumn: behindColumns,
        inGroup: true,
        inOutlook,
        msoCellDir: undefined,
        rowHiddenOnPhone,
        rowInnerWidth,
        shared: false,
      })
    );
    const groupDirAttr = context.isRtl ? ' dir="rtl"' : "";
    const groupTableDir = context.isRtl ? 'dir="rtl" ' : "";
    const groupDir = context.isRtl ? "rtl" : "ltr";
    const groupAlign = context.isRtl ? "right" : "left";
    const innerCols = inOutlook
      ? `<!--[if mso | IE]><table ${groupTableDir}border="0" cellpadding="0" cellspacing="0" role="presentation" ><tr>${renderedCols.map((col) => `${col.msoCellOpen}<![endif]-->${col.html}<!--[if mso | IE]></td>`).join("")}</tr></table><![endif]-->`
      : renderedCols.map((col) => col.html).join("");
    const groupDiv = `<div${groupDirAttr} class="mj-column-per-100 mj-outlook-group-fix" style="font-size:0;line-height:0;text-align:${groupAlign};display:inline-block;width:100%;direction:${groupDir};" >${innerCols}</div>`;
    if (!inOutlook) {
      return groupDiv;
    }
    const tableDir = rtlSection ? 'dir="rtl" ' : "";
    const cellDir = rtlSection ? `dir="${context.isRtl ? "rtl" : "ltr"}" ` : "";
    return `<!--[if mso | IE]><table ${tableAlign}${tableDir}role="presentation" border="0" cellpadding="0" cellspacing="0"><tr><td ${cellDir}class="" style="width:${rowInnerWidth}px;" ><![endif]-->${groupDiv}<!--[if mso | IE]></td></tr></table><![endif]-->`;
  }

  let msoCellDir: string | undefined;
  if (rtlSection || context.isRtl) {
    msoCellDir = context.isRtl ? "rtl" : "ltr";
  }
  const renderedCols = orderedColumns.map((column) =>
    renderColumn(column, context, {
      behindColumn: behindColumns,
      inGroup: false,
      inOutlook,
      msoCellDir,
      rowHiddenOnPhone,
      rowInnerWidth,
      shared,
    })
  );
  if (!inOutlook) {
    return renderedCols.map((col) => col.html).join("");
  }
  let tableDir = "";
  if (rtlSection) {
    tableDir = 'dir="rtl" ';
  } else if (context.isRtl) {
    tableDir = 'dir="ltr" ';
  }
  if (renderedCols.length === 0) {
    return `<!--[if mso | IE]><table ${tableAlign}${tableDir}role="presentation" border="0" cellpadding="0" cellspacing="0"><tr></tr></table><![endif]-->`;
  }
  const colsMarkup = renderedCols
    .map((col, index) =>
      index === 0
        ? `${col.msoCellOpen}<![endif]-->${col.html}`
        : `<!--[if mso | IE]></td>${col.msoCellOpen}<![endif]-->${col.html}`
    )
    .join("");
  return `<!--[if mso | IE]><table ${tableAlign}${tableDir}role="presentation" border="0" cellpadding="0" cellspacing="0"><tr>${colsMarkup}<!--[if mso | IE]></td></tr></table><![endif]-->`;
};

const renderSectionBox = (options: {
  backgroundImage: BackgroundImage | undefined;
  classAttr: string;
  emailWidth: number;
  inOutlook: boolean;
  mergeTagSyntax?: MergeTagSyntax | undefined;
  outlookClass: string;
  rowAttrs?: string | undefined;
  solidRowColor: string | undefined;
  tdInner: string;
}) => {
  const {
    backgroundImage,
    classAttr,
    emailWidth,
    inOutlook,
    mergeTagSyntax,
    outlookClass,
    rowAttrs = "",
    solidRowColor,
    tdInner,
  } = options;
  const bgcolorAttr =
    solidRowColor === undefined
      ? ""
      : ` bgcolor="${escapeAttribute(solidRowColor)}"`;
  if (backgroundImage === undefined) {
    const bgStyle =
      solidRowColor === undefined
        ? ""
        : `background:${escapeAttribute(solidRowColor)};background-color:${escapeAttribute(solidRowColor)};`;
    const inner = `<div ${classAttr}${rowAttrs} style="${bgStyle}margin:0px auto;max-width:${emailWidth}px;"><table align="center" border="0" cellpadding="0" cellspacing="0" role="presentation" style="${bgStyle}width:100%;" ><tbody><tr>${tdInner}</tr></tbody></table></div>`;
    return inOutlook
      ? `<!--[if mso | IE]><table align="center" border="0" cellpadding="0" cellspacing="0" class="${outlookClass}" role="presentation" style="width:${emailWidth}px;" width="${emailWidth}"${bgcolorAttr} ><tr><td style="line-height:0px;font-size:0px;mso-line-height-rule:exactly;"><![endif]-->${inner}<!--[if mso | IE]></td></tr></table><![endif]-->`
      : inner;
  }
  const vml = renderSectionVml(
    backgroundImage,
    emailWidth,
    solidRowColor,
    mergeTagSyntax
  );
  const escapedUrl = escapeAttribute(vml.bgUrl);
  const cssUrl = escapeCssSingleUrl(vml.bgUrl);
  const colorPrefix =
    solidRowColor === undefined ? "" : `${escapeAttribute(solidRowColor)} `;
  const bgCss = `background:${colorPrefix}url('${cssUrl}') ${vml.bgPosCss} / ${vml.size} ${vml.repeat};background-position:${vml.bgPosCss};background-repeat:${vml.repeat};background-size:${vml.size};`;
  const inner = `<div ${classAttr}${rowAttrs} style="${bgCss}margin:0px auto;max-width:${emailWidth}px;"><div  style="line-height:0;font-size:0;"><table align="center" background="${escapedUrl}" border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" style="${bgCss}width:100%;" ><tbody><tr>${tdInner}</tr></tbody></table></div></div>`;
  return inOutlook
    ? `<!--[if mso | IE]><table align="center" border="0" cellpadding="0" cellspacing="0" class="${outlookClass}" role="presentation" style="width:${emailWidth}px;" width="${emailWidth}"${bgcolorAttr} ><tr><td style="line-height:0px;font-size:0px;mso-line-height-rule:exactly;">${vml.vmlOpen}<![endif]-->${inner}<!--[if mso | IE]>${vml.vmlClose}</td></tr></table><![endif]-->`
    : inner;
};

const rowEditorAttrs = (row: Row, context: CompileContext): string => {
  if (!context.preview?.editorIds) {
    return "";
  }
  const showOnAttr = row.props.showOn
    ? ` data-mq-show-on="${escapeAttribute(row.props.showOn)}"`
    : "";
  return ` data-mq-row-id="${escapeAttribute(row.id)}"${showOnAttr}`;
};

const wrapPhoneOnlyRow = (
  sectionHtml: string,
  isPhoneOnly: boolean,
  preview: CompileContext["preview"]
): string => {
  if (!isPhoneOnly || preview?.placeholders === true) {
    return sectionHtml;
  }
  const hiddenPhoneRow = `<div class="${SHOWN_ON_PHONES}" style="display:none;max-height:0;overflow:hidden;">${sectionHtml}</div>`;
  return (preview?.includeOutlookVml ?? true)
    ? `<!--[if !mso]><!-->${hiddenPhoneRow}<!--<![endif]-->`
    : hiddenPhoneRow;
};

const renderRow = (row: Row, context: CompileContext) => {
  const { backgroundImage, phone, reverseOnPhone, showOn } = row.props;
  const hiddenOnPhone = showOn === "desktop";
  const isPhoneOnly = showOn === "phone";
  if (hiddenOnPhone) {
    context.hasHiddenOnPhone = true;
  }
  if (isPhoneOnly) {
    context.hasPhoneOnlyRow = true;
  }

  const shared = stacksColumns(row);
  const reverse = Boolean(reverseOnPhone) && shared;
  const rtlSection = context.isRtl ? !reverse : reverse;
  const rawStyles = withoutBackgroundImageCss(rowStyles(row));
  const rowColor = rawStyles["background-color"];
  const solidRowColor =
    rowColor === undefined
      ? context.sectionDefaultBg
      : expandShortHex(solidBackground(rowColor, context.page));
  const effectiveRowColor = rowColor ?? context.style.emailBackgroundColor;
  const behindColumns =
    effectiveRowColor === undefined
      ? context.page
      : over(effectiveRowColor, context.page);

  const phoneName =
    !hiddenOnPhone &&
    phone &&
    phoneClass(context, boxPhoneRules(rawStyles, rowStyles(onPhone(row))));
  const rowClasses = joinClasses(hiddenOnPhone && HIDDEN_ON_PHONES, phoneName);
  const classAttr =
    rowClasses.length > 0 ? ` class="${rowClasses.join(" ")}"` : "";

  const emailWidth = context.settings.width;
  const inOutlook =
    !isPhoneOnly && (context.preview?.includeOutlookVml ?? true);
  const columnsHtml = renderRowColumns(row, context, {
    behindColumns,
    hasBackgroundImage: backgroundImage !== undefined,
    inOutlook,
    reverse,
    rowHiddenOnPhone: hiddenOnPhone,
    rowInnerWidth: innerWidth(row, emailWidth),
    rtlSection,
    shared,
  });

  const rowPadDecls = serializePaddings(rawStyles, ROW_PADDING_ORDER);
  const sectionDir = rtlSection ? "rtl" : "ltr";
  const tdInner = `<td style="direction:${sectionDir};font-size:0px;padding:0;${rowPadDecls}text-align:center;" >${columnsHtml}</td>`;
  const rowAttrs = rowEditorAttrs(row, context);
  const sectionHtml = renderSectionBox({
    backgroundImage,
    classAttr,
    emailWidth,
    inOutlook,
    mergeTagSyntax: context.mergeTagSyntax,
    outlookClass: outlookClasses(rowClasses),
    rowAttrs,
    solidRowColor,
    tdInner,
  });

  const baseOutput = wrapPhoneOnlyRow(
    sectionHtml,
    isPhoneOnly,
    context.preview
  );
  return wrapRowDynamic(baseOutput, row, context);
};

const renderFontTags = (urls: readonly string[]) =>
  `<!--[if !mso]><!-->${urls
    .map(
      (url) =>
        `<link href="${escapeAttribute(url)}" rel="stylesheet" type="text/css">`
    )
    .join("")}<style type="text/css"> ${urls
    .map((url) => `@import url(${url});`)
    .join(" ")} </style><!--<![endif]-->`;

const renderColumnMediaQueries = (widths: ReadonlySet<string>) => {
  if (widths.size === 0) {
    return "";
  }
  const standard = [...widths]
    .map(
      (width) =>
        `.${widthClassName(width)} { width:${width}% !important; max-width: ${width}%; }`
    )
    .join(" ");
  const moz = [...widths]
    .map(
      (width) =>
        `.moz-text-html .${widthClassName(width)} { width:${width}% !important; max-width: ${width}%; }`
    )
    .join(" ");
  return `<style type="text/css"> @media only screen and (min-width:480px) { ${standard} } </style><style media="screen and (min-width:480px)"> ${moz} </style>`;
};

const RESET_STYLES =
  '<style type="text/css"> #outlook a { padding:0; } body { margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%; } table, td { border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt; } img { border:0;height:auto;line-height:100%; outline:none;text-decoration:none;-ms-interpolation-mode:bicubic; } p { display:block;margin:13px 0; } </style>';

const FRAGMENT_RESET_STYLES =
  '<style type="text/css"> [data-mq-preview-root="true"] table, [data-mq-preview-root="true"] td { border-collapse:collapse; } [data-mq-preview-root="true"] img { border:0;height:auto;line-height:100%;outline:none;text-decoration:none; } [data-mq-preview-root="true"] p { display:block;margin:13px 0; } </style>';

const renderEmptyCanvasPlaceholder = (width: number) =>
  `<div data-mq-empty-canvas="true" style="margin:0 auto;max-width:${width}px;padding:32px 16px;text-align:center;font-family:system-ui,sans-serif;font-size:13px;color:#64748b;background-color:#f8fafc;border:1px dashed #cbd5e1;box-sizing:border-box;">Empty email — add a row or block</div>`;

const renderFragmentFontTags = (urls: readonly string[]) =>
  urls
    .map(
      (url) =>
        `<link href="${escapeAttribute(url)}" rel="stylesheet" type="text/css">`
    )
    .join("");

const MSO_HEAD_XML =
  '<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]--><!--[if lte mso 11]><style type="text/css"> .mj-outlook-group-fix { width:100% !important; } </style><![endif]-->';

const IMAGE_MOBILE_STYLE =
  '<style type="text/css"> @media only screen and (max-width:479px) { table.mj-full-width-mobile { width: 100% !important; } td.mj-full-width-mobile { width: auto !important; } } </style>';

/** Merges adjacent Outlook MSO conditional boundaries between sibling Rows. */
const joinRowSections = (parts: readonly string[]) => {
  let acc = "";
  for (const part of parts) {
    if (
      acc.endsWith("<![endif]-->") &&
      !acc.endsWith("<!--<![endif]-->") &&
      part.startsWith("<!--[if mso | IE]>")
    ) {
      acc = `${acc.slice(0, -"<![endif]-->".length)}${part.slice("<!--[if mso | IE]>".length)}`;
    } else {
      acc += part;
    }
  }
  return acc;
};

const buildPhoneStyleTag = (rows: readonly Row[], context: CompileContext) => {
  const phoneRules = [
    rows.some((row) => stacksColumns(row) && row.props.showOn !== "desktop")
      ? `.${SHARED_COLUMN} { max-width:100% !important; }`
      : "",
    context.hasHiddenOnPhone
      ? `.${HIDDEN_ON_PHONES} { display:none !important; }`
      : "",
    context.hasPhoneOnlyRow
      ? `.${SHOWN_ON_PHONES} { display:block !important; max-height:none !important; overflow:visible !important; }`
      : "",
    context.hasPhoneOnlyBlock
      ? `.${SHOWN_ON_PHONES_BLOCK} { display:table-row !important; }`
      : "",
    ...context.phoneRules,
  ].filter(Boolean);
  return phoneRules.length > 0
    ? `<style type="text/css"> @media only screen and (max-width:479px) { ${phoneRules.join(" ")} } </style>`
    : "";
};

const buildFontTags = (
  settings: EmailSettings,
  context: CompileContext,
  fragment = false
) => {
  const drawnIn = [
    settings.fontFamily,
    ...(context.hasHeading ? [context.headingFontFamily] : []),
  ].flatMap(fontFamilyNames);
  const fontUrls = [
    ...new Set(
      (settings.fonts ?? [])
        .filter(({ name }) =>
          drawnIn.some((family) => sameFontName(family, name))
        )
        .map(({ url }) => url)
    ),
  ];
  if (fontUrls.length === 0) {
    return "";
  }
  return fragment ? renderFragmentFontTags(fontUrls) : renderFontTags(fontUrls);
};

const renderDocumentBody = (
  rows: readonly Row[],
  settings: EmailSettings,
  context: CompileContext
) =>
  rows.length === 0 && context.preview?.placeholders
    ? renderEmptyCanvasPlaceholder(settings.width)
    : joinRowSections(rows.map((row) => renderRow(row, context)));

const renderFragmentPreview = (
  rows: readonly Row[],
  settings: EmailSettings,
  context: CompileContext,
  {
    bodyHtml,
    dir,
    escapedBg,
    lang,
  }: { bodyHtml: string; dir: string; escapedBg: string; lang: string }
) => {
  const fragmentHead = [
    FRAGMENT_RESET_STYLES,
    renderColumnMediaQueries(context.columnWidths),
    context.hasImage ? IMAGE_MOBILE_STYLE : "",
    buildPhoneStyleTag(rows, context),
    buildFontTags(settings, context, true),
  ].join("");
  return `${fragmentHead}<div data-mq-preview-root="true" aria-roledescription="email" role="article" lang="${lang}" dir="${dir}" style="word-spacing:normal;background-color:${escapedBg};">${bodyHtml}</div>`;
};

const compileDocument = (
  rawDocument: BlocksDocument,
  options: RenderEmailOptions,
  preview?: PreviewConfig
): string => {
  const {
    customBlocks,
    locale,
    mergeTagSyntax,
    persona,
    sampleValues,
    socialIconsUrl,
  } = options;
  const { document } = prepareDynamicDocument(rawDocument, {
    locale,
    persona,
    sampleValues,
  });
  const { rows, settings } = document;
  const style = settings.style ?? {};
  const isRtl = settings.direction === "rtl";
  const effectiveSyntax =
    mergeTagSyntax ?? settings.mergeTagSyntax ?? "handlebars";
  const page = over(settings.backgroundColor, WHITE);
  const pageBackground = expandShortHex(
    solidBackground(settings.backgroundColor, WHITE)
  );
  const sectionDefaultBg = style.emailBackgroundColor
    ? expandShortHex(solidBackground(style.emailBackgroundColor, page))
    : undefined;

  const context: CompileContext = {
    columnWidths: new Set(),
    customBlocks: resolveCustomBlockMap(customBlocks, BUILTIN_CUSTOM_BLOCKS),
    emitDynamic: preview === undefined && persona === undefined,
    fontFamily: settings.fontFamily,
    hasHeading: false,
    hasHiddenOnPhone: false,
    hasImage: false,
    hasPhoneOnlyBlock: false,
    hasPhoneOnlyRow: false,
    headingFontFamily: style.headingFontFamily ?? settings.fontFamily,
    isRtl,
    mergeTagSyntax: effectiveSyntax,
    page,
    phoneRules: [],
    preview,
    sampleValues: persona === undefined ? sampleValues : undefined,
    sectionDefaultBg,
    settings,
    socialIconsUrl,
    style,
  };

  const bodyHtml = renderDocumentBody(rows, settings, context);
  const lang = settings.language
    ? escapeAttribute(
        rewriteMergeTagsInString(settings.language, effectiveSyntax)
      )
    : "und";
  const dir = isRtl ? "rtl" : "auto";
  const bodyDirAttr = isRtl ? ' dir="rtl"' : "";
  const escapedBg = escapeAttribute(pageBackground);

  if (preview?.fragment) {
    return renderFragmentPreview(rows, settings, context, {
      bodyHtml,
      dir,
      escapedBg,
      lang,
    });
  }

  const preheaderText = settings.preheader
    ? rewriteMergeTagsInString(settings.preheader, effectiveSyntax)
    : undefined;
  const preheaderHtml = preheaderText
    ? `<div data-mq-preheader="true" style="display:none;font-size:1px;color:#ffffff;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">${escapeText(preheaderText)}${PREHEADER_PADDING}</div>`
    : "";

  const head = [
    "<title></title>",
    '<!--[if !mso]><!--><meta http-equiv="X-UA-Compatible" content="IE=edge"><!--<![endif]-->',
    '<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    RESET_STYLES,
    preview && !preview.includeOutlookVml ? "" : MSO_HEAD_XML,
    renderColumnMediaQueries(context.columnWidths),
    context.hasImage ? IMAGE_MOBILE_STYLE : "",
    buildPhoneStyleTag(rows, context),
    buildFontTags(settings, context),
  ].join("");

  return `<!doctype html><html lang="${lang}" dir="${dir}" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head>${head}</head><body${bodyDirAttr}  style="word-spacing:normal;background-color:${escapedBg};">${preheaderHtml}<div aria-roledescription="email" role="article" lang="${lang}" dir="${dir}" style="word-spacing:normal;background-color:${escapedBg};" >${bodyHtml}</div></body></html> `;
};

/** Compiles a validated `BlocksDocument` directly into email-client HTML. */
export const compileDocumentToHtml = (
  rawDocument: BlocksDocument,
  options: RenderEmailOptions = {}
): string => compileDocument(rawDocument, options);

/**
 * Compiles a validated `BlocksDocument` into browser-ready preview HTML for
 * custom editors (never emits raw ESP tags inside tables, optionally adds
 * `data-mq-*` IDs and clickable placeholders for empty canvas/Columns/Blocks).
 */
export const compileDocumentToPreviewHtml = (
  rawDocument: BlocksDocument,
  options: RenderPreviewOptions = {}
): string =>
  compileDocument(rawDocument, options, {
    device: options.device ?? "desktop",
    editorIds: options.editorIds ?? true,
    fragment: options.fragment ?? false,
    includeOutlookVml: options.includeOutlookVml ?? false,
    placeholders: options.placeholders ?? true,
  });
