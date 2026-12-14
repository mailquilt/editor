import {
  BUILTIN_CUSTOM_BLOCKS,
  loadBlocksDocument,
  MailQuiltError,
  sanitizeEmailHtml,
} from "@mailquilt/core";
import type {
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
  DYNAMIC_MARKER_PREFIX,
  formatConditionWrapper,
  formatLoopWrapper,
  prepareDynamicDocument,
  rewriteMergeTagsInString,
} from "./dynamic-render.js";
import type { DynamicWrapperPair } from "./dynamic-render.js";
import { escapeAttribute, escapeText } from "./escape.js";
import {
  BOXED_BLOCK,
  COLUMN_BG,
  HIDDEN_ON_PHONES,
  PHONE_ONLY,
  PHONE_VALUES,
  ROUNDED_COLUMN,
  SHARED_COLUMN,
  SHOWN_ON_PHONES,
  SHOWN_ON_PHONES_BLOCK,
  VIDEO_LINE,
} from "./finish-html.js";
import type { ColumnBackground } from "./finish-html.js";
import { socialIconUrl } from "./social-icons.js";
import {
  headingToHtml,
  listIndent,
  plainTextToHtml,
  richTextToHtml,
} from "./text-to-html.js";
import type { TextCss } from "./text-to-html.js";

// An email as MJML: its settings, Rows, Columns and Blocks, with each Block's
// text written by `text-to-html.ts`.

/** MJML's attributes share their CSS names, apart from this one. */
const mjmlAttributes = (styles: Record<string, string>) =>
  Object.entries(styles)
    .map(
      ([name, value]) =>
        ` ${name === "text-align" ? "align" : name}="${escapeAttribute(value)}"`
    )
    .join("");

const linkAttribute = (href: string | undefined) =>
  href === undefined ? "" : ` href="${escapeAttribute(href)}"`;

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

/** What every Block is rendered with. */
interface BlockContext {
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>;
  dynamicWrappers: DynamicWrapperPair[];
  emitDynamic: boolean;
  fontFamily: string;
  hasHeading: boolean;
  hasHiddenOnPhone: boolean;
  hasPhoneOnlyBlock: boolean;
  hasPhoneOnlyRow: boolean;
  headingFontFamily: string;
  isRtl: boolean;
  mergeTagSyntax: MergeTagSyntax;
  page: Rgba;
  sampleValues: Readonly<Record<string, string>> | undefined;
  settings: EmailSettings;
  socialIconsUrl: string | undefined;
  style: EmailStyle;
  /**
   * Each Box's border and corners, in the order MJML writes their Blocks, for
   * `finishHtml`, as MJML has no attribute for them on a Block.
   */
  boxes: string[];
  /**
   * Each Column's background image, in the order MJML writes their Columns, for
   * `finishHtml`, as MJML's `<mj-column>` has no `background-url` attribute.
   */
  columnBackgrounds: ColumnBackground[];
  /**
   * Each Video's line under its picture, in the order MJML writes their
   * Blocks, for `finishHtml`, as MJML's image has nothing under it.
   */
  videoLines: string[];
  /** The email's Phone values, as CSS rules for its phone media query. */
  phoneRules: string[];
}

/** The CSS properties whose value differs on a phone, as `!important` rules. */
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

const PADDING = [
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
] as const;

/**
 * A class for something with Phone values, whose rules, from `rules` given
 * that class's selector, join the email's phone media query. Nothing for
 * something without any, or whose Phone values change nothing.
 */
const phoneClass = (
  context: BlockContext,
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

/**
 * The padding a Social or Menu Block's cell has, less what its icons or links
 * keep around them, or none for a Block whose cell has its Box's padding.
 */
const ownPadding = ({ props, type }: Pick<Block, "props" | "type">) => {
  if (type === "social") {
    return socialIcons(props as BlockProps["social"]).blockPadding;
  }
  return type === "menu"
    ? menuLinks(props as BlockProps["menu"]).blockPadding
    : undefined;
};

/** A rule, or none while it has nothing to set. */
const rule = (selector: string, declarations: string) =>
  declarations ? [`${selector} { ${declarations} }`] : [];

/** Phone alignment CSS rules for a Block whose alignment differs on phones. */
const phoneAlignRules = (
  block: Block,
  selector: string,
  desktopLook: Record<string, string>,
  phoneLook: Record<string, string>
): string[] => {
  // MJML defaults `<mj-image>` to centered when `align` is omitted.
  const desktopAlign =
    desktopLook["text-align"] ??
    (block.type === "image" ? "center" : undefined);
  const phoneAlign =
    phoneLook["text-align"] ?? (block.type === "image" ? "center" : undefined);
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

/**
 * A Block's Phone values as rules: its padding on its cell, a Social or Menu
 * Block's as its icons or links take it; its font size and line height on what's inside;
 * its alignment; a Spacer's height; and an Image's width, which stops at its
 * Column's as on a desktop.
 */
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
      ...phoneAlignRules(block, selector, desktopLook, phoneLook),
      // A List's indent follows the font size, as on the canvas.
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

/** A Row's or Column's padding on a phone, on the cell inside it. */
const boxPhoneRules =
  (desktop: Record<string, string>, phone: Record<string, string>) =>
  (selector: string) =>
    rule(
      `${selector} > table > tbody > tr > td`,
      changedOnPhone(desktop, phone, PADDING)
    );

/**
 * What only phones show, between markers `finishHtml` turns into markup that
 * hides it everywhere else, Outlook on Windows included.
 */
const phonesOnly = (kind: "block" | "row", mjml: string) =>
  `<mj-raw><!--${PHONE_ONLY}${kind}--></mj-raw>${mjml}<mj-raw><!--/${PHONE_ONLY}${kind}--></mj-raw>`;

/** The `css-class` attribute for these classes, or none. */
const classAttribute = (...classes: (string | false | undefined)[]) => {
  const names = classes.filter(Boolean);
  return names.length > 0 ? ` css-class="${names.join(" ")}"` : "";
};

/**
 * A Block's Box as MJML's attributes: its padding and background. Its border
 * and corners go to `finishHtml`, with a class that marks where. A Social
 * or Menu Block's padding is its own, as its icons or links take part of it.
 */
const boxAttributes = (
  block: Block,
  context: BlockContext,
  rowHiddenOnPhone: boolean,
  /** One more class, after the Box's, for `finishHtml`. */
  marker?: string
) => {
  const { boxes, style } = context;
  const {
    border,
    "border-radius": corners,
    "background-color": background,
    ...padding
  } = blockBoxStyles(block);
  const rest = [
    border === undefined ? "" : `border:${border};`,
    corners === undefined ? "" : `border-radius:${corners};`,
  ].join("");
  if (rest) {
    boxes.push(rest);
  }
  const blockHiddenOnPhone =
    (block.props as { showOn?: string }).showOn === "desktop";
  if (blockHiddenOnPhone) {
    context.hasHiddenOnPhone = true;
  }
  const hiddenOnPhone = rowHiddenOnPhone || blockHiddenOnPhone;
  // The Box's class first, as `finishHtml` finds it by its start.
  const classes = classAttribute(
    rest && BOXED_BLOCK,
    marker,
    blockHiddenOnPhone && HIDDEN_ON_PHONES,
    !hiddenOnPhone &&
      "phone" in block.props &&
      phoneClass(context, blockPhoneRules(block, style, context.isRtl))
  );
  return (
    mjmlAttributes({
      ...(ownPadding(block) === undefined ? padding : {}),
      ...(background === undefined
        ? {}
        : { "container-background-color": background }),
    }) + classes
  );
};

const socialLinksWithUrl = (links: BlockProps["social"]["links"]) =>
  links.filter(
    (link): link is typeof link & { url: string } => link.url !== undefined
  );

/**
 * Each link that has a URL, as an icon with the network's name as its alt text.
 * Each icon's image is given, so MJML loads none from Mailjet.
 */
const socialToMjml = (
  props: BlockProps["social"],
  links: ReturnType<typeof socialLinksWithUrl>,
  attributes: string,
  { socialIconsUrl }: BlockContext
) => {
  const { blockPadding, iconPadding, size, style } = socialIcons(props);
  const icons = links.map(({ network, url }) => {
    const label = SOCIAL_NETWORKS[network];
    return `<mj-social-element alt="${escapeAttribute(label)}" href="${escapeAttribute(url)}" padding="${iconPadding}px" src="${escapeAttribute(socialIconUrl(network, style, socialIconsUrl))}"></mj-social-element>`;
  });
  return `<mj-social${attributes} icon-size="${size}px" mode="horizontal" padding="${blockPadding}">${icons.join("")}</mj-social>`;
};

/**
 * Each link that has a label and a URL, in a row that wraps, with half the gap
 * on either side of each. A space between links keeps their words apart where
 * an inbox shows the email's first words, and the row's font size of 0, which
 * a phone's font size can't change, keeps it from widening the gap. Outlook on
 * Windows ignores an inline link's padding, so there, as in MJML's navbar,
 * each link is a cell of a table.
 */
const menuToMjml = (
  { blockPadding, linkPadding, shown }: ReturnType<typeof menuLinks>,
  attributes: string,
  {
    color,
    "font-size": fontSize,
    "line-height": lineHeight,
    "text-align": align,
  }: Record<string, string>,
  fontFamily: string,
  isRtl: boolean
) => {
  const dirAttr = isRtl ? ' dir="rtl"' : "";
  const dirStyle = isRtl ? "direction:rtl;" : "";
  const cell = `padding:0px ${linkPadding}px;`;
  const links = shown.map(
    ({ label, url }) =>
      `<a href="${escapeAttribute(url)}" target="_blank" style="${escapeAttribute(`display:inline-block;color:${color};font-family:${fontFamily};font-size:${fontSize};line-height:${lineHeight};text-decoration:none;word-break:break-word;overflow-wrap:anywhere;${cell}`)}">${plainTextToHtml(label)}</a>`
  );
  return `<mj-text${attributes} padding="${blockPadding}"><div${dirAttr} style="font-size:0px !important;line-height:0px !important;${dirStyle}"><!--[if mso | IE]><table${dirAttr} role="presentation" border="0" cellpadding="0" cellspacing="0" align="${align}"><tr><td style="${cell}"><![endif]-->${links.join(` <!--[if mso | IE]></td><td style="${cell}"><![endif]-->`)}<!--[if mso | IE]></td></tr></table><![endif]--></div></mj-text>`;
};

/**
 * A Video's line under its picture: a play mark, which screen readers skip,
 * and its words, in one link to the video. The mark is text, a ▶ kept from
 * becoming an emoji, in white or black on a round cell of the line's color,
 * which Outlook on Windows draws square.
 */
const videoLine = (
  props: BlockProps["video"],
  url: string,
  {
    color,
    "font-size": fontSize,
    "line-height": lineHeight,
  }: Record<string, string>,
  fontFamily: string
) =>
  `<tr><td align="center" style="padding:12px 0px 0px 0px;"><a href="${escapeAttribute(url)}" style="${escapeAttribute(`color:${color};font-family:${fontFamily};font-size:${fontSize};line-height:${lineHeight};text-decoration:none;`)}" target="_blank"><span aria-hidden="true" style="${escapeAttribute(`display:inline-block;width:24px;height:24px;border-radius:12px;background-color:${color};color:${playMarkColor(color as string, props.boxBackgroundColor)};font-size:10px;line-height:24px;text-align:center;vertical-align:middle;`)}">&#9654;&#65038;</span>&nbsp;&nbsp;<span style="text-decoration:underline;vertical-align:middle;word-break:break-word;overflow-wrap:anywhere;">${plainTextToHtml(videoLabel(props))}</span></a></td></tr>`;

/**
 * A Video as an image linked to it, the drawn copy while the play button is on
 * the picture, with its line under it, which `finishHtml` adds from
 * `videoLines`, marked by its class.
 */
const videoToMjml = (
  block: Extract<Block, { type: "video" }>,
  shown: NonNullable<ReturnType<typeof videoShown>>,
  context: BlockContext,
  blockCss: Record<string, string>,
  rowHiddenOnPhone: boolean
) => {
  if (shown.line) {
    context.videoLines.push(
      videoLine(block.props, shown.url, blockCss, context.fontFamily)
    );
  }
  const attributes = boxAttributes(
    block,
    context,
    rowHiddenOnPhone,
    shown.line ? VIDEO_LINE : undefined
  );
  return `<mj-image${attributes} alt="${escapeAttribute(videoAlt(block.props))}" href="${escapeAttribute(shown.url)}" src="${escapeAttribute(shown.picture)}"></mj-image>`;
};

/**
 * An email-client-safe data table with inline styles on every `<th>` and `<td>`,
 * preserving Merge Tags while escaping HTML in cell text.
 */
const tableToMjml = (
  props: BlockProps["table"],
  attributes: string,
  blockCss: Record<string, string>,
  { fontFamily, isRtl, style }: BlockContext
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
        return `<${tag}${scope} align="${align}" style="${escapeAttribute(`${baseCell}${extraStyle}text-align:${align};`)}">${plainTextToHtml(text)}</${tag}>`;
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

  return `<mj-text${attributes}><table${dirAttr} role="table" cellpadding="0" cellspacing="0" border="0" width="100%" style="${escapeAttribute(`border-collapse:collapse;width:100%;font-family:${fontFamily};font-size:${fontSize};line-height:${lineHeight};${dirStyle}`)}">${thead}${tbody}</table></mj-text>`;
};

const htmlBlockToMjml = (
  block: Extract<Block, { type: "html" }>,
  context: BlockContext,
  rowHiddenOnPhone: boolean
) => {
  const sanitized = sanitizeEmailHtml(block.props.html);
  return sanitized.trim() === ""
    ? ""
    : `<mj-text${boxAttributes(block, context, rowHiddenOnPhone)}>${sanitized}</mj-text>`;
};

const customBlockToMjml = (
  block: Extract<Block, { type: "custom" }>,
  context: BlockContext,
  rowHiddenOnPhone: boolean
) => {
  const definition = context.customBlocks.get(block.props.customType);
  if (!definition) {
    return "";
  }
  const rendered = definition.renderHtml(block.props.data, {
    device: "desktop",
    sampleValues: context.sampleValues,
    settings: context.settings,
    style: context.style,
  });
  const sanitized = sanitizeEmailHtml(rendered);
  return sanitized.trim() === ""
    ? ""
    : `<mj-text${boxAttributes(block, context, rowHiddenOnPhone)}>${sanitized}</mj-text>`;
};

const wrapDynamic = (
  mjml: string,
  pair: DynamicWrapperPair | undefined,
  context: BlockContext
) => {
  if (!pair) {
    return mjml;
  }
  const index = context.dynamicWrappers.push(pair) - 1;
  return `<mj-raw><!--${DYNAMIC_MARKER_PREFIX}open:${index}--></mj-raw>${mjml}<mj-raw><!--${DYNAMIC_MARKER_PREFIX}close:${index}--></mj-raw>`;
};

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

/**
 * A Block as MJML, wherever it shows. Blocks omitted until they have content
 * return `""` before allocating Box or Phone CSS state. The casts are safe, as
 * core's styles for a type always set the same properties.
 */
const blockMjml = (
  block: Block,
  context: BlockContext,
  rowHiddenOnPhone: boolean
) => {
  const { fontFamily, headingFontFamily, isRtl, mergeTagSyntax, style } =
    context;
  const textOpts = {
    direction: context.settings.direction,
    mergeTagSyntax,
  };
  const attributesFor = (blockCss: Record<string, string>) =>
    mjmlAttributes(blockCss) + boxAttributes(block, context, rowHiddenOnPhone);
  switch (block.type) {
    case "text": {
      const textCss = withRtlDefaultAlign(
        block,
        blockStyles(block, style),
        isRtl
      ) as TextCss;
      return `<mj-text${attributesFor(textCss)}>${richTextToHtml(block.props.content, fontFamily, textCss, linkColor(block.props, style, textCss.color), textOpts)}</mj-text>`;
    }
    case "heading": {
      context.hasHeading = true;
      const textCss = withRtlDefaultAlign(
        block,
        blockStyles(block, style),
        isRtl
      ) as TextCss;
      return `<mj-text${attributesFor(textCss)}>${headingToHtml(block.props, headingFontFamily, textCss, linkColor(block.props, style, textCss.color), textOpts)}</mj-text>`;
    }
    case "button": {
      const { href, label } = block.props;
      const formattedLabel = rewriteMergeTagsInString(label, mergeTagSyntax);
      const formattedHref =
        href === undefined
          ? undefined
          : rewriteMergeTagsInString(href, mergeTagSyntax);
      return `<mj-button${attributesFor(blockStyles(block, style))}${linkAttribute(formattedHref)}>${plainTextToHtml(formattedLabel)}</mj-button>`;
    }
    case "image": {
      const { alt = "", href, src } = block.props;
      // Until it has a URL, there's no image, and a link would have nothing in it.
      if (src === undefined) {
        return "";
      }
      return `<mj-image${attributesFor(blockStyles(block, style))} alt="${escapeAttribute(alt)}" src="${escapeAttribute(src)}"${linkAttribute(href)}></mj-image>`;
    }
    case "divider": {
      return `<mj-divider${attributesFor(blockStyles(block, style))}></mj-divider>`;
    }
    case "spacer": {
      return `<mj-spacer${attributesFor(blockStyles(block, style))}></mj-spacer>`;
    }
    case "social": {
      const links = socialLinksWithUrl(block.props.links);
      // As an Image without a URL, until a link has one.
      if (links.length === 0) {
        return "";
      }
      return socialToMjml(
        block.props,
        links,
        attributesFor(blockStyles(block, style)),
        context
      );
    }
    case "menu": {
      const menu = menuLinks(block.props);
      if (menu.shown.length === 0) {
        return "";
      }
      const blockCss = withRtlDefaultAlign(
        block,
        blockStyles(block, style),
        isRtl
      );
      return menuToMjml(
        menu,
        attributesFor(blockCss),
        blockCss,
        fontFamily,
        isRtl
      );
    }
    case "video": {
      const shown = videoShown(block.props);
      if (!shown) {
        return "";
      }
      return videoToMjml(
        block,
        shown,
        context,
        blockStyles(block, style),
        rowHiddenOnPhone
      );
    }
    case "html": {
      return htmlBlockToMjml(block, context, rowHiddenOnPhone);
    }
    case "table": {
      const blockCss = withRtlDefaultAlign(
        block,
        blockStyles(block, style),
        isRtl
      );
      return tableToMjml(
        block.props,
        attributesFor(blockCss),
        blockCss,
        context
      );
    }
    case "custom": {
      return customBlockToMjml(block, context, rowHiddenOnPhone);
    }
    // Never reached, as core checked each Block's type. A type this doesn't
    // handle fails to compile here.
    default: {
      const unknown: never = block;
      throw new Error(`Can't render unknown Block ${JSON.stringify(unknown)}`);
    }
  }
};

/**
 * A Block as MJML, between markers that hide it everywhere but on phones when
 * it's for phones only. A Block the email leaves out, such as an Image without
 * a URL, has no Box either.
 */
const blockToMjml = (
  block: Block,
  context: BlockContext,
  rowHiddenOnPhone: boolean
) => {
  const mjml = blockMjml(block, context, rowHiddenOnPhone);
  if (!mjml) {
    return "";
  }
  let output = mjml;
  if (block.props.showOn === "phone") {
    if (!rowHiddenOnPhone) {
      context.hasPhoneOnlyBlock = true;
    }
    output = phonesOnly("block", output);
  }
  if (context.emitDynamic && block.props.condition) {
    output = wrapDynamic(
      output,
      formatConditionWrapper(block.props.condition, context.mergeTagSyntax),
      context
    );
  }
  return output;
};

/** Strips CSS background-image keys that MJML does not accept as raw attributes. */
const withoutBackgroundImageCss = ({
  "background-image": _image,
  "background-position": _position,
  "background-repeat": _repeat,
  "background-size": _size,
  ...rest
}: Record<string, string>) => rest;

const columnToMjml = (
  column: Column,
  context: BlockContext,
  shared: boolean,
  rowHiddenOnPhone: boolean,
  behindColumn: Rgba,
  rowInnerWidth: number
) => {
  const { blocks, props, width } = column;
  const { backgroundColor, backgroundImage, phone, verticalAlign } = props;
  const styles = withoutBackgroundImageCss(columnStyles(column));
  const phoneName =
    !rowHiddenOnPhone &&
    phone &&
    phoneClass(context, boxPhoneRules(styles, columnStyles(onPhone(column))));
  const hasBackgroundImage = backgroundImage !== undefined;
  if (hasBackgroundImage) {
    context.columnBackgrounds.push({
      fallbackColor:
        backgroundColor === undefined
          ? undefined
          : solidBackground(backgroundColor, behindColumn),
      position: backgroundImage.position ?? BACKGROUND_IMAGE_DEFAULTS.position,
      repeat: backgroundImage.repeat ?? BACKGROUND_IMAGE_DEFAULTS.repeat,
      size: backgroundImage.size ?? BACKGROUND_IMAGE_DEFAULTS.size,
      url: backgroundImage.url,
      widthPx: Math.max(1, Math.floor((rowInnerWidth * width) / 100)),
    });
  }
  const attributes = mjmlAttributes({
    // The cell its padding or background image goes on, which MJML adds only for padding.
    ...((phoneName || hasBackgroundImage) &&
    !PADDING.some((side) => side in styles)
      ? { padding: "0px" }
      : {}),
    ...styles,
    ...(verticalAlign === undefined ? {} : { "vertical-align": verticalAlign }),
  });
  const rendered = blocks.map((block) =>
    blockToMjml(block, context, rowHiddenOnPhone)
  );
  // A Block the email leaves out has no Box to round.
  const rounded = blocks.some(
    (block, index) =>
      rendered[index] !== "" &&
      blockBoxStyles(block)["border-radius"] !== undefined
  );
  // In this order, as `finishHtml` finds them by it.
  const classes = classAttribute(
    rounded && ROUNDED_COLUMN,
    shared && SHARED_COLUMN,
    hasBackgroundImage && COLUMN_BG,
    phoneName
  );
  return `<mj-column width="${width}%"${attributes}${classes}>${rendered.join("")}</mj-column>`;
};

/**
 * Columns that share a Row stack on phones unless the Row keeps them side by
 * side, which puts them in MJML's group, with their widths inline (ADR 0005).
 */
const stacksColumns = ({ columns, props }: Row) =>
  columns.length > 1 && props.stackOnPhone !== false;

const wrapRowDynamic = (output: string, row: Row, context: BlockContext) => {
  if (!context.emitDynamic) {
    return output;
  }
  let wrapped = output;
  if (row.props.loop) {
    wrapped = wrapDynamic(
      wrapped,
      formatLoopWrapper(row.props.loop, context.mergeTagSyntax),
      context
    );
  }
  if (row.props.condition) {
    wrapped = wrapDynamic(
      wrapped,
      formatConditionWrapper(row.props.condition, context.mergeTagSyntax),
      context
    );
  }
  return wrapped;
};

const rowToMjml = (row: Row, context: BlockContext) => {
  const { backgroundImage, phone, reverseOnPhone, showOn, stackOnPhone } =
    row.props;
  const hiddenOnPhone = showOn === "desktop";
  if (hiddenOnPhone) {
    context.hasHiddenOnPhone = true;
  }
  if (showOn === "phone") {
    context.hasPhoneOnlyRow = true;
  }
  const shared = stacksColumns(row);
  const reverse = Boolean(reverseOnPhone) && shared;
  const rtlSection = context.isRtl ? !reverse : reverse;
  const rawStyles = withoutBackgroundImageCss(rowStyles(row));
  const rowColor = rawStyles["background-color"];
  const effectiveRowColor = rowColor ?? context.style.emailBackgroundColor;
  const behindColumns =
    effectiveRowColor === undefined
      ? context.page
      : over(effectiveRowColor, context.page);
  const styles: Record<string, string> = {
    ...(rowColor === undefined
      ? rawStyles
      : {
          ...rawStyles,
          "background-color": solidBackground(rowColor, context.page),
        }),
    ...(backgroundImage === undefined
      ? {}
      : {
          "background-position":
            backgroundImage.position ?? BACKGROUND_IMAGE_DEFAULTS.position,
          "background-repeat":
            backgroundImage.repeat ?? BACKGROUND_IMAGE_DEFAULTS.repeat,
          "background-size":
            backgroundImage.size ?? BACKGROUND_IMAGE_DEFAULTS.size,
          "background-url": backgroundImage.url,
        }),
    ...(rtlSection ? { direction: "rtl" } : {}),
  };
  const classes = classAttribute(
    hiddenOnPhone && HIDDEN_ON_PHONES,
    !hiddenOnPhone &&
      phone &&
      phoneClass(context, boxPhoneRules(styles, rowStyles(onPhone(row))))
  );
  const orderedColumns = reverse ? row.columns.toReversed() : row.columns;
  const rowWidth = innerWidth(row, context.settings.width);
  const columns = orderedColumns
    .map((column) =>
      columnToMjml(
        column,
        context,
        shared,
        hiddenOnPhone,
        behindColumns,
        rowWidth
      )
    )
    .join("");
  const section = `<mj-section${mjmlAttributes(styles)}${classes}>${stackOnPhone === false ? `<mj-group>${columns}</mj-group>` : columns}</mj-section>`;
  const baseOutput = showOn === "phone" ? phonesOnly("row", section) : section;
  return wrapRowDynamic(baseOutput, row, context);
};

/** The room a Row leaves its Columns, inside its padding. */
const innerWidth = ({ props }: Row, emailWidth: number) => {
  const { paddingLeft = 0, paddingRight = 0 } = props;
  return emailWidth - paddingLeft - paddingRight;
};

/**
 * The tags that load web fonts, written as MJML writes them for an `mj-font`,
 * which loads a font only where it finds the name in the body's HTML, so one
 * used only by a Video's line, which `finishHtml` writes after, would be left
 * out. Each unique stylesheet URL is loaded once; `<link href>` escapes HTML
 * attributes such as `&`, while `@import url()` writes the validated URL as it
 * is, where `&amp;` would stay `&amp;`. Core checked that it holds nothing to
 * end either.
 */
const fontTags = (urls: readonly string[]) =>
  `<mj-raw><!--[if !mso]><!-->${urls.map((url) => `<link href="${escapeAttribute(url)}" rel="stylesheet" type="text/css">`).join("")}<style type="text/css"> ${urls.map((url) => `@import url(${url});`).join(" ")} </style><!--<![endif]--></mj-raw>`;

/** Builds MJML from a document already accepted by `loadDocument`. */
export const documentToMjml = (
  rawDocument: BlocksDocument,
  {
    customBlocks,
    locale,
    mergeTagSyntax,
    persona,
    sampleValues,
    socialIconsUrl,
  }: RenderEmailOptions = {}
) => {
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
  const pageBackground = solidBackground(settings.backgroundColor, WHITE);
  const context: BlockContext = {
    boxes: [],
    columnBackgrounds: [],
    customBlocks: resolveCustomBlockMap(customBlocks, BUILTIN_CUSTOM_BLOCKS),
    dynamicWrappers: [],
    emitDynamic: persona === undefined,
    hasHeading: false,
    hasHiddenOnPhone: false,
    hasPhoneOnlyBlock: false,
    hasPhoneOnlyRow: false,
    isRtl,
    mergeTagSyntax: effectiveSyntax,
    page,
    phoneRules: [],
    sampleValues: persona === undefined ? sampleValues : undefined,
    settings,
    videoLines: [],
    fontFamily: settings.fontFamily,
    headingFontFamily: style.headingFontFamily ?? settings.fontFamily,
    socialIconsUrl,
    style,
  };
  // Behind every Row, unless a Row sets its own.
  const sectionColor = style.emailBackgroundColor
    ? ` background-color="${escapeAttribute(solidBackground(style.emailBackgroundColor, page))}"`
    : "";
  const body = rows.map((row) => rowToMjml(row, context)).join("");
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
  const phoneStyles =
    phoneRules.length > 0
      ? `<mj-style>@media only screen and (max-width:479px) { ${phoneRules.join(" ")} }</mj-style>`
      : "";
  const language = settings.language
    ? ` lang="${escapeAttribute(settings.language)}"`
    : "";
  const dirAttr = isRtl ? ' dir="rtl"' : "";
  const preheaderText = settings.preheader
    ? rewriteMergeTagsInString(settings.preheader, effectiveSyntax)
    : undefined;
  const preheader = preheaderText
    ? `<mj-preview>${escapeText(preheaderText)}</mj-preview>`
    : "";
  // Only the fonts the email is drawn in, by whole name, as MJML would load
  // Inter for a font-family naming Inter Tight. The heading font draws only
  // Headings.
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
  const fonts = fontUrls.length > 0 ? fontTags(fontUrls) : "";
  const mjml = `<mjml${language}${dirAttr}>
  <mj-head>
    ${preheader}
    ${fonts}
    ${phoneStyles}
    <mj-attributes>
      <mj-all font-family="${escapeAttribute(settings.fontFamily)}" />
      <mj-section padding="0"${sectionColor} />
      <mj-text padding="${EMAIL_LOOK.blockPadding}" />
      <mj-button font-size="${EMAIL_LOOK.fontSize}" line-height="${EMAIL_LOOK.lineHeight}" padding="${EMAIL_LOOK.blockPadding}" />
      <mj-image padding="${EMAIL_LOOK.blockPadding}" />
      <mj-divider padding="${EMAIL_LOOK.blockPadding}" />
      <mj-social padding="${EMAIL_LOOK.blockPadding}" />
      <mj-social-element border-radius="0" />
    </mj-attributes>
  </mj-head>
  <mj-body background-color="${escapeAttribute(pageBackground)}" width="${settings.width}px">
    ${body}
  </mj-body>
</mjml>`;
  // In the order MJML writes the Columns, for `finishHtml`.
  const sharedRowWidths = rows
    .filter(stacksColumns)
    .flatMap((row) => row.columns.map(() => innerWidth(row, settings.width)));
  return {
    boxes: context.boxes,
    columnBackgrounds: context.columnBackgrounds,
    direction: settings.direction,
    dynamicWrappers: context.dynamicWrappers,
    mjml,
    sharedRowWidths,
    videoLines: context.videoLines,
  };
};

/** Throws `MailQuiltError` if the document can't be trusted, and renders migrated older ones. */
export const toMjml = (document: unknown, options: RenderEmailOptions = {}) => {
  const loaded = loadBlocksDocument(document);
  if (!loaded.ok) {
    throw new MailQuiltError(loaded.code, loaded.reason);
  }
  return documentToMjml(loaded.document, options);
};
