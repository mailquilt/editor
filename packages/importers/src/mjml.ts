import type {
  Block,
  Column,
  EmailSettings,
  Row,
  TableCell,
  WebFont,
} from "@mailquilt/core";
import { isTag } from "domhandler";
import type { ChildNode, Element } from "domhandler";
import { parseDocument } from "htmlparser2";

import { warnIfEspAsset } from "./esp.js";
import {
  assertMaxDomDepth,
  clampRowColumns,
  createFallbackBlock,
  createId,
  createImageBlock,
  finalizeImportedDocument,
  htmlFragmentToHeadingText,
  htmlFragmentToRichText,
  nodeTextContent,
  normalizeColor,
  normalizeSocialNetwork,
  parseAlign,
  parseBorderRadius,
  parseBorderShorthand,
  parseEmailWidth,
  parseFontSize,
  parsePaddingShorthand,
  parsePx,
  parseVerticalAlign,
  sanitizeFontFamily,
  sanitizeLinkUrl,
  serializeChildren,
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

type MjmlDefaults = Map<string, Record<string, string>>;

const childElements = (node: Element | { children: ChildNode[] }): Element[] =>
  node.children.filter((child): child is Element => isTag(child));

const findElementByTag = (
  root: { children: ChildNode[] },
  tagName: string
): Element | undefined => {
  const stack: Element[] = childElements(root).toReversed();
  while (stack.length > 0) {
    const child = stack.pop();
    if (!child) {
      continue;
    }
    if (child.name.toLowerCase() === tagName) {
      return child;
    }
    for (let i = child.children.length - 1; i >= 0; i -= 1) {
      const next = child.children[i];
      if (next && isTag(next)) {
        stack.push(next);
      }
    }
  }
  return undefined;
};

const mergedAttrs = (
  el: Element,
  defaults: MjmlDefaults
): Record<string, string> => ({
  ...defaults.get("mj-all"),
  ...defaults.get(el.name.toLowerCase()),
  ...el.attribs,
});

const parseColumnWidthWeight = (
  rawWidth: string | undefined,
  emailWidth: number
): number => {
  if (!rawWidth) {
    return 1;
  }
  const trimmed = rawWidth.trim();
  const pctMatch = /^(?<pct>\d+(?:\.\d+)?)%$/u.exec(trimmed);
  if (pctMatch?.groups?.pct) {
    return Math.max(1, Number(pctMatch.groups.pct));
  }
  const px = parsePx(trimmed, { max: 2400, min: 1 });
  if (px !== undefined && emailWidth > 0) {
    return Math.max(1, (px / emailWidth) * 100);
  }
  return 1;
};

const toHeadingLevel = (rawLevel: number): 1 | 2 | 3 => {
  if (rawLevel <= 1) {
    return 1;
  }
  if (rawLevel === 2) {
    return 2;
  }
  return 3;
};

const parseDirection = (
  rawDir: string | undefined
): "ltr" | "rtl" | undefined => {
  const lower = rawDir?.trim().toLowerCase();
  if (lower === "rtl") {
    return "rtl";
  }
  if (lower === "ltr") {
    return "ltr";
  }
  return undefined;
};

const parseMjmlTableToBlock = (
  el: Element,
  attrs: Record<string, string>,
  options: ImportOptions,
  warnings: ImportWarning[],
  path: string
): Block | undefined => {
  const innerHtml = serializeChildren(el.children);
  const dom = parseDocument(`<table>${innerHtml}</table>`);
  const tableEl = findElementByTag(dom, "table");
  if (!tableEl) {
    return undefined;
  }

  const trs: Element[] = [];
  const collectTrs = (parent: Element) => {
    for (const child of childElements(parent)) {
      const tag = child.name.toLowerCase();
      if (tag === "tr") {
        trs.push(child);
      } else if (tag === "thead" || tag === "tbody" || tag === "tfoot") {
        collectTrs(child);
      }
    }
  };
  collectTrs(tableEl);

  if (trs.length === 0 || trs.length > 50) {
    return createFallbackBlock(
      `<table>${innerHtml}</table>`,
      options,
      warnings,
      "Preserved <mj-table> via HTML fallback because it could not map to a Table Block.",
      path
    );
  }

  let hasHeader = false;
  const rows: TableCell[][] = [];
  for (const [rowIdx, tr] of trs.entries()) {
    const cells = childElements(tr).filter((c) => {
      const t = c.name.toLowerCase();
      return t === "td" || t === "th";
    });
    if (cells.length === 0 || cells.length > 8) {
      return createFallbackBlock(
        `<table>${innerHtml}</table>`,
        options,
        warnings,
        "Preserved <mj-table> via HTML fallback because column count exceeds Table Block limits (1..8).",
        path
      );
    }
    if (rowIdx === 0 && cells.every((c) => c.name.toLowerCase() === "th")) {
      hasHeader = true;
    }
    rows.push(
      cells.map((cell) => {
        const align = parseAlign(cell.attribs.align);
        const text = nodeTextContent(cell).replaceAll(/\s+/gu, " ").trim();
        return align === undefined ? { text } : { align, text };
      })
    );
  }

  const colCount = rows[0]?.length ?? 0;
  if (colCount === 0 || !rows.every((r) => r.length === colCount)) {
    return createFallbackBlock(
      `<table>${innerHtml}</table>`,
      options,
      warnings,
      "Preserved ragged <mj-table> via HTML fallback.",
      path
    );
  }

  const padding = parsePaddingShorthand(attrs.padding);
  const color = normalizeColor(attrs.color);
  const fontSize = parseFontSize(attrs["font-size"]);
  return {
    id: createId(),
    props: {
      ...padding,
      ...(color === undefined ? {} : { color }),
      ...(fontSize === undefined ? {} : { fontSize }),
      headerRow: hasHeader,
      rows,
    },
    type: "table",
  };
};

const detectSingleHeadingInMjText = (
  innerHtml: string
): { level: 1 | 2 | 3; html: string } | undefined => {
  const dom = parseDocument(innerHtml);
  const significant = dom.children.filter(
    (node) => isTag(node) || nodeTextContent(node).trim() !== ""
  );
  const [only] = significant;
  if (significant.length !== 1 || !only || !isTag(only)) {
    return undefined;
  }
  const match = /^h(?<lvl>[1-6])$/iu.exec(only.name);
  if (!match?.groups?.lvl) {
    return undefined;
  }
  return {
    html: serializeChildren(only.children),
    level: toHeadingLevel(Number(match.groups.lvl)),
  };
};

interface MjmlBlockCtx {
  readonly attrs: Record<string, string>;
  readonly boxBackgroundColor?: string;
  readonly defaults: MjmlDefaults;
  readonly el: Element;
  readonly options: ImportOptions;
  readonly padding: PaddingProps;
  readonly path: string;
  readonly warnings: ImportWarning[];
}

const mapMjmlText = ({
  attrs,
  boxBackgroundColor,
  el,
  options,
  padding,
  path,
  warnings,
}: MjmlBlockCtx): Block => {
  const normalizeMergeTags = options.normalizeMergeTags === true;
  const innerHtml = serializeChildren(el.children);
  const align = parseAlign(attrs.align);
  const color = normalizeColor(attrs.color);
  const fontSize = parseFontSize(attrs["font-size"]);
  const singleHeading = detectSingleHeadingInMjText(innerHtml);
  const shared = {
    ...padding,
    ...(align === undefined ? {} : { align }),
    ...(boxBackgroundColor === undefined ? {} : { boxBackgroundColor }),
    ...(color === undefined ? {} : { color }),
    ...(fontSize === undefined ? {} : { fontSize }),
  };
  if (singleHeading) {
    return {
      id: createId(),
      props: {
        ...shared,
        content: htmlFragmentToHeadingText(
          singleHeading.html,
          warnings,
          path,
          normalizeMergeTags
        ),
        level: singleHeading.level,
      },
      type: "heading",
    };
  }
  return {
    id: createId(),
    props: {
      ...shared,
      content: htmlFragmentToRichText(
        innerHtml,
        warnings,
        path,
        normalizeMergeTags
      ),
    },
    type: "text",
  };
};

const mapMjmlButton = ({
  attrs,
  boxBackgroundColor,
  el,
  options,
  padding,
  path,
  warnings,
}: MjmlBlockCtx): Block => {
  const rawLabel = nodeTextContent(el).replaceAll(/\s+/gu, " ").trim();
  const backgroundColor = normalizeColor(attrs["background-color"], {
    solidOnly: true,
  });
  const color = normalizeColor(attrs.color);
  const borderRadius = parseBorderRadius(attrs["border-radius"]);
  const align = parseAlign(attrs.align);
  const href = sanitizeLinkUrl(
    attrs.href,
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
      ...(boxBackgroundColor === undefined ? {} : { boxBackgroundColor }),
      ...(color === undefined ? {} : { color }),
      ...(href === undefined ? {} : { href }),
      label: rawLabel || "Button",
    },
    type: "button",
  };
};

const mapMjmlSocial = ({
  attrs,
  boxBackgroundColor,
  el,
  options,
  padding,
  path,
  warnings,
}: MjmlBlockCtx): Block => {
  const seen = new Set<SocialNetworkKey>();
  const links: { network: SocialNetworkKey; url?: string }[] = [];
  for (const child of childElements(el)) {
    if (child.name.toLowerCase() !== "mj-social-element") {
      continue;
    }
    const network = normalizeSocialNetwork(child.attribs.name);
    if (!network) {
      warnings.push({
        code: "dropped-element",
        message: `Dropped unsupported <mj-social-element name="${child.attribs.name ?? ""}">.`,
        path,
      });
      continue;
    }
    if (seen.has(network)) {
      continue;
    }
    seen.add(network);
    const url = sanitizeLinkUrl(
      child.attribs.href,
      warnings,
      path,
      options.normalizeMergeTags === true
    );
    links.push(url === undefined ? { network } : { network, url });
  }
  const align = parseAlign(attrs.align);
  return {
    id: createId(),
    props: {
      ...padding,
      ...(align === undefined ? {} : { align }),
      ...(boxBackgroundColor === undefined ? {} : { boxBackgroundColor }),
      links,
    },
    type: "social",
  };
};

const mapMjmlNavbar = ({
  attrs,
  boxBackgroundColor,
  defaults,
  el,
  options,
  padding,
  path,
  warnings,
}: MjmlBlockCtx): Block => {
  const links: { label?: string; url?: string }[] = [];
  let color: string | undefined;
  let fontSize: number | undefined;
  for (const child of childElements(el)) {
    if (child.name.toLowerCase() !== "mj-navbar-link") {
      continue;
    }
    const linkAttrs = mergedAttrs(child, defaults);
    color ??= normalizeColor(linkAttrs.color);
    fontSize ??= parseFontSize(linkAttrs["font-size"]);
    const label =
      nodeTextContent(child).replaceAll(/\s+/gu, " ").trim() || undefined;
    const url = sanitizeLinkUrl(
      linkAttrs.href,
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
  const align = parseAlign(attrs.align);
  return {
    id: createId(),
    props: {
      ...padding,
      ...(align === undefined ? {} : { align }),
      ...(boxBackgroundColor === undefined ? {} : { boxBackgroundColor }),
      ...(color === undefined ? {} : { color }),
      ...(fontSize === undefined ? {} : { fontSize }),
      links,
    },
    type: "menu",
  };
};

const mapMjmlBlock = (
  el: Element,
  defaults: MjmlDefaults,
  options: ImportOptions,
  warnings: ImportWarning[],
  path: string
): Block | undefined => {
  const tag = el.name.toLowerCase();
  const attrs = mergedAttrs(el, defaults);
  const ctx: MjmlBlockCtx = {
    attrs,
    boxBackgroundColor: normalizeColor(attrs["container-background-color"]),
    defaults,
    el,
    options,
    padding: parsePaddingShorthand(attrs.padding),
    path,
    warnings,
  };

  switch (tag) {
    case "mj-text": {
      return mapMjmlText(ctx);
    }
    case "mj-image": {
      return createImageBlock(
        {
          align: parseAlign(attrs.align),
          alt: attrs.alt,
          boxBackgroundColor: ctx.boxBackgroundColor,
          href: attrs.href,
          padding: ctx.padding,
          src: attrs.src,
          title: attrs.title,
          width: attrs.width,
        },
        warnings,
        path,
        options.normalizeMergeTags === true
      );
    }
    case "mj-button": {
      return mapMjmlButton(ctx);
    }
    case "mj-divider": {
      const color = normalizeColor(attrs["border-color"]);
      const thickness = parsePx(attrs["border-width"], { max: 100, min: 1 });
      return {
        id: createId(),
        props: {
          ...ctx.padding,
          ...(ctx.boxBackgroundColor === undefined
            ? {}
            : { boxBackgroundColor: ctx.boxBackgroundColor }),
          ...(color === undefined ? {} : { color }),
          ...(thickness === undefined ? {} : { thickness }),
        },
        type: "divider",
      };
    }
    case "mj-spacer": {
      const height = parsePx(attrs.height, { max: 1000, min: 1 });
      return {
        id: createId(),
        props: {
          ...ctx.padding,
          ...(ctx.boxBackgroundColor === undefined
            ? {}
            : { boxBackgroundColor: ctx.boxBackgroundColor }),
          ...(height === undefined ? {} : { height }),
        },
        type: "spacer",
      };
    }
    case "mj-social": {
      return mapMjmlSocial(ctx);
    }
    case "mj-navbar": {
      return mapMjmlNavbar(ctx);
    }
    case "mj-table": {
      return parseMjmlTableToBlock(el, attrs, options, warnings, path);
    }
    case "mj-raw": {
      return createFallbackBlock(
        serializeChildren(el.children),
        options,
        warnings,
        "Preserved <mj-raw> content as a sanitized HTML Block.",
        path
      );
    }
    default: {
      warnings.push({
        code: "unknown-block",
        message: `MJML element <${tag}> is not natively supported in Mailquilt.`,
        path,
      });
      return createFallbackBlock(
        serializeChildren(el.children),
        options,
        warnings,
        `Preserved <${tag}> inner content via HTML fallback.`,
        path
      );
    }
  }
};

const mapMjmlColumn = (
  colEl: Element,
  defaults: MjmlDefaults,
  emailWidth: number,
  options: ImportOptions,
  warnings: ImportWarning[],
  path: string
): Column => {
  const attrs = mergedAttrs(colEl, defaults);
  const bg = normalizeColor(
    attrs["inner-background-color"] ?? attrs["background-color"]
  );
  const verticalAlign = parseVerticalAlign(attrs["vertical-align"]);
  const blocks: Block[] = [];

  for (const [blockIdx, child] of childElements(colEl).entries()) {
    const block = mapMjmlBlock(
      child,
      defaults,
      options,
      warnings,
      `${path}.children[${blockIdx}]`
    );
    if (block) {
      blocks.push(block);
    }
  }

  return {
    blocks,
    id: createId(),
    props: {
      ...parsePaddingShorthand(attrs.padding),
      ...parseBorderShorthand(attrs.border),
      ...(bg === undefined ? {} : { backgroundColor: bg }),
      ...(verticalAlign === undefined ? {} : { verticalAlign }),
    },
    width: parseColumnWidthWeight(attrs.width, emailWidth),
  };
};

const mapMjmlSection = (
  sectionEl: Element,
  defaults: MjmlDefaults,
  emailWidth: number,
  options: ImportOptions,
  warnings: ImportWarning[],
  path: string
): Row => {
  const attrs = mergedAttrs(sectionEl, defaults);
  if (options.flagExternalEspAssets === true) {
    warnIfEspAsset(attrs["background-url"], warnings, `${path}.background-url`);
  }
  const bg = normalizeColor(attrs["background-color"]);
  const columns: Column[] = [];
  let hasGroup = false;

  for (const [childIdx, child] of childElements(sectionEl).entries()) {
    const tag = child.name.toLowerCase();
    if (tag === "mj-column") {
      columns.push(
        mapMjmlColumn(
          child,
          defaults,
          emailWidth,
          options,
          warnings,
          `${path}.columns[${childIdx}]`
        )
      );
    } else if (tag === "mj-group") {
      hasGroup = true;
      for (const [groupIdx, groupCol] of childElements(child).entries()) {
        if (groupCol.name.toLowerCase() === "mj-column") {
          columns.push(
            mapMjmlColumn(
              groupCol,
              defaults,
              emailWidth,
              options,
              warnings,
              `${path}.group[${childIdx}].columns[${groupIdx}]`
            )
          );
        }
      }
    } else if (tag === "mj-raw") {
      const block = mapMjmlBlock(
        child,
        defaults,
        options,
        warnings,
        `${path}.raw[${childIdx}]`
      );
      if (block) {
        columns.push({
          blocks: [block],
          id: createId(),
          props: {},
          width: 100,
        });
      }
    }
  }

  return {
    columns: clampRowColumns(columns, warnings, path),
    id: createId(),
    props: {
      ...parsePaddingShorthand(attrs.padding),
      ...(bg === undefined ? {} : { backgroundColor: bg }),
      ...(hasGroup ? { stackOnPhone: false } : {}),
    },
  };
};

const parseMjmlHead = (
  mjHead: Element | undefined,
  warnings: ImportWarning[]
): { defaults: MjmlDefaults; fonts: WebFont[]; preheader?: string } => {
  const defaults: MjmlDefaults = new Map();
  const fonts: WebFont[] = [];
  let preheader: string | undefined;
  if (!mjHead) {
    return { defaults, fonts };
  }
  for (const headChild of childElements(mjHead)) {
    const tag = headChild.name.toLowerCase();
    if (tag === "mj-preview") {
      const text = nodeTextContent(headChild).trim();
      if (text) {
        preheader = text;
      }
    } else if (tag === "mj-font") {
      const name = headChild.attribs.name?.trim();
      const url = headChild.attribs.href?.trim();
      if (name && url) {
        fonts.push({ name, url });
      }
    } else if (tag === "mj-attributes") {
      for (const attrChild of childElements(headChild)) {
        const targetTag = attrChild.name.toLowerCase();
        defaults.set(targetTag, {
          ...defaults.get(targetTag),
          ...attrChild.attribs,
        });
      }
    } else if (tag === "mj-style") {
      warnings.push({
        code: "unsupported-feature",
        message:
          "Custom <mj-style> rules were skipped during import into Blocks.",
        path: "mj-head.mj-style",
      });
    }
  }
  return { defaults, fonts, ...(preheader === undefined ? {} : { preheader }) };
};

const buildMjmlSettings = (
  mjmlRoot: Element | undefined,
  mjBody: Element | undefined,
  head: { defaults: MjmlDefaults; fonts: WebFont[]; preheader?: string }
): { emailWidth: number; partialSettings: Partial<EmailSettings> } => {
  const bodyAttrs = mjBody ? mergedAttrs(mjBody, head.defaults) : {};
  const allAttrs = head.defaults.get("mj-all") ?? {};
  const textAttrs = head.defaults.get("mj-text") ?? {};
  const buttonAttrs = head.defaults.get("mj-button") ?? {};
  const emailWidth = parseEmailWidth(bodyAttrs.width) ?? 600;
  const rawLang = mjmlRoot?.attribs.lang?.trim();
  const direction = parseDirection(mjmlRoot?.attribs.dir);
  const buttonBg = normalizeColor(buttonAttrs["background-color"], {
    solidOnly: true,
  });
  const buttonRadius = parseBorderRadius(buttonAttrs["border-radius"]);
  const textColor = normalizeColor(textAttrs.color ?? allAttrs.color);
  const textFontSize = parseFontSize(
    textAttrs["font-size"] ?? allAttrs["font-size"]
  );

  return {
    emailWidth,
    partialSettings: {
      backgroundColor: normalizeColor(bodyAttrs["background-color"]),
      ...(direction === undefined ? {} : { direction }),
      fontFamily: sanitizeFontFamily(
        textAttrs["font-family"] ?? allAttrs["font-family"]
      ),
      ...(head.fonts.length > 0 ? { fonts: head.fonts } : {}),
      ...(rawLang ? { language: rawLang } : {}),
      ...(head.preheader === undefined ? {} : { preheader: head.preheader }),
      style: {
        ...(buttonBg === undefined ? {} : { buttonBackgroundColor: buttonBg }),
        ...(buttonRadius === undefined
          ? {}
          : { buttonBorderRadius: buttonRadius }),
        ...(textColor === undefined ? {} : { textColor }),
        ...(textFontSize === undefined ? {} : { textFontSize }),
      },
      width: emailWidth,
    },
  };
};

/**
 * Imports an MJML markup string into a validated Format `v7` `BlocksDocument`.
 *
 * @param mjml - MJML markup containing `<mjml>`, `<mj-body>`, `<mj-section>`, `<mj-wrapper>`, or `<mj-hero>`.
 * @param options - Optional `allowHtmlFallback` and `defaultLanguage`.
 * @returns Validated `ImportResult` with `format: "mjml"`.
 * @throws {ImportError} Synchronously if `mjml` is not a non-empty string or contains no MJML root/section element.
 */
export const importMjml = (
  mjml: string,
  options: ImportOptions = {}
): ImportResult => {
  if (typeof mjml !== "string" || mjml.trim() === "") {
    throw new ImportError(
      "invalid-input",
      "MJML input must be a non-empty string.",
      { format: "mjml" }
    );
  }

  const dom = parseDocument(mjml, {
    lowerCaseAttributeNames: true,
    lowerCaseTags: true,
    recognizeSelfClosing: true,
  });
  assertMaxDomDepth(dom, "mjml");
  const mjmlRoot = findElementByTag(dom, "mjml");
  const mjBody = findElementByTag(mjmlRoot ?? dom, "mj-body");
  if (
    !mjmlRoot &&
    !mjBody &&
    !findElementByTag(dom, "mj-section") &&
    !findElementByTag(dom, "mj-wrapper") &&
    !findElementByTag(dom, "mj-hero")
  ) {
    throw new ImportError(
      "invalid-structure",
      "Invalid MJML input: expected <mjml>, <mj-body>, <mj-section>, <mj-wrapper>, or <mj-hero>.",
      { format: "mjml" }
    );
  }

  const warnings: ImportWarning[] = [];
  const head = parseMjmlHead(
    findElementByTag(mjmlRoot ?? dom, "mj-head"),
    warnings
  );
  const { emailWidth, partialSettings } = buildMjmlSettings(
    mjmlRoot,
    mjBody,
    head
  );

  const rows: Row[] = [];
  const visitContainer = (
    parent: { children: ChildNode[] },
    prefix: string
  ) => {
    for (const [idx, child] of childElements(parent).entries()) {
      const tag = child.name.toLowerCase();
      if (tag === "mj-section") {
        rows.push(
          mapMjmlSection(
            child,
            head.defaults,
            emailWidth,
            options,
            warnings,
            `${prefix}[${idx}]`
          )
        );
      } else if (tag === "mj-wrapper") {
        if (options.flagExternalEspAssets === true) {
          const wrapperAttrs = mergedAttrs(child, head.defaults);
          warnIfEspAsset(
            wrapperAttrs["background-url"],
            warnings,
            `${prefix}.wrapper[${idx}].background-url`
          );
        }
        visitContainer(child, `${prefix}.wrapper[${idx}]`);
      } else if (tag === "mj-hero") {
        if (options.flagExternalEspAssets === true) {
          const heroAttrs = mergedAttrs(child, head.defaults);
          warnIfEspAsset(
            heroAttrs["background-url"],
            warnings,
            `${prefix}[${idx}].background-url`
          );
        }
        warnings.push({
          code: "lossy-layout",
          message: "Imported <mj-hero> as a standard single-column Row.",
          path: `${prefix}[${idx}]`,
        });
        const blocks: Block[] = [];
        for (const [childIdx, heroChild] of childElements(child).entries()) {
          const block = mapMjmlBlock(
            heroChild,
            head.defaults,
            options,
            warnings,
            `${prefix}[${idx}].hero[${childIdx}]`
          );
          if (block) {
            blocks.push(block);
          }
        }
        const heroBg = normalizeColor(child.attribs["background-color"]);
        rows.push({
          columns: [{ blocks, id: createId(), props: {}, width: 100 }],
          id: createId(),
          props: {
            ...parsePaddingShorthand(child.attribs.padding),
            ...(heroBg === undefined ? {} : { backgroundColor: heroBg }),
          },
        });
      } else if (tag === "mj-raw") {
        const block = mapMjmlBlock(
          child,
          head.defaults,
          options,
          warnings,
          `${prefix}[${idx}]`
        );
        if (block) {
          rows.push({
            columns: [
              { blocks: [block], id: createId(), props: {}, width: 100 },
            ],
            id: createId(),
            props: {},
          });
        }
      }
    }
  };
  visitContainer(mjBody ?? mjmlRoot ?? dom, "mj-body");

  return finalizeImportedDocument(
    "mjml",
    partialSettings,
    rows,
    warnings,
    options
  );
};
