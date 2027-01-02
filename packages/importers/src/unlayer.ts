import type {
  Block,
  Column,
  EmailSettings,
  Row,
  WebFont,
} from "@mailquilt/core";
import { parseDocument } from "htmlparser2";

import { warnIfEspAsset } from "./esp.js";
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
  parsePaddingShorthand,
  parsePx,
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

const extractUnlayerHref = (value: unknown): string | undefined => {
  if (typeof value === "string") {
    return value;
  }
  if (isRecord(value)) {
    if (typeof value.href === "string") {
      return value.href;
    }
    if (isRecord(value.values) && typeof value.values.href === "string") {
      return value.values.href;
    }
    if (typeof value.url === "string") {
      return value.url;
    }
  }
  return undefined;
};

const stripHtmlToText = (html: string): string => {
  const dom = parseDocument(html);
  return dom.children
    .map(nodeTextContent)
    .join(" ")
    .replaceAll(/\s+/gu, " ")
    .trim();
};

const extractUnlayerFont = (
  raw: unknown,
  fonts: WebFont[]
): string | undefined => {
  if (typeof raw === "string") {
    return sanitizeFontFamily(raw);
  }
  if (!isRecord(raw)) {
    return undefined;
  }
  const family = sanitizeFontFamily(raw.value) ?? sanitizeFontFamily(raw.label);
  if (typeof raw.url === "string" && typeof raw.label === "string") {
    fonts.push({ name: raw.label.trim(), url: raw.url.trim() });
  }
  return family;
};

const parseUnlayerHeadingLevel = (raw: unknown): 1 | 2 | 3 => {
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

interface UnlayerBlockContext {
  readonly boxBackgroundColor?: string;
  readonly options: ImportOptions;
  readonly padding: PaddingProps;
  readonly path: string;
  readonly values: Record<string, unknown>;
  readonly warnings: ImportWarning[];
}

const mapUnlayerHeading = ({
  options,
  padding,
  path,
  values,
  warnings,
}: UnlayerBlockContext): Block => {
  const rawText = typeof values.text === "string" ? values.text : "";
  const color = normalizeColor(values.color);
  const fontSize = parseFontSize(values.fontSize);
  const align = parseAlign(values.textAlign);
  return {
    id: createId(),
    props: {
      ...padding,
      ...(align === undefined ? {} : { align }),
      ...(color === undefined ? {} : { color }),
      content: htmlFragmentToHeadingText(
        rawText,
        warnings,
        path,
        options.normalizeMergeTags === true
      ),
      ...(fontSize === undefined ? {} : { fontSize }),
      level: parseUnlayerHeadingLevel(values.headingType),
    },
    type: "heading",
  };
};

const mapUnlayerText = ({
  options,
  padding,
  path,
  values,
  warnings,
}: UnlayerBlockContext): Block => {
  const rawText = typeof values.text === "string" ? values.text : "";
  const color = normalizeColor(values.color);
  const fontSize = parseFontSize(values.fontSize);
  const align = parseAlign(values.textAlign);
  return {
    id: createId(),
    props: {
      ...padding,
      ...(align === undefined ? {} : { align }),
      ...(color === undefined ? {} : { color }),
      content: htmlFragmentToRichText(
        rawText,
        warnings,
        path,
        options.normalizeMergeTags === true
      ),
      ...(fontSize === undefined ? {} : { fontSize }),
    },
    type: "text",
  };
};

const mapUnlayerImage = ({
  boxBackgroundColor,
  options,
  padding,
  path,
  values,
  warnings,
}: UnlayerBlockContext): Block => {
  const srcField = values.src;
  const src = isRecord(srcField) ? srcField.url : srcField;
  const width = isRecord(srcField) ? srcField.width : values.width;
  const { alt: rawAlt, altText } = values;
  let alt: string | undefined;
  if (typeof altText === "string") {
    alt = altText;
  } else if (typeof rawAlt === "string") {
    alt = rawAlt;
  }
  const href =
    extractUnlayerHref(values.action) ?? extractUnlayerHref(values.href);
  return createImageBlock(
    {
      align: parseAlign(values.textAlign),
      alt,
      boxBackgroundColor,
      href,
      padding,
      src,
      width,
    },
    warnings,
    path,
    options.normalizeMergeTags === true
  );
};

const mapUnlayerButton = ({
  options,
  padding,
  path,
  values,
  warnings,
}: UnlayerBlockContext): Block => {
  const rawLabel =
    typeof values.text === "string" ? stripHtmlToText(values.text) : "";
  const buttonColors = isRecord(values.buttonColors) ? values.buttonColors : {};
  const backgroundColor = normalizeColor(
    buttonColors.backgroundColor ?? values.backgroundColor,
    { solidOnly: true }
  );
  const color = normalizeColor(buttonColors.color ?? values.color);
  const borderRadius = parseBorderRadius(values.borderRadius);
  const align = parseAlign(values.textAlign);
  const href = sanitizeLinkUrl(
    extractUnlayerHref(values.href) ?? extractUnlayerHref(values.action),
    warnings,
    path,
    options.normalizeMergeTags === true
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

const mapUnlayerDivider = ({ padding, values }: UnlayerBlockContext): Block => {
  const border = isRecord(values.border)
    ? parseBorderShorthand(
        `${values.border.borderTopWidth ?? "1px"} ${values.border.borderTopStyle ?? "solid"} ${values.border.borderTopColor ?? "#d4d4d8"}`
      )
    : parseBorderShorthand(values.borderTop);
  const color = border.borderColor ?? normalizeColor(values.color);
  const thickness =
    border.borderWidth ?? parsePx(values.thickness, { max: 100, min: 1 });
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

const mapUnlayerSocial = ({
  options,
  padding,
  path,
  values,
  warnings,
}: UnlayerBlockContext): Block => {
  const iconsWrapper = isRecord(values.icons) ? values.icons : {};
  let rawIcons: unknown[] = [];
  if (Array.isArray(iconsWrapper.icons)) {
    rawIcons = iconsWrapper.icons;
  } else if (Array.isArray(values.icons)) {
    rawIcons = values.icons;
  }
  const seen = new Set<SocialNetworkKey>();
  const links: { network: SocialNetworkKey; url?: string }[] = [];
  for (const item of rawIcons) {
    if (!isRecord(item)) {
      continue;
    }
    const network = normalizeSocialNetwork(item.name ?? item.type);
    if (!network) {
      warnings.push({
        code: "dropped-element",
        message: `Dropped unsupported Unlayer social network "${String(item.name ?? item.type ?? "unknown")}".`,
        path,
      });
      continue;
    }
    if (seen.has(network)) {
      continue;
    }
    seen.add(network);
    const url = sanitizeLinkUrl(
      item.url,
      warnings,
      path,
      options.normalizeMergeTags === true
    );
    links.push(url === undefined ? { network } : { network, url });
  }
  const align = parseAlign(values.align);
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

const mapUnlayerMenu = ({
  options,
  padding,
  path,
  values,
  warnings,
}: UnlayerBlockContext): Block => {
  const menuObj = isRecord(values.menu) ? values.menu : {};
  const rawItems = Array.isArray(menuObj.items) ? menuObj.items : [];
  const links: { label?: string; url?: string }[] = [];
  for (const item of rawItems) {
    if (!isRecord(item)) {
      continue;
    }
    const label =
      typeof item.text === "string" && item.text.trim() !== ""
        ? item.text.trim()
        : undefined;
    const url = sanitizeLinkUrl(
      extractUnlayerHref(item.link) ?? extractUnlayerHref(item.href),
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
  const align = parseAlign(values.align);
  const color = normalizeColor(values.textColor ?? values.linkColor);
  const fontSize = parseFontSize(values.fontSize);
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

const mapUnlayerVideo = ({
  options,
  padding,
  path,
  values,
  warnings,
}: UnlayerBlockContext): Block => {
  const videoObj = isRecord(values.video) ? values.video : {};
  const url = sanitizeLinkUrl(
    videoObj.url ?? values.url,
    warnings,
    path,
    options.normalizeMergeTags === true
  );
  const thumbnail = sanitizeImageUrl(
    videoObj.thumbnail ?? values.thumbnail,
    warnings,
    path,
    options.normalizeMergeTags === true
  );
  return {
    id: createId(),
    props: {
      ...padding,
      ...(thumbnail === undefined ? {} : { thumbnail }),
      ...(url === undefined ? {} : { url }),
    },
    type: "video",
  };
};

const mapUnlayerContent = (
  content: Record<string, unknown>,
  options: ImportOptions,
  warnings: ImportWarning[],
  path: string
): Block | undefined => {
  const type =
    typeof content.type === "string" ? content.type.toLowerCase() : "";
  const values = isRecord(content.values) ? content.values : {};
  const ctx: UnlayerBlockContext = {
    boxBackgroundColor: normalizeColor(values.backgroundColor),
    options,
    padding: parsePaddingShorthand(values.containerPadding),
    path,
    values,
    warnings,
  };

  switch (type) {
    case "heading": {
      return mapUnlayerHeading(ctx);
    }
    case "text": {
      return mapUnlayerText(ctx);
    }
    case "image": {
      return mapUnlayerImage(ctx);
    }
    case "button": {
      return mapUnlayerButton(ctx);
    }
    case "divider": {
      return mapUnlayerDivider(ctx);
    }
    case "spacer": {
      const height = parsePx(values.height ?? values.spacerHeight, {
        max: 1000,
        min: 1,
      });
      return {
        id: createId(),
        props: {
          ...ctx.padding,
          ...(height === undefined ? {} : { height }),
        },
        type: "spacer",
      };
    }
    case "social": {
      return mapUnlayerSocial(ctx);
    }
    case "menu": {
      return mapUnlayerMenu(ctx);
    }
    case "video": {
      return mapUnlayerVideo(ctx);
    }
    case "html": {
      const rawHtml = typeof values.html === "string" ? values.html : "";
      return createFallbackBlock(
        rawHtml,
        options,
        warnings,
        "Preserved Unlayer HTML block as a sanitized HTML Block.",
        path
      );
    }
    default: {
      warnings.push({
        code: "unknown-block",
        message: `Unlayer block type "${type || "unknown"}" is not natively supported in Mailquilt.`,
        path,
      });
      if (typeof values.html === "string" && values.html.trim() !== "") {
        return createFallbackBlock(
          values.html,
          options,
          warnings,
          `Preserved unknown Unlayer block "${type}" via HTML fallback.`,
          path
        );
      }
      return undefined;
    }
  }
};

const flagUnlayerBackgroundImage = (
  values: Record<string, unknown>,
  options: ImportOptions,
  warnings: ImportWarning[],
  path: string
): void => {
  if (
    options.flagExternalEspAssets === true &&
    isRecord(values.backgroundImage) &&
    typeof values.backgroundImage.url === "string"
  ) {
    warnIfEspAsset(values.backgroundImage.url, warnings, path);
  }
};

const mapUnlayerRow = (
  rawRow: Record<string, unknown>,
  rowIndex: number,
  options: ImportOptions,
  warnings: ImportWarning[]
): Row => {
  const rowPath = `body.rows[${rowIndex}]`;
  const rowValues = isRecord(rawRow.values) ? rawRow.values : {};
  flagUnlayerBackgroundImage(
    rowValues,
    options,
    warnings,
    `${rowPath}.backgroundImage.url`
  );
  const rawCells = Array.isArray(rawRow.cells) ? rawRow.cells : [];
  const rawColumns = Array.isArray(rawRow.columns) ? rawRow.columns : [];

  const columns: Column[] = [];
  for (const [colIndex, rawCol] of rawColumns.entries()) {
    if (!isRecord(rawCol)) {
      continue;
    }
    const colPath = `${rowPath}.columns[${colIndex}]`;
    const colValues = isRecord(rawCol.values) ? rawCol.values : {};
    const colBg = normalizeColor(colValues.backgroundColor);
    const rawContents = Array.isArray(rawCol.contents) ? rawCol.contents : [];
    const blocks: Block[] = [];

    for (const [blockIndex, rawContent] of rawContents.entries()) {
      if (!isRecord(rawContent)) {
        continue;
      }
      const block = mapUnlayerContent(
        rawContent,
        options,
        warnings,
        `${colPath}.contents[${blockIndex}]`
      );
      if (block) {
        blocks.push(block);
      }
    }

    const cellWeight =
      typeof rawCells[colIndex] === "number" && rawCells[colIndex] > 0
        ? rawCells[colIndex]
        : 1;

    columns.push({
      blocks,
      id: createId(),
      props: {
        ...parsePaddingShorthand(colValues.padding),
        ...parseBorderShorthand(colValues.border),
        ...(colBg === undefined ? {} : { backgroundColor: colBg }),
      },
      width: cellWeight,
    });
  }

  const rowBg = normalizeColor(
    rowValues.columnsBackgroundColor ?? rowValues.backgroundColor
  );
  const stackOnPhone = rowValues.noStackMobile === true ? false : undefined;

  return {
    columns: clampRowColumns(columns, warnings, rowPath),
    id: createId(),
    props: {
      ...parsePaddingShorthand(rowValues.padding),
      ...(rowBg === undefined ? {} : { backgroundColor: rowBg }),
      ...(stackOnPhone === undefined ? {} : { stackOnPhone }),
    },
  };
};

/**
 * Imports an Unlayer design JSON object or JSON string into a validated Format
 * `v7` `BlocksDocument`.
 *
 * @param input - Unlayer design object or JSON string containing `body.rows`.
 * @param options - Optional `allowHtmlFallback` and `defaultLanguage`.
 * @returns Validated `ImportResult` with `format: "unlayer"`.
 * @throws {ImportError} Synchronously if `input` is invalid JSON or lacks a `body.rows` array.
 */
export const importUnlayer = (
  input: unknown,
  options: ImportOptions = {}
): ImportResult => {
  const root = parseJsonObjectInput(input, "Unlayer", "unlayer");
  const body = isRecord(root.body) ? root.body : undefined;
  if (!body || !Array.isArray(body.rows)) {
    throw new ImportError(
      "invalid-structure",
      'Invalid Unlayer design: expected an object with "body.rows" array.',
      { format: "unlayer" }
    );
  }

  const warnings: ImportWarning[] = [];
  const fonts: WebFont[] = [];
  const bodyValues = isRecord(body.values) ? body.values : {};
  flagUnlayerBackgroundImage(
    bodyValues,
    options,
    warnings,
    "body.values.backgroundImage.url"
  );
  const linkStyle = isRecord(bodyValues.linkStyle) ? bodyValues.linkStyle : {};
  const emailBg = normalizeColor(bodyValues.contentBackgroundColor);
  const linkColor = normalizeColor(linkStyle.linkColor);
  const textColor = normalizeColor(bodyValues.textColor);

  const partialSettings: Partial<EmailSettings> = {
    backgroundColor: normalizeColor(bodyValues.backgroundColor),
    fontFamily: extractUnlayerFont(bodyValues.fontFamily, fonts),
    ...(fonts.length > 0 ? { fonts } : {}),
    ...(typeof bodyValues.preheaderText === "string"
      ? { preheader: bodyValues.preheaderText }
      : {}),
    style: {
      ...(emailBg === undefined ? {} : { emailBackgroundColor: emailBg }),
      ...(linkColor === undefined ? {} : { linkColor }),
      ...(textColor === undefined ? {} : { textColor }),
    },
    width: parseEmailWidth(bodyValues.contentWidth),
  };

  const rows: Row[] = [];
  for (const [rowIndex, rawRow] of body.rows.entries()) {
    if (isRecord(rawRow)) {
      rows.push(mapUnlayerRow(rawRow, rowIndex, options, warnings));
    }
  }

  return finalizeImportedDocument(
    "unlayer",
    partialSettings,
    rows,
    warnings,
    options
  );
};
