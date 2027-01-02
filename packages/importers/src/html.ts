import type {
  Block,
  Column,
  EmailSettings,
  Row,
  TableCell,
} from "@mailquilt/core";
import { isTag, isText } from "domhandler";
import type { ChildNode, Element } from "domhandler";
import { parseDocument } from "htmlparser2";

import { warnIfEspAsset, warnIfEspCssUrls } from "./esp.js";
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
  parseAlign,
  parseBorderRadius,
  parseBorderShorthand,
  parseEmailWidth,
  parseFontSize,
  parseInlineStyle,
  parsePx,
  parseSidePaddingFromStyle,
  parseVerticalAlign,
  sanitizeFontFamily,
  sanitizeLinkUrl,
  serializeChildren,
  serializeNode,
  stripPreheaderPadding,
} from "./helpers.js";
import type { PaddingProps } from "./helpers.js";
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

const SKIP_TAGS = new Set([
  "head",
  "link",
  "meta",
  "noscript",
  "script",
  "style",
  "title",
]);

const UNRECOGNIZED_WIDGET_TAGS = new Set([
  "audio",
  "canvas",
  "details",
  "fieldset",
  "form",
  "iframe",
  "input",
  "object",
  "select",
  "svg",
  "textarea",
  "video",
]);

const INLINE_FORMATTING_TAGS = new Set([
  "a",
  "abbr",
  "b",
  "br",
  "cite",
  "code",
  "del",
  "em",
  "font",
  "i",
  "ins",
  "kbd",
  "mark",
  "q",
  "s",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "time",
  "u",
]);

const WRAPPER_CONTAINER_TAGS = new Set([
  "article",
  "center",
  "div",
  "footer",
  "header",
  "main",
  "section",
]);

const childElements = (node: { children: ChildNode[] }): Element[] =>
  node.children.filter((child): child is Element => isTag(child));

const significantChildren = (node: { children: ChildNode[] }): ChildNode[] =>
  node.children.filter((child) => {
    if (isTag(child)) {
      return !SKIP_TAGS.has(child.name.toLowerCase());
    }
    if (isText(child)) {
      return child.data.replaceAll("\u00A0", " ").trim() !== "";
    }
    return false;
  });

const findFirstTag = (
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

const containsScriptTag = (root: { children: ChildNode[] }): boolean =>
  findFirstTag(root, "script") !== undefined;

const isHiddenPreheader = (el: Element): boolean => {
  const styles = parseInlineStyle(el.attribs.style);
  const display = styles.display?.toLowerCase();
  const maxHeight = styles["max-height"]?.toLowerCase();
  const msoHide = styles["mso-hide"]?.toLowerCase();
  const opacity = styles.opacity?.trim();
  return (
    display === "none" ||
    msoHide === "all" ||
    maxHeight === "0" ||
    maxHeight === "0px" ||
    opacity === "0"
  );
};

const collectDirectTableRows = (table: Element): Element[] => {
  const trs: Element[] = [];
  for (const child of childElements(table)) {
    const tag = child.name.toLowerCase();
    if (tag === "tr") {
      trs.push(child);
    } else if (tag === "thead" || tag === "tbody" || tag === "tfoot") {
      for (const grand of childElements(child)) {
        if (grand.name.toLowerCase() === "tr") {
          trs.push(grand);
        }
      }
    }
  }
  return trs;
};

const directCells = (tr: Element): Element[] =>
  childElements(tr).filter((c) => {
    const tag = c.name.toLowerCase();
    return tag === "td" || tag === "th";
  });

const hasNestedStructuralTag = (root: Element): boolean => {
  const stack: Element[] = childElements(root).toReversed();
  while (stack.length > 0) {
    const child = stack.pop();
    if (!child) {
      continue;
    }
    const tag = child.name.toLowerCase();
    if (
      tag === "table" ||
      tag === "img" ||
      tag === "ul" ||
      tag === "ol" ||
      tag === "hr" ||
      UNRECOGNIZED_WIDGET_TAGS.has(tag)
    ) {
      return true;
    }
    for (let i = child.children.length - 1; i >= 0; i -= 1) {
      const next = child.children[i];
      if (next && isTag(next)) {
        stack.push(next);
      }
    }
  }
  return false;
};

/** Memoized O(N) check for whether a wrapper container holds a layout `<table>` inside nested wrappers. */
const wrapperContainsTable = (
  el: Element,
  cache: WeakMap<Element, boolean>
): boolean => {
  const cached = cache.get(el);
  if (cached !== undefined) {
    return cached;
  }
  let found = false;
  for (const child of childElements(el)) {
    const childTag = child.name.toLowerCase();
    if (
      childTag === "table" ||
      (WRAPPER_CONTAINER_TAGS.has(childTag) &&
        wrapperContainsTable(child, cache))
    ) {
      found = true;
      break;
    }
  }
  cache.set(el, found);
  return found;
};

const isStyledButtonAnchor = (anchor: Element): boolean => {
  const styles = parseInlineStyle(anchor.attribs.style);
  const hasBg =
    normalizeColor(styles["background-color"] ?? styles.background, {
      solidOnly: true,
    }) !== undefined;
  const hasPadding =
    styles.padding !== undefined ||
    styles["padding-top"] !== undefined ||
    styles["padding-left"] !== undefined;
  const display = styles.display?.toLowerCase();
  const isBoxLike =
    display === "inline-block" ||
    display === "block" ||
    styles["border-radius"] !== undefined;
  return hasBg && (hasPadding || isBoxLike);
};

const anchorToButtonBlock = (
  anchor: Element,
  containerStyles: Readonly<Record<string, string>>,
  containerAlign: string | undefined,
  warnings: ImportWarning[],
  path: string,
  normalizeMergeTags = false
): Block | undefined => {
  const label = nodeTextContent(anchor).replaceAll(/\s+/gu, " ").trim();
  if (label === "") {
    return undefined;
  }
  const styles = parseInlineStyle(anchor.attribs.style);
  const backgroundColor = normalizeColor(
    styles["background-color"] ??
      styles.background ??
      containerStyles["background-color"],
    { solidOnly: true }
  );
  const color = normalizeColor(styles.color ?? containerStyles.color);
  const borderRadius = parseBorderRadius(
    styles["border-radius"] ?? containerStyles["border-radius"]
  );
  const align = parseAlign(
    containerStyles["text-align"] ?? containerAlign ?? styles["text-align"]
  );
  const href = sanitizeLinkUrl(
    anchor.attribs.href,
    warnings,
    path,
    normalizeMergeTags
  );
  return {
    id: createId(),
    props: {
      ...(align === undefined ? {} : { align }),
      ...(backgroundColor === undefined ? {} : { backgroundColor }),
      ...(borderRadius === undefined ? {} : { borderRadius }),
      ...(color === undefined ? {} : { color }),
      ...(href === undefined ? {} : { href }),
      label,
    },
    type: "button",
  };
};

const hasAnyStyleKey = (
  styles: Readonly<Record<string, string>>,
  keys: readonly string[]
): boolean => keys.some((key) => styles[key] !== undefined);

const BORDER_STYLE_KEYS = [
  "border",
  "border-width",
  "border-color",
  "border-radius",
] as const;

const PADDING_STYLE_KEYS = ["padding", "padding-top", "padding-left"] as const;

const hasWhiteCellButtonCue = (
  cellStyles: Readonly<Record<string, string>>,
  anchorStyles: Readonly<Record<string, string>>
): boolean => {
  if (
    hasAnyStyleKey(cellStyles, BORDER_STYLE_KEYS) ||
    hasAnyStyleKey(anchorStyles, BORDER_STYLE_KEYS)
  ) {
    return true;
  }
  const hasPadding =
    hasAnyStyleKey(cellStyles, PADDING_STYLE_KEYS) ||
    hasAnyStyleKey(anchorStyles, PADDING_STYLE_KEYS);
  if (!hasPadding) {
    return false;
  }
  const anchorColor = normalizeColor(anchorStyles.color);
  return anchorColor !== undefined && anchorColor.toLowerCase() !== "#ffffff";
};

const tryButtonTable = (
  table: Element,
  warnings: ImportWarning[],
  path: string,
  normalizeMergeTags = false
): Block | undefined => {
  const trs = collectDirectTableRows(table);
  if (trs.length !== 1) {
    return undefined;
  }
  const cells = directCells(trs[0] as Element);
  if (cells.length !== 1) {
    return undefined;
  }
  const cell = cells[0] as Element;
  const sig = significantChildren(cell);
  const [only] = sig;
  if (
    sig.length !== 1 ||
    !only ||
    !isTag(only) ||
    only.name.toLowerCase() !== "a"
  ) {
    return undefined;
  }
  if (findFirstTag(only, "img")) {
    return undefined;
  }
  const cellStyles = parseInlineStyle(cell.attribs.style);
  const cellBg = normalizeColor(
    cellStyles["background-color"] ?? cell.attribs.bgcolor,
    { solidOnly: true }
  );
  const anchorStyles = parseInlineStyle(only.attribs.style);
  const anchorBg = normalizeColor(
    anchorStyles["background-color"] ?? anchorStyles.background,
    { solidOnly: true }
  );
  const effectiveBg = anchorBg ?? cellBg;
  if (!effectiveBg) {
    return undefined;
  }
  if (
    effectiveBg.toLowerCase() === "#ffffff" &&
    !isStyledButtonAnchor(only) &&
    !hasWhiteCellButtonCue(cellStyles, anchorStyles)
  ) {
    return undefined;
  }
  return anchorToButtonBlock(
    only,
    {
      ...cellStyles,
      ...(cellBg ? { "background-color": cellBg } : {}),
    },
    table.attribs.align ?? cell.attribs.align,
    warnings,
    path,
    normalizeMergeTags
  );
};

const parseTableRowCells = (tr: Element): TableCell[] | undefined => {
  const cells = directCells(tr);
  if (cells.length < 2 || cells.length > 8) {
    return undefined;
  }
  const rowCells: TableCell[] = [];
  for (const cell of cells) {
    if (hasNestedStructuralTag(cell)) {
      return undefined;
    }
    const text = nodeTextContent(cell).replaceAll(/\s+/gu, " ").trim();
    const styles = parseInlineStyle(cell.attribs.style);
    const align = parseAlign(styles["text-align"] ?? cell.attribs.align);
    rowCells.push(align === undefined ? { text } : { align, text });
  }
  return rowCells;
};

const tryDataTable = (table: Element): Block | undefined => {
  if (table.attribs.role?.toLowerCase() === "presentation") {
    return undefined;
  }
  const trs = collectDirectTableRows(table);
  if (trs.length < 2 || trs.length > 50) {
    return undefined;
  }
  const hasExplicitHeader =
    childElements(table).some((c) => c.name.toLowerCase() === "thead") ||
    directCells(trs[0] as Element).some((c) => c.name.toLowerCase() === "th");

  const parsedRows: TableCell[][] = [];
  for (const tr of trs) {
    const rowCells = parseTableRowCells(tr);
    if (!rowCells) {
      return undefined;
    }
    parsedRows.push(rowCells);
  }

  const colCount = parsedRows[0]?.length ?? 0;
  if (colCount < 2 || !parsedRows.every((r) => r.length === colCount)) {
    return undefined;
  }
  if (!hasExplicitHeader) {
    const maxCellLength = Math.max(
      ...parsedRows.flatMap((row) => row.map((cell) => cell.text.length))
    );
    if (maxCellLength > 60) {
      return undefined;
    }
  }

  const tableStyles = parseInlineStyle(table.attribs.style);
  const color = normalizeColor(tableStyles.color);
  const fontSize = parseFontSize(tableStyles["font-size"]);
  return {
    id: createId(),
    props: {
      ...(color === undefined ? {} : { color }),
      ...(fontSize === undefined ? {} : { fontSize }),
      headerRow: hasExplicitHeader,
      rows: parsedRows,
    },
    type: "table",
  };
};

const isEmptySpacerElement = (el: Element): number | undefined => {
  const text = nodeTextContent(el).replaceAll("\u00A0", "").trim();
  if (
    text !== "" ||
    childElements(el).some((c) => c.name.toLowerCase() !== "br")
  ) {
    return undefined;
  }
  const styles = parseInlineStyle(el.attribs.style);
  return parsePx(styles.height ?? el.attribs.height ?? styles["line-height"], {
    max: 1000,
    min: 4,
  });
};

const isPureInlineOrSimpleTextContainer = (el: Element): boolean => {
  for (const child of el.children) {
    if (isText(child) || !isTag(child)) {
      continue;
    }
    const tag = child.name.toLowerCase();
    if (SKIP_TAGS.has(tag)) {
      continue;
    }
    if (
      !INLINE_FORMATTING_TAGS.has(tag) ||
      (tag === "a" && isStyledButtonAnchor(child)) ||
      !isPureInlineOrSimpleTextContainer(child)
    ) {
      return false;
    }
  }
  return true;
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

interface HtmlImportState {
  emailWidth?: number;
  readonly options: ImportOptions;
  preheader?: string;
  readonly tableCache: WeakMap<Element, boolean>;
  readonly warnings: ImportWarning[];
}

const mapHeadingElement = (
  el: Element,
  rawLevel: number,
  styles: Readonly<Record<string, string>>,
  padding: PaddingProps,
  state: HtmlImportState,
  path: string
): Block => {
  const align = parseAlign(styles["text-align"] ?? el.attribs.align);
  const color = normalizeColor(styles.color);
  const fontSize = parseFontSize(styles["font-size"]);
  return {
    id: createId(),
    props: {
      ...padding,
      ...(align === undefined ? {} : { align }),
      ...(color === undefined ? {} : { color }),
      content: htmlFragmentToHeadingText(
        serializeChildren(el.children),
        state.warnings,
        path,
        state.options.normalizeMergeTags === true
      ),
      ...(fontSize === undefined ? {} : { fontSize }),
      level: toHeadingLevel(rawLevel),
    },
    type: "heading",
  };
};

const mapDividerElement = (
  el: Element,
  styles: Readonly<Record<string, string>>,
  padding: PaddingProps
): Block => {
  const border = parseBorderShorthand(styles["border-top"] ?? styles.border);
  const color =
    border.borderColor ??
    normalizeColor(
      styles["border-color"] ?? styles["background-color"] ?? el.attribs.color
    );
  const thickness =
    border.borderWidth ??
    parsePx(styles.height ?? el.attribs.size, { max: 100, min: 1 });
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

const mapAnchorElement = (
  el: Element,
  styles: Readonly<Record<string, string>>,
  padding: PaddingProps,
  state: HtmlImportState,
  path: string
): Block[] => {
  const sig = significantChildren(el);
  const [only] = sig;
  if (
    sig.length === 1 &&
    only &&
    isTag(only) &&
    only.name.toLowerCase() === "img"
  ) {
    const imgStyles = parseInlineStyle(only.attribs.style);
    return [
      createImageBlock(
        {
          align: parseAlign(only.attribs.align ?? styles["text-align"]),
          alt: only.attribs.alt,
          href: el.attribs.href,
          padding,
          src: only.attribs.src,
          title: only.attribs.title ?? el.attribs.title,
          width: only.attribs.width ?? imgStyles.width,
        },
        state.warnings,
        path,
        state.options.normalizeMergeTags === true
      ),
    ];
  }
  if (isStyledButtonAnchor(el)) {
    const btn = anchorToButtonBlock(
      el,
      {},
      undefined,
      state.warnings,
      path,
      state.options.normalizeMergeTags === true
    );
    return btn ? [btn] : [];
  }
  const align = parseAlign(styles["text-align"] ?? el.attribs.align);
  const color = normalizeColor(styles.color);
  const fontSize = parseFontSize(styles["font-size"]);
  return [
    {
      id: createId(),
      props: {
        ...padding,
        ...(align === undefined ? {} : { align }),
        ...(color === undefined ? {} : { color }),
        content: htmlFragmentToRichText(
          serializeNode(el),
          state.warnings,
          path,
          state.options.normalizeMergeTags === true
        ),
        ...(fontSize === undefined ? {} : { fontSize }),
      },
      type: "text",
    },
  ];
};

const isUnwrappableTextChild = (el: Element): boolean => {
  const onlyTag = el.name.toLowerCase();
  if (onlyTag === "img") {
    return true;
  }
  if (onlyTag === "a") {
    return isStyledButtonAnchor(el) || Boolean(findFirstTag(el, "img"));
  }
  return (
    INLINE_FORMATTING_TAGS.has(onlyTag) &&
    !isPureInlineOrSimpleTextContainer(el)
  );
};

const mapTextBlockElement = (
  el: Element,
  tag: string,
  styles: Readonly<Record<string, string>>,
  padding: PaddingProps,
  state: HtmlImportState,
  path: string
): Block[] => {
  const sig = significantChildren(el);
  const [only] = sig;
  const align = parseAlign(styles["text-align"] ?? el.attribs.align);
  if (sig.length === 1 && only && isTag(only) && isUnwrappableTextChild(only)) {
    const unwrapped = extractBlocksFromElement(
      only,
      state,
      `${path}.${only.name.toLowerCase()}`
    );
    if (align !== undefined && unwrapped.length === 1) {
      const [first] = unwrapped;
      if (
        first &&
        (first.type === "image" || first.type === "button") &&
        first.props.align === undefined
      ) {
        first.props.align = align;
      }
    }
    return unwrapped;
  }
  const color = normalizeColor(styles.color);
  const fontSize = parseFontSize(styles["font-size"]);
  const html =
    tag === "ul" || tag === "ol"
      ? serializeNode(el)
      : serializeChildren(el.children);
  return [
    {
      id: createId(),
      props: {
        ...padding,
        ...(align === undefined ? {} : { align }),
        ...(color === undefined ? {} : { color }),
        content: htmlFragmentToRichText(
          html,
          state.warnings,
          path,
          state.options.normalizeMergeTags === true
        ),
        ...(fontSize === undefined ? {} : { fontSize }),
      },
      type: "text",
    },
  ];
};

const mapSimpleContainerElement = (
  el: Element,
  styles: Readonly<Record<string, string>>,
  padding: PaddingProps,
  state: HtmlImportState,
  path: string
): Block[] => {
  const text = nodeTextContent(el).replaceAll(/\s+/gu, " ").trim();
  if (text === "") {
    return [];
  }
  const align = parseAlign(styles["text-align"] ?? el.attribs.align);
  const color = normalizeColor(styles.color);
  const fontSize = parseFontSize(styles["font-size"]);
  const boxBg = normalizeColor(styles["background-color"]);
  return [
    {
      id: createId(),
      props: {
        ...padding,
        ...(align === undefined ? {} : { align }),
        ...(boxBg === undefined ? {} : { boxBackgroundColor: boxBg }),
        ...(color === undefined ? {} : { color }),
        content: htmlFragmentToRichText(
          serializeChildren(el.children),
          state.warnings,
          path,
          state.options.normalizeMergeTags === true
        ),
        ...(fontSize === undefined ? {} : { fontSize }),
      },
      type: "text",
    },
  ];
};

const mapTableBlockElement = (
  el: Element,
  state: HtmlImportState,
  path: string
): Block[] => {
  const special =
    tryButtonTable(
      el,
      state.warnings,
      path,
      state.options.normalizeMergeTags === true
    ) ?? tryDataTable(el);
  if (special) {
    return [special];
  }
  const nestedBlocks: Block[] = [];
  for (const [trIdx, tr] of collectDirectTableRows(el).entries()) {
    for (const [cellIdx, cell] of directCells(tr).entries()) {
      nestedBlocks.push(
        ...extractBlocksFromChildren(
          cell.children,
          state,
          `${path}.tr[${trIdx}].td[${cellIdx}]`
        )
      );
    }
  }
  return nestedBlocks;
};

const mapKnownTagToBlocks = (
  tag: string,
  el: Element,
  styles: Readonly<Record<string, string>>,
  padding: PaddingProps,
  state: HtmlImportState,
  path: string
): Block[] | undefined => {
  const headingMatch = /^h(?<lvl>[1-6])$/iu.exec(tag);
  if (headingMatch?.groups?.lvl) {
    return [
      mapHeadingElement(
        el,
        Number(headingMatch.groups.lvl),
        styles,
        padding,
        state,
        path
      ),
    ];
  }
  if (tag === "hr") {
    return [mapDividerElement(el, styles, padding)];
  }
  if (tag === "img") {
    return [
      createImageBlock(
        {
          align: parseAlign(el.attribs.align ?? styles["text-align"]),
          alt: el.attribs.alt,
          padding,
          src: el.attribs.src,
          title: el.attribs.title,
          width: el.attribs.width ?? styles.width,
        },
        state.warnings,
        path,
        state.options.normalizeMergeTags === true
      ),
    ];
  }
  if (tag === "a") {
    return mapAnchorElement(el, styles, padding, state, path);
  }
  if (tag === "p" || tag === "ul" || tag === "ol" || tag === "blockquote") {
    return mapTextBlockElement(el, tag, styles, padding, state, path);
  }
  if (tag === "table") {
    return mapTableBlockElement(el, state, path);
  }
  return undefined;
};

const extractBlocksFromElement = (
  el: Element,
  state: HtmlImportState,
  path: string
): Block[] => {
  const tag = el.name.toLowerCase();
  if (SKIP_TAGS.has(tag)) {
    return [];
  }
  if (isHiddenPreheader(el)) {
    const text = stripPreheaderPadding(nodeTextContent(el))
      .replaceAll(/\s+/gu, " ")
      .trim();
    if (text && state.preheader === undefined) {
      state.preheader = text;
    }
    return [];
  }

  const styles = parseInlineStyle(el.attribs.style);
  const padding = parseSidePaddingFromStyle(styles);

  if (UNRECOGNIZED_WIDGET_TAGS.has(tag)) {
    const fallback = createFallbackBlock(
      serializeNode(el),
      state.options,
      state.warnings,
      `Preserved <${tag}> element via HTML fallback.`,
      path
    );
    return fallback ? [fallback] : [];
  }

  const mapped = mapKnownTagToBlocks(tag, el, styles, padding, state, path);
  if (mapped !== undefined) {
    return mapped;
  }
  const spacerHeight = isEmptySpacerElement(el);
  if (spacerHeight !== undefined) {
    return [
      { id: createId(), props: { height: spacerHeight }, type: "spacer" },
    ];
  }
  if (isPureInlineOrSimpleTextContainer(el)) {
    return mapSimpleContainerElement(el, styles, padding, state, path);
  }
  return extractBlocksFromChildren(el.children, state, path);
};

const extractBlocksFromChildren = (
  nodes: readonly ChildNode[],
  state: HtmlImportState,
  path: string
): Block[] => {
  const blocks: Block[] = [];
  let inlineHtml = "";

  const flushInline = () => {
    if (inlineHtml.trim() !== "") {
      const dom = parseDocument(inlineHtml);
      const plain = dom.children
        .map(nodeTextContent)
        .join("")
        .replaceAll("\u00A0", " ")
        .trim();
      if (plain !== "") {
        blocks.push({
          id: createId(),
          props: {
            content: htmlFragmentToRichText(
              inlineHtml,
              state.warnings,
              path,
              state.options.normalizeMergeTags === true
            ),
          },
          type: "text",
        });
      }
    }
    inlineHtml = "";
  };

  for (const [idx, node] of nodes.entries()) {
    if (isText(node)) {
      if (node.data.replaceAll("\u00A0", " ").trim() !== "") {
        inlineHtml += serializeNode(node);
      }
      continue;
    }
    if (!isTag(node)) {
      continue;
    }
    const tag = node.name.toLowerCase();
    if (SKIP_TAGS.has(tag)) {
      continue;
    }
    if (
      INLINE_FORMATTING_TAGS.has(tag) &&
      !(
        tag === "a" &&
        (isStyledButtonAnchor(node) || findFirstTag(node, "img"))
      ) &&
      isPureInlineOrSimpleTextContainer(node)
    ) {
      inlineHtml += serializeNode(node);
      continue;
    }
    flushInline();
    blocks.push(...extractBlocksFromElement(node, state, `${path}[${idx}]`));
  }
  flushInline();
  return blocks;
};

const parseCellWidthWeight = (cell: Element, emailWidth: number): number => {
  const styles = parseInlineStyle(cell.attribs.style);
  const raw = styles.width ?? cell.attribs.width;
  if (!raw) {
    return 1;
  }
  const pct = /^(?<pct>\d+(?:\.\d+)?)%$/u.exec(raw.trim());
  if (pct?.groups?.pct) {
    return Math.max(1, Number(pct.groups.pct));
  }
  const px = parsePx(raw, { max: 2400, min: 1 });
  if (px !== undefined && emailWidth > 0) {
    return Math.max(1, (px / emailWidth) * 100);
  }
  return 1;
};

const extractRowsFromSingleCellTr = (
  onlyCell: Element,
  trBg: string | undefined,
  state: HtmlImportState,
  trPath: string
): Row[] => {
  const cellStyles = parseInlineStyle(onlyCell.attribs.style);
  const cellBg =
    normalizeColor(
      cellStyles["background-color"] ?? onlyCell.attribs.bgcolor
    ) ?? trBg;
  const sig = significantChildren(onlyCell);
  const allTables =
    sig.length > 0 &&
    sig.every((child) => isTag(child) && child.name.toLowerCase() === "table");
  if (allTables) {
    const unwrapped: Row[] = [];
    for (const [subIdx, sub] of sig.entries()) {
      for (const subRow of extractRowsFromTable(
        sub as Element,
        state,
        `${trPath}.table[${subIdx}]`
      )) {
        if (
          cellBg !== undefined &&
          subRow.props.backgroundColor === undefined
        ) {
          subRow.props.backgroundColor = cellBg;
        }
        unwrapped.push(subRow);
      }
    }
    return unwrapped;
  }

  const spacerHeight = isEmptySpacerElement(onlyCell);
  if (spacerHeight !== undefined) {
    return [
      {
        columns: [
          {
            blocks: [
              {
                id: createId(),
                props: { height: spacerHeight },
                type: "spacer",
              },
            ],
            id: createId(),
            props: {},
            width: 100,
          },
        ],
        id: createId(),
        props: cellBg === undefined ? {} : { backgroundColor: cellBg },
      },
    ];
  }

  const blocks = extractBlocksFromChildren(
    onlyCell.children,
    state,
    `${trPath}.td[0]`
  );
  if (blocks.length === 0) {
    return [];
  }
  return [
    {
      columns: [{ blocks, id: createId(), props: {}, width: 100 }],
      id: createId(),
      props: {
        ...parseSidePaddingFromStyle(cellStyles),
        ...(cellBg === undefined ? {} : { backgroundColor: cellBg }),
      },
    },
  ];
};

const extractRowFromMultiCellTr = (
  cells: readonly Element[],
  trBg: string | undefined,
  state: HtmlImportState,
  trPath: string
): Row | undefined => {
  const columns: Column[] = [];
  for (const [cellIdx, cell] of cells.entries()) {
    const cellStyles = parseInlineStyle(cell.attribs.style);
    const cellBg = normalizeColor(
      cellStyles["background-color"] ?? cell.attribs.bgcolor
    );
    const verticalAlign = parseVerticalAlign(
      cellStyles["vertical-align"] ?? cell.attribs.valign
    );
    columns.push({
      blocks: extractBlocksFromChildren(
        cell.children,
        state,
        `${trPath}.td[${cellIdx}]`
      ),
      id: createId(),
      props: {
        ...parseSidePaddingFromStyle(cellStyles),
        ...parseBorderShorthand(cellStyles.border),
        ...(cellBg === undefined ? {} : { backgroundColor: cellBg }),
        ...(verticalAlign === undefined ? {} : { verticalAlign }),
      },
      width: parseCellWidthWeight(cell, state.emailWidth ?? 600),
    });
  }
  if (!columns.some((col) => col.blocks.length > 0)) {
    return undefined;
  }
  return {
    columns: clampRowColumns(columns, state.warnings, trPath),
    id: createId(),
    props: trBg === undefined ? {} : { backgroundColor: trBg },
  };
};

const maybeRecordEmailWidth = (
  rawWidth: unknown,
  state: HtmlImportState
): void => {
  if (state.emailWidth !== undefined) {
    return;
  }
  const candidate = parseEmailWidth(rawWidth);
  if (candidate !== undefined && candidate >= 400 && candidate <= 900) {
    state.emailWidth = candidate;
  }
};

const extractRowsFromTable = (
  table: Element,
  state: HtmlImportState,
  path: string
): Row[] => {
  const tableStyles = parseInlineStyle(table.attribs.style);
  maybeRecordEmailWidth(
    tableStyles["max-width"] ?? tableStyles.width ?? table.attribs.width,
    state
  );

  const special =
    tryButtonTable(
      table,
      state.warnings,
      path,
      state.options.normalizeMergeTags === true
    ) ?? tryDataTable(table);
  if (special) {
    return [
      {
        columns: [{ blocks: [special], id: createId(), props: {}, width: 100 }],
        id: createId(),
        props: {},
      },
    ];
  }

  const tableBg = normalizeColor(
    tableStyles["background-color"] ?? table.attribs.bgcolor
  );
  const rows: Row[] = [];
  for (const [trIdx, tr] of collectDirectTableRows(table).entries()) {
    const trPath = `${path}.tr[${trIdx}]`;
    const trStyles = parseInlineStyle(tr.attribs.style);
    const trBg =
      normalizeColor(trStyles["background-color"] ?? tr.attribs.bgcolor) ??
      tableBg;
    const cells = directCells(tr);
    if (cells.length === 0) {
      continue;
    }
    if (cells.length === 1) {
      rows.push(
        ...extractRowsFromSingleCellTr(cells[0] as Element, trBg, state, trPath)
      );
      continue;
    }
    const multiRow = extractRowFromMultiCellTr(cells, trBg, state, trPath);
    if (multiRow) {
      rows.push(multiRow);
    }
  }
  return rows;
};

const extractWrapperContainerRows = (
  node: Element,
  tag: string,
  idx: number,
  state: HtmlImportState,
  path: string
): Row[] => {
  const divStyles = parseInlineStyle(node.attribs.style);
  maybeRecordEmailWidth(divStyles["max-width"] ?? divStyles.width, state);
  const divBg = normalizeColor(divStyles["background-color"]);
  const nestedRows = extractRowsFromNodes(
    node.children,
    state,
    `${path}.${tag}[${idx}]`
  );
  for (const row of nestedRows) {
    if (divBg !== undefined && row.props.backgroundColor === undefined) {
      row.props.backgroundColor = divBg;
    }
  }
  return nestedRows;
};

const extractRowsFromNodes = (
  nodes: readonly ChildNode[],
  state: HtmlImportState,
  path: string
): Row[] => {
  const rows: Row[] = [];
  let looseBlocks: Block[] = [];

  const flushLooseBlocks = () => {
    if (looseBlocks.length > 0) {
      rows.push({
        columns: [
          { blocks: looseBlocks, id: createId(), props: {}, width: 100 },
        ],
        id: createId(),
        props: {},
      });
      looseBlocks = [];
    }
  };

  for (const [idx, node] of nodes.entries()) {
    if (isText(node)) {
      if (node.data.replaceAll("\u00A0", " ").trim() !== "") {
        looseBlocks.push({
          id: createId(),
          props: {
            content: htmlFragmentToRichText(
              serializeNode(node),
              state.warnings,
              `${path}[${idx}]`,
              state.options.normalizeMergeTags === true
            ),
          },
          type: "text",
        });
      }
      continue;
    }
    if (!isTag(node)) {
      continue;
    }
    const tag = node.name.toLowerCase();
    if (SKIP_TAGS.has(tag)) {
      continue;
    }
    if (isHiddenPreheader(node)) {
      const text = stripPreheaderPadding(nodeTextContent(node))
        .replaceAll(/\s+/gu, " ")
        .trim();
      if (text && state.preheader === undefined) {
        state.preheader = text;
      }
      continue;
    }
    if (tag === "table") {
      flushLooseBlocks();
      rows.push(...extractRowsFromTable(node, state, `${path}.table[${idx}]`));
      continue;
    }
    if (
      WRAPPER_CONTAINER_TAGS.has(tag) &&
      wrapperContainsTable(node, state.tableCache)
    ) {
      flushLooseBlocks();
      rows.push(...extractWrapperContainerRows(node, tag, idx, state, path));
      continue;
    }
    looseBlocks.push(
      ...extractBlocksFromElement(node, state, `${path}[${idx}]`)
    );
  }
  flushLooseBlocks();
  return rows;
};

const scanHtmlBackgroundEspAssets = (
  root: { children: ChildNode[] },
  warnings: ImportWarning[]
): void => {
  const stack: ChildNode[] = [...root.children];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || !isTag(node)) {
      continue;
    }
    const tag = node.name.toLowerCase();
    if (tag === "script") {
      continue;
    }
    if (node.attribs.background) {
      warnIfEspAsset(node.attribs.background, warnings, `${tag}.background`);
    }
    if (node.attribs.style) {
      warnIfEspCssUrls(node.attribs.style, warnings, `${tag}.style`);
    }
    for (let i = node.children.length - 1; i >= 0; i -= 1) {
      const child = node.children[i];
      if (child) {
        stack.push(child);
      }
    }
  }
};

/**
 * Best-effort importer turning arbitrary email HTML into a validated Format
 * `v7` `BlocksDocument`, stripping `<script>` tags and optionally wrapping
 * unrecognized fragments in sanitized HTML Blocks (`allowHtmlFallback`).
 *
 * @param html - Raw email HTML string.
 * @param options - Optional `allowHtmlFallback` and `defaultLanguage`.
 * @returns Validated `ImportResult` with `format: "html"`.
 * @throws {ImportError} Synchronously if `html` is not a non-empty string.
 */
export const importHtml = (
  html: string,
  options: ImportOptions = {}
): ImportResult => {
  if (typeof html !== "string" || html.trim() === "") {
    throw new ImportError(
      "invalid-input",
      "HTML input must be a non-empty string.",
      { format: "html" }
    );
  }

  const dom = parseDocument(html);
  assertMaxDomDepth(dom, "html");
  const warnings: ImportWarning[] = [];
  if (containsScriptTag(dom)) {
    warnings.push({
      code: "stripped-script",
      message: "Removed <script> tags during HTML import.",
    });
  }

  const htmlEl = findFirstTag(dom, "html");
  const bodyEl = findFirstTag(dom, "body");
  const bodyStyles = bodyEl ? parseInlineStyle(bodyEl.attribs.style) : {};
  const rawLang = htmlEl?.attribs.lang?.trim();
  const direction = parseDirection(bodyEl?.attribs.dir ?? htmlEl?.attribs.dir);
  const textColor = normalizeColor(bodyStyles.color);

  if (options.flagExternalEspAssets === true) {
    scanHtmlBackgroundEspAssets(dom, warnings);
  }

  const state: HtmlImportState = {
    options,
    tableCache: new WeakMap(),
    warnings,
  };
  const rows = extractRowsFromNodes(
    bodyEl ? bodyEl.children : dom.children,
    state,
    "body"
  );

  const partialSettings: Partial<EmailSettings> = {
    backgroundColor: normalizeColor(
      bodyStyles["background-color"] ?? bodyEl?.attribs.bgcolor
    ),
    ...(direction === undefined ? {} : { direction }),
    fontFamily: sanitizeFontFamily(bodyStyles["font-family"]),
    ...(rawLang ? { language: rawLang } : {}),
    ...(state.preheader === undefined ? {} : { preheader: state.preheader }),
    ...(textColor === undefined ? {} : { style: { textColor } }),
    ...(state.emailWidth === undefined ? {} : { width: state.emailWidth }),
  };

  return finalizeImportedDocument(
    "html",
    partialSettings,
    rows,
    warnings,
    options
  );
};
