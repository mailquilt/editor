import type { Block, Column, EmailSettings, Row } from "@mailquilt/core";
import { parseDocument } from "htmlparser2";

import { warnIfEspCssUrls } from "./esp.js";
import {
  clampRowColumns,
  createFallbackBlock,
  createId,
  createImageBlock,
  finalizeImportedDocument,
  htmlFragmentToHeadingText,
  htmlFragmentToRichText,
  isRecord,
  nodeTextContent,
  normalizeColor,
  normalizeSocialNetwork,
  parseAlign,
  parseBorderRadius,
  parseBorderShorthand,
  parseEmailWidth,
  parseFontSize,
  parseJsonObjectInput,
  parsePx,
  parseSidePaddingFromStyle,
  sanitizeFontFamily,
  sanitizeImageUrl,
  sanitizeLinkUrl,
} from "./helpers.js";
import type { PaddingProps, SocialNetworkKey } from "./helpers.js";
import { ImportError } from "./types.js";
import type { ImportOptions, ImportResult, ImportWarning } from "./types.js";

export { ImportError } from "./types.js";
export type {
  ImportErrorCode,
  ImportFormat,
  ImportOptions,
  ImportResult,
  ImportWarning,
  ImportWarningCode,
} from "./types.js";

const toStyleRecord = (raw: unknown): Record<string, string> => {
  if (!isRecord(raw)) {
    return {};
  }
  const styles: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string" || typeof value === "number") {
      styles[key.toLowerCase()] = String(value);
    }
  }
  return styles;
};

const stripHtmlToText = (html: string): string => {
  const dom = parseDocument(html);
  return dom.children
    .map(nodeTextContent)
    .join(" ")
    .replaceAll(/\s+/gu, " ")
    .trim();
};

const parseBeefreeHeadingLevel = (raw: unknown): 1 | 2 | 3 => {
  if (typeof raw === "string") {
    const match = /^h(?<lvl>[1-6])$/iu.exec(raw.trim());
    if (match?.groups?.lvl) {
      const level = Number(match.groups.lvl);
      if (level <= 1) {
        return 1;
      }
      if (level === 2) {
        return 2;
      }
      return 3;
    }
  }
  return 1;
};

const firstString = (...values: unknown[]): string => {
  for (const value of values) {
    if (typeof value === "string") {
      return value;
    }
  }
  return "";
};

const firstRecord = (...values: unknown[]): Record<string, unknown> => {
  for (const value of values) {
    if (isRecord(value)) {
      return value;
    }
  }
  return {};
};

interface BeefreeModuleContext {
  readonly descriptor: Record<string, unknown>;
  readonly options: ImportOptions;
  readonly padding: PaddingProps;
  readonly path: string;
  readonly warnings: ImportWarning[];
}

const mapBeefreeHeading = ({
  descriptor,
  options,
  padding,
  path,
  warnings,
}: BeefreeModuleContext): Block => {
  const heading = firstRecord(descriptor.heading, descriptor.title);
  const style = toStyleRecord(heading.style);
  const html = firstString(heading.text, heading.html);
  const align = parseAlign(style["text-align"]);
  const color = normalizeColor(style.color);
  const fontSize = parseFontSize(style["font-size"]);
  return {
    id: createId(),
    props: {
      ...padding,
      ...(align === undefined ? {} : { align }),
      ...(color === undefined ? {} : { color }),
      content: htmlFragmentToHeadingText(
        html,
        warnings,
        path,
        options.normalizeMergeTags === true
      ),
      ...(fontSize === undefined ? {} : { fontSize }),
      level: parseBeefreeHeadingLevel(heading.title ?? heading.tag),
    },
    type: "heading",
  };
};

const mapBeefreeText = ({
  descriptor,
  options,
  padding,
  path,
  warnings,
}: BeefreeModuleContext): Block => {
  const container = firstRecord(
    descriptor.paragraph,
    descriptor.text,
    descriptor.list
  );
  const style = toStyleRecord(container.style);
  const html = firstString(container.html, container.text);
  const align = parseAlign(style["text-align"]);
  const color = normalizeColor(style.color);
  const fontSize = parseFontSize(style["font-size"]);
  return {
    id: createId(),
    props: {
      ...padding,
      ...(align === undefined ? {} : { align }),
      ...(color === undefined ? {} : { color }),
      content: htmlFragmentToRichText(
        html,
        warnings,
        path,
        options.normalizeMergeTags === true
      ),
      ...(fontSize === undefined ? {} : { fontSize }),
    },
    type: "text",
  };
};

const mapBeefreeButton = ({
  descriptor,
  options,
  padding,
  path,
  warnings,
}: BeefreeModuleContext): Block => {
  const button = firstRecord(descriptor.button);
  const style = toStyleRecord(button.style);
  const rawLabel = stripHtmlToText(firstString(button.label, button.text));
  const href = sanitizeLinkUrl(
    button.href,
    warnings,
    path,
    options.normalizeMergeTags === true
  );
  const backgroundColor = normalizeColor(style["background-color"], {
    solidOnly: true,
  });
  const color = normalizeColor(style.color);
  const borderRadius = parseBorderRadius(style["border-radius"]);
  const align = parseAlign(
    toStyleRecord(descriptor.style)["text-align"] ?? style["text-align"]
  );
  return {
    id: createId(),
    props: {
      ...padding,
      ...(align === undefined ? {} : { align }),
      ...(backgroundColor === undefined ? {} : { backgroundColor }),
      ...(borderRadius === undefined ? {} : { borderRadius }),
      ...(color === undefined ? {} : { color }),
      ...(href === undefined ? {} : { href }),
      label: rawLabel || "Button",
    },
    type: "button",
  };
};

const mapBeefreeSocial = ({
  descriptor,
  options,
  padding,
  path,
  warnings,
}: BeefreeModuleContext): Block => {
  const iconsList = firstRecord(descriptor.iconsList);
  const rawIcons = Array.isArray(iconsList.icons) ? iconsList.icons : [];
  const seen = new Set<SocialNetworkKey>();
  const links: { network: SocialNetworkKey; url?: string }[] = [];
  for (const item of rawIcons) {
    if (!isRecord(item)) {
      continue;
    }
    const image = firstRecord(item.image);
    const network = normalizeSocialNetwork(item.name ?? item.type ?? image.alt);
    if (!network) {
      warnings.push({
        code: "dropped-element",
        message: `Dropped unsupported Beefree social icon "${String(item.name ?? item.type ?? "unknown")}".`,
        path,
      });
      continue;
    }
    if (seen.has(network)) {
      continue;
    }
    seen.add(network);
    const url = sanitizeLinkUrl(
      image.href ?? item.href,
      warnings,
      path,
      options.normalizeMergeTags === true
    );
    links.push(url === undefined ? { network } : { network, url });
  }
  const align = parseAlign(toStyleRecord(descriptor.style)["text-align"]);
  return {
    id: createId(),
    props: {
      ...padding,
      ...(align === undefined ? {} : { align }),
      links,
    },
    type: "social",
  };
};

const mapBeefreeMenu = ({
  descriptor,
  options,
  padding,
  path,
  warnings,
}: BeefreeModuleContext): Block => {
  const menuItemsList = firstRecord(descriptor.menuItemsList);
  const rawItems = Array.isArray(menuItemsList.items)
    ? menuItemsList.items
    : [];
  const links: { label?: string; url?: string }[] = [];
  for (const item of rawItems) {
    if (!isRecord(item)) {
      continue;
    }
    const linkObj = firstRecord(item.link);
    const label = firstString(item.text, linkObj.title).trim() || undefined;
    const url = sanitizeLinkUrl(
      linkObj.href ?? item.href,
      warnings,
      path,
      options.normalizeMergeTags === true
    );
    if (label !== undefined || url !== undefined) {
      links.push({
        ...(label === undefined ? {} : { label }),
        ...(url === undefined ? {} : { url }),
      });
    }
  }
  const style = toStyleRecord(descriptor.style);
  const align = parseAlign(style["text-align"]);
  const color = normalizeColor(style.color);
  const fontSize = parseFontSize(style["font-size"]);
  return {
    id: createId(),
    props: {
      ...padding,
      ...(align === undefined ? {} : { align }),
      ...(color === undefined ? {} : { color }),
      ...(fontSize === undefined ? {} : { fontSize }),
      links,
    },
    type: "menu",
  };
};

const mapBeefreeDivider = ({
  descriptor,
  padding,
}: BeefreeModuleContext): Block => {
  const style = toStyleRecord(firstRecord(descriptor.divider).style);
  const border = parseBorderShorthand(style["border-top"] ?? style.border);
  const color = border.borderColor ?? normalizeColor(style["border-color"]);
  const thickness =
    border.borderWidth ?? parsePx(style["border-width"], { max: 100, min: 1 });
  return {
    id: createId(),
    props: {
      ...padding,
      ...(color === undefined ? {} : { color }),
      ...(thickness === undefined ? {} : { thickness }),
    },
    type: "divider",
  };
};

const mapBeefreeVideo = ({
  descriptor,
  options,
  padding,
  path,
  warnings,
}: BeefreeModuleContext): Block => {
  const video = firstRecord(descriptor.video);
  const url = sanitizeLinkUrl(
    video.href ?? video.url,
    warnings,
    path,
    options.normalizeMergeTags === true
  );
  const thumbnail = sanitizeImageUrl(
    video.src ?? video.thumbnail,
    warnings,
    path,
    options.normalizeMergeTags === true
  );
  const alt = typeof video.title === "string" ? video.title : undefined;
  return {
    id: createId(),
    props: {
      ...padding,
      ...(alt === undefined ? {} : { alt }),
      ...(thumbnail === undefined ? {} : { thumbnail }),
      ...(url === undefined ? {} : { url }),
    },
    type: "video",
  };
};

const mapBeefreeImage = ({
  descriptor,
  options,
  padding,
  path,
  warnings,
}: BeefreeModuleContext): Block => {
  const image = firstRecord(descriptor.image);
  const style = toStyleRecord(image.style);
  const computed = firstRecord(descriptor.computedStyle);
  return createImageBlock(
    {
      align: parseAlign(image.align ?? style["text-align"]),
      alt: typeof image.alt === "string" ? image.alt : undefined,
      href: image.href,
      padding,
      src: image.src,
      width: computed.width ?? image.width ?? style.width,
    },
    warnings,
    path,
    options.normalizeMergeTags === true
  );
};

const mapBeefreeSpacer = ({
  descriptor,
  padding,
}: BeefreeModuleContext): Block => {
  const spacer = firstRecord(descriptor.spacer);
  const style = toStyleRecord(spacer.style);
  const height = parsePx(style.height ?? spacer.height, { max: 1000, min: 1 });
  return {
    id: createId(),
    props: {
      ...padding,
      ...(height === undefined ? {} : { height }),
    },
    type: "spacer",
  };
};

const BEEFREE_MODULE_HANDLERS: Readonly<
  Record<string, (ctx: BeefreeModuleContext) => Block | undefined>
> = {
  button: mapBeefreeButton,
  divider: mapBeefreeDivider,
  heading: mapBeefreeHeading,
  html: ({ descriptor, options, path, warnings }) =>
    createFallbackBlock(
      firstString(firstRecord(descriptor.html).html, descriptor.html),
      options,
      warnings,
      "Preserved Beefree HTML module as a sanitized HTML Block.",
      path
    ),
  image: mapBeefreeImage,
  list: mapBeefreeText,
  menu: mapBeefreeMenu,
  paragraph: mapBeefreeText,
  social: mapBeefreeSocial,
  spacer: mapBeefreeSpacer,
  text: mapBeefreeText,
  title: mapBeefreeHeading,
  video: mapBeefreeVideo,
};

const mapBeefreeModule = (
  mod: Record<string, unknown>,
  options: ImportOptions,
  warnings: ImportWarning[],
  path: string
): Block | undefined => {
  const rawType = typeof mod.type === "string" ? mod.type.toLowerCase() : "";
  const shortType = rawType.replace(/^mailup-bee-newsletter-modules-/u, "");
  const handler = Object.hasOwn(BEEFREE_MODULE_HANDLERS, shortType)
    ? BEEFREE_MODULE_HANDLERS[shortType]
    : undefined;
  if (!handler) {
    warnings.push({
      code: "unknown-block",
      message: `Beefree module type "${rawType || "unknown"}" is not natively supported in Mailquilt.`,
      path,
    });
    return undefined;
  }
  const descriptor = firstRecord(mod.descriptor);
  return handler({
    descriptor,
    options,
    padding: parseSidePaddingFromStyle(toStyleRecord(descriptor.style)),
    path,
    warnings,
  });
};

const mapBeefreeRow = (
  rawRow: Record<string, unknown>,
  rowIndex: number,
  options: ImportOptions,
  warnings: ImportWarning[]
): Row => {
  const rowPath = `page.rows[${rowIndex}]`;
  const rowContainerStyle = toStyleRecord(firstRecord(rawRow.container).style);
  const rowContent = firstRecord(rawRow.content);
  const rowContentStyle = toStyleRecord(rowContent.style);
  if (options.flagExternalEspAssets === true) {
    warnIfEspCssUrls(
      rowContainerStyle["background-image"],
      warnings,
      `${rowPath}.container.style.background-image`
    );
    warnIfEspCssUrls(
      rowContentStyle["background-image"],
      warnings,
      `${rowPath}.content.style.background-image`
    );
  }
  const rowComputed = firstRecord(rowContent.computedStyle);
  const rawColumns = Array.isArray(rawRow.columns) ? rawRow.columns : [];

  const columns: Column[] = [];
  for (const [colIndex, rawCol] of rawColumns.entries()) {
    if (!isRecord(rawCol)) {
      continue;
    }
    const colPath = `${rowPath}.columns[${colIndex}]`;
    const colStyle = toStyleRecord(rawCol.style);
    const colBg = normalizeColor(colStyle["background-color"]);
    const rawModules = Array.isArray(rawCol.modules) ? rawCol.modules : [];
    const blocks: Block[] = [];

    for (const [modIndex, rawMod] of rawModules.entries()) {
      if (!isRecord(rawMod)) {
        continue;
      }
      const block = mapBeefreeModule(
        rawMod,
        options,
        warnings,
        `${colPath}.modules[${modIndex}]`
      );
      if (block) {
        blocks.push(block);
      }
    }

    const gridWeight =
      typeof rawCol["grid-columns"] === "number" && rawCol["grid-columns"] > 0
        ? rawCol["grid-columns"]
        : 1;

    columns.push({
      blocks,
      id: createId(),
      props: {
        ...parseSidePaddingFromStyle(colStyle),
        ...parseBorderShorthand(colStyle.border),
        ...(colBg === undefined ? {} : { backgroundColor: colBg }),
      },
      width: gridWeight,
    });
  }

  const rowBg = normalizeColor(
    rowContentStyle["background-color"] ?? rowContainerStyle["background-color"]
  );
  const stackOnPhone =
    rowComputed.rowColStackOnMobile === false ? false : undefined;
  const reverseOnPhone =
    rowComputed.rowReverseColStackOnMobile === true ? true : undefined;

  return {
    columns: clampRowColumns(columns, warnings, rowPath),
    id: createId(),
    props: {
      ...parseSidePaddingFromStyle(rowContentStyle),
      ...(reverseOnPhone === undefined ? {} : { reverseOnPhone }),
      ...(rowBg === undefined ? {} : { backgroundColor: rowBg }),
      ...(stackOnPhone === undefined ? {} : { stackOnPhone }),
    },
  };
};

/**
 * Imports a Beefree template JSON object or JSON string into a validated Format
 * `v7` `BlocksDocument`.
 *
 * @param input - Beefree template object or JSON string containing `page.rows`.
 * @param options - Optional `allowHtmlFallback` and `defaultLanguage`.
 * @returns Validated `ImportResult` with `format: "beefree"`.
 * @throws {ImportError} Synchronously if `input` is invalid JSON or lacks a `page.rows` array.
 */
export const importBeefree = (
  input: unknown,
  options: ImportOptions = {}
): ImportResult => {
  const root = parseJsonObjectInput(input, "Beefree", "beefree");
  const page = isRecord(root.page) ? root.page : undefined;
  if (!page || !Array.isArray(page.rows)) {
    throw new ImportError(
      "invalid-structure",
      'Invalid Beefree template: expected an object with "page.rows" array.',
      { format: "beefree" }
    );
  }

  const warnings: ImportWarning[] = [];
  const body = firstRecord(page.body);
  const containerStyle = toStyleRecord(firstRecord(body.container).style);
  const bodyContent = firstRecord(body.content);
  const contentStyle = toStyleRecord(bodyContent.style);
  const computedStyle = firstRecord(bodyContent.computedStyle);
  const emailBg = normalizeColor(contentStyle["background-color"]);
  const linkColor = normalizeColor(computedStyle.linkColor);
  const textColor = normalizeColor(contentStyle.color);

  const partialSettings: Partial<EmailSettings> = {
    backgroundColor: normalizeColor(containerStyle["background-color"]),
    fontFamily: sanitizeFontFamily(contentStyle["font-family"]),
    ...(typeof page.description === "string" && page.description.trim() !== ""
      ? { preheader: page.description.trim() }
      : {}),
    style: {
      ...(emailBg === undefined ? {} : { emailBackgroundColor: emailBg }),
      ...(linkColor === undefined ? {} : { linkColor }),
      ...(textColor === undefined ? {} : { textColor }),
    },
    width: parseEmailWidth(computedStyle.messageWidth ?? contentStyle.width),
  };

  const rows: Row[] = [];
  for (const [rowIndex, rawRow] of page.rows.entries()) {
    if (isRecord(rawRow)) {
      rows.push(mapBeefreeRow(rawRow, rowIndex, options, warnings));
    }
  }

  return finalizeImportedDocument(
    "beefree",
    partialSettings,
    rows,
    warnings,
    options
  );
};
