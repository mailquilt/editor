import type {
  Block,
  RichTextDocument,
  RichTextHardBreak,
  RichTextHeadingDocument,
  RichTextListItem,
  RichTextMark,
  RichTextMergeTag,
  RichTextParagraph,
  RichTextText,
  Row,
  TableCell,
} from "@mailquilt/core";
import {
  isMergeTagName,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
} from "@mailquilt/core/internal";

import {
  createId,
  createImageBlock,
  finalizeImportedDocument,
  sanitizeLinkUrl,
} from "./helpers.js";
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

type RichInline = RichTextText | RichTextHardBreak | RichTextMergeTag;

const HEADING_PATTERN = /^(?<hashes>#{1,6})[ \t]+(?<text>.+?)[ \t]*$/u;
const HR_PATTERN = /^(?<char>[-*_])(?:[ \t]*\k<char>){2,}[ \t]*$/u;
const BULLET_LIST_PATTERN = /^[ \t]*[-*][ \t]+(?<item>.+)$/u;
const ORDERED_LIST_PATTERN = /^[ \t]*\d+\.[ \t]+(?<item>.+)$/u;
const BUTTON_PATTERN = /^\[\[(?<label>[^\]]+)\]\]\((?<url>[^)\n]+)\)$/u;
const TABLE_DELIM_CELL = /^:?-{1,}:?$/u;
const ALNUM_PATTERN = /[A-Za-z\d]/u;

const marksEqual = (
  a: readonly RichTextMark[] | undefined,
  b: readonly RichTextMark[] | undefined
): boolean => {
  if (a === b) {
    return true;
  }
  if (!a || !b || a.length !== b.length) {
    return false;
  }
  return a.every((mark, idx) => {
    const other = b[idx];
    if (!other || mark.type !== other.type) {
      return false;
    }
    if (mark.type === "link" && other.type === "link") {
      return mark.attrs.href === other.attrs.href;
    }
    return true;
  });
};

const dedupeMarks = (marks: readonly RichTextMark[]): RichTextMark[] => {
  const seen = new Set<string>();
  const result: RichTextMark[] = [];
  for (const mark of marks) {
    if (!seen.has(mark.type)) {
      seen.add(mark.type);
      result.push(mark);
    }
  }
  return result;
};

const pushText = (
  target: RichInline[],
  text: string,
  marks: readonly RichTextMark[]
): void => {
  if (text === "") {
    return;
  }
  const cleanMarks = marks.length > 0 ? dedupeMarks(marks) : undefined;
  const previous = target.at(-1);
  if (previous?.type === "text" && marksEqual(previous.marks, cleanMarks)) {
    previous.text += text;
    return;
  }
  target.push({
    ...(cleanMarks ? { marks: cleanMarks } : {}),
    text,
    type: "text",
  });
};

const findClosingDelimiter = (
  input: string,
  from: number,
  delimiter: string,
  requireBoundary: boolean
): number => {
  let pos = from;
  while (pos < input.length) {
    const idx = input.indexOf(delimiter, pos);
    if (idx === -1) {
      return -1;
    }
    if (delimiter.length === 1 && input[idx + 1] === delimiter) {
      pos = idx + 2;
      continue;
    }
    if (requireBoundary) {
      const next = input[idx + delimiter.length];
      if (next !== undefined && ALNUM_PATTERN.test(next)) {
        pos = idx + delimiter.length;
        continue;
      }
    }
    if (idx > from) {
      return idx;
    }
    pos = idx + delimiter.length;
  }
  return -1;
};

const findClosingParen = (input: string, openIndex: number): number => {
  let depth = 1;
  for (let i = openIndex + 1; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === "(") {
      depth += 1;
    } else if (ch === ")") {
      depth -= 1;
      if (depth === 0) {
        return i;
      }
    }
  }
  return -1;
};

const splitImageUrlAndTitle = (
  raw: string
): { src: string; title?: string } => {
  const trimmed = raw.trim();
  const titleMatch =
    /^(?<src>\S+)[ \t]+(?<quote>["'])(?<title>.*)\k<quote>$/u.exec(trimmed);
  if (titleMatch?.groups?.src) {
    return {
      src: titleMatch.groups.src,
      ...(titleMatch.groups.title ? { title: titleMatch.groups.title } : {}),
    };
  }
  return { src: trimmed };
};

const parseStandaloneImage = (
  line: string
): { alt: string; href?: string; src: string; title?: string } | undefined => {
  if (line.startsWith("[![")) {
    const altEnd = line.indexOf("](", 3);
    if (altEnd === -1) {
      return undefined;
    }
    const imgEnd = findClosingParen(line, altEnd + 1);
    if (imgEnd === -1 || !line.startsWith("](", imgEnd + 1)) {
      return undefined;
    }
    const hrefEnd = findClosingParen(line, imgEnd + 2);
    if (hrefEnd !== line.length - 1) {
      return undefined;
    }
    const alt = line.slice(3, altEnd);
    const { src, title } = splitImageUrlAndTitle(
      line.slice(altEnd + 2, imgEnd)
    );
    const href = line.slice(imgEnd + 3, hrefEnd).trim();
    return src === ""
      ? undefined
      : {
          alt,
          ...(href === "" ? {} : { href }),
          src,
          ...(title === undefined ? {} : { title }),
        };
  }
  if (!line.startsWith("![")) {
    return undefined;
  }
  const altEnd = line.indexOf("](", 2);
  if (altEnd === -1) {
    return undefined;
  }
  const srcEnd = findClosingParen(line, altEnd + 1);
  if (srcEnd !== line.length - 1) {
    return undefined;
  }
  const alt = line.slice(2, altEnd);
  const { src, title } = splitImageUrlAndTitle(line.slice(altEnd + 2, srcEnd));
  return src === ""
    ? undefined
    : { alt, src, ...(title === undefined ? {} : { title }) };
};

interface InlineScanContext {
  readonly inheritedMarks: readonly RichTextMark[];
  readonly input: string;
  readonly normalizeMergeTags: boolean;
  readonly path: string;
  readonly target: RichInline[];
  readonly warnings: ImportWarning[];
}

const tryParseInlineToken = (
  ctx: InlineScanContext,
  i: number,
  flushPlain: (end: number) => void
): number | null => {
  const { inheritedMarks, input, normalizeMergeTags, path, target, warnings } =
    ctx;
  const ch = input[i];

  // Preserve Mailchimp merge tags (*|TAG|*) from being parsed as *italic*.
  if (normalizeMergeTags && ch === "*" && input[i + 1] === "|") {
    const close = input.indexOf("|*", i + 2);
    if (close !== -1) {
      return close + 2;
    }
  }

  // Atomic Merge Tag: {{name}}
  if (ch === "{" && input[i + 1] === "{") {
    const close = input.indexOf("}}", i + 2);
    if (close !== -1) {
      const inner = input.slice(i + 2, close);
      if (isMergeTagName(inner)) {
        flushPlain(i);
        const cleanMarks =
          inheritedMarks.length > 0 ? dedupeMarks(inheritedMarks) : undefined;
        target.push({
          attrs: { name: inner },
          ...(cleanMarks ? { marks: cleanMarks } : {}),
          type: "mergeTag",
        });
        return close + 2;
      }
    }
  }

  // Inline link: [label](url)
  if (ch === "[") {
    const labelEnd = input.indexOf("](", i + 1);
    if (labelEnd > i + 1) {
      const urlEnd = findClosingParen(input, labelEnd + 1);
      if (urlEnd !== -1) {
        flushPlain(i);
        const href = sanitizeLinkUrl(
          input.slice(labelEnd + 2, urlEnd),
          warnings,
          path,
          normalizeMergeTags
        );
        const nextMarks = href
          ? [...inheritedMarks, { attrs: { href }, type: "link" as const }]
          : inheritedMarks;
        parseInlineMarkdown(
          input.slice(i + 1, labelEnd),
          nextMarks,
          target,
          warnings,
          path,
          normalizeMergeTags
        );
        return urlEnd + 1;
      }
    }
  }

  return tryParseEmphasisToken(ctx, i, flushPlain);
};

const tryParseEmphasisToken = (
  ctx: InlineScanContext,
  i: number,
  flushPlain: (end: number) => void
): number | null => {
  const { inheritedMarks, input, normalizeMergeTags, path, target, warnings } =
    ctx;
  const ch = input[i];

  if (ch === "*" && input[i + 1] === "*") {
    const close = findClosingDelimiter(input, i + 2, "**", false);
    if (close !== -1) {
      flushPlain(i);
      parseInlineMarkdown(
        input.slice(i + 2, close),
        [...inheritedMarks, { type: "bold" }],
        target,
        warnings,
        path,
        normalizeMergeTags
      );
      return close + 2;
    }
  }

  if (ch === "*" && input[i + 1] !== "*") {
    const close = findClosingDelimiter(input, i + 1, "*", false);
    if (close !== -1) {
      flushPlain(i);
      parseInlineMarkdown(
        input.slice(i + 1, close),
        [...inheritedMarks, { type: "italic" }],
        target,
        warnings,
        path,
        normalizeMergeTags
      );
      return close + 1;
    }
  }

  if (ch === "_" && input[i + 1] !== "_") {
    const prev = input[i - 1];
    if (prev === undefined || !ALNUM_PATTERN.test(prev)) {
      const close = findClosingDelimiter(input, i + 1, "_", true);
      if (close !== -1) {
        flushPlain(i);
        parseInlineMarkdown(
          input.slice(i + 1, close),
          [...inheritedMarks, { type: "italic" }],
          target,
          warnings,
          path,
          normalizeMergeTags
        );
        return close + 1;
      }
    }
  }

  return null;
};

const parseInlineMarkdown = (
  input: string,
  inheritedMarks: readonly RichTextMark[],
  target: RichInline[],
  warnings: ImportWarning[],
  path: string,
  normalizeMergeTags: boolean
): void => {
  let i = 0;
  let textStart = 0;
  const flushPlain = (end: number) => {
    if (end > textStart) {
      pushText(target, input.slice(textStart, end), inheritedMarks);
    }
  };
  const ctx: InlineScanContext = {
    inheritedMarks,
    input,
    normalizeMergeTags,
    path,
    target,
    warnings,
  };

  while (i < input.length) {
    const nextPos = tryParseInlineToken(ctx, i, flushPlain);
    if (nextPos !== null) {
      i = nextPos;
      if (!(
        normalizeMergeTags &&
        input[i - 1] === "*" &&
        input[i - 2] === "|"
      )) {
        textStart = i;
      }
      continue;
    }
    i += 1;
  }

  flushPlain(input.length);
};

const toParagraph = (
  lines: readonly string[],
  warnings: ImportWarning[],
  path: string,
  normalizeMergeTags: boolean
): RichTextParagraph => {
  const inlines: RichInline[] = [];
  for (const [idx, line] of lines.entries()) {
    if (idx > 0) {
      inlines.push({ type: "hardBreak" });
    }
    parseInlineMarkdown(
      line.trim(),
      [],
      inlines,
      warnings,
      path,
      normalizeMergeTags
    );
  }
  return inlines.length > 0
    ? { content: inlines, type: "paragraph" }
    : { type: "paragraph" };
};

const toHeadingLevel = (hashes: string): 1 | 2 | 3 => {
  if (hashes.length <= 1) {
    return 1;
  }
  if (hashes.length === 2) {
    return 2;
  }
  return 3;
};

const splitTableRow = (line: string): string[] => {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) {
    trimmed = trimmed.slice(1);
  }
  if (trimmed.endsWith("|") && !trimmed.endsWith(String.raw`\|`)) {
    trimmed = trimmed.slice(0, -1);
  }
  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i += 1;
    } else if (ch === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
};

const parseTableAlignments = (
  delimiterLine: string
): ("center" | "left" | "right" | null)[] | undefined => {
  if (!delimiterLine.includes("|")) {
    return undefined;
  }
  const cells = splitTableRow(delimiterLine);
  if (
    cells.length === 0 ||
    !cells.every((cell) => TABLE_DELIM_CELL.test(cell))
  ) {
    return undefined;
  }
  return cells.map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) {
      return "center";
    }
    if (right) {
      return "right";
    }
    if (left) {
      return "left";
    }
    return null;
  });
};

const isTableStart = (lines: readonly string[], index: number): boolean => {
  const header = lines[index];
  const delimiter = lines[index + 1];
  if (!header || !delimiter || !header.includes("|")) {
    return false;
  }
  const aligns = parseTableAlignments(delimiter);
  if (!aligns) {
    return false;
  }
  return splitTableRow(header).length >= 1;
};

const parseGfmTable = (
  lines: readonly string[],
  startIndex: number,
  warnings: ImportWarning[],
  path: string
): { block: Block; nextIndex: number } => {
  const headerCells = splitTableRow(lines[startIndex] as string);
  const aligns = parseTableAlignments(lines[startIndex + 1] as string) ?? [];
  const rawRows: string[][] = [headerCells];

  let idx = startIndex + 2;
  while (idx < lines.length) {
    const line = lines[idx] as string;
    if (line.trim() === "" || !line.includes("|")) {
      break;
    }
    rawRows.push(splitTableRow(line));
    idx += 1;
  }

  let colCount = Math.max(
    headerCells.length,
    ...rawRows.map((row) => row.length)
  );
  if (colCount > MAX_TABLE_COLUMNS) {
    warnings.push({
      code: "lossy-layout",
      message: `Table had ${colCount} columns; truncated to ${MAX_TABLE_COLUMNS} (Mailquilt's maximum).`,
      path,
    });
    colCount = MAX_TABLE_COLUMNS;
  }

  let boundedRows = rawRows;
  if (rawRows.length > MAX_TABLE_ROWS) {
    warnings.push({
      code: "lossy-layout",
      message: `Table had ${rawRows.length} rows; truncated to ${MAX_TABLE_ROWS} (Mailquilt's maximum).`,
      path,
    });
    boundedRows = rawRows.slice(0, MAX_TABLE_ROWS);
  }

  const rows: TableCell[][] = boundedRows.map((rawRow) => {
    const cells: TableCell[] = [];
    for (let col = 0; col < colCount; col += 1) {
      const text = rawRow[col] ?? "";
      const align = aligns[col];
      cells.push(align ? { align, text } : { text });
    }
    return cells;
  });

  return {
    block: {
      id: createId(),
      props: { headerRow: true, rows },
      type: "table",
    },
    nextIndex: idx,
  };
};

const isBlockBoundary = (lines: readonly string[], index: number): boolean => {
  const line = lines[index] ?? "";
  const trimmed = line.trim();
  if (trimmed === "") {
    return true;
  }
  return (
    HR_PATTERN.test(trimmed) ||
    HEADING_PATTERN.test(trimmed) ||
    BUTTON_PATTERN.test(trimmed) ||
    parseStandaloneImage(trimmed) !== undefined ||
    BULLET_LIST_PATTERN.test(line) ||
    ORDERED_LIST_PATTERN.test(line) ||
    isTableStart(lines, index)
  );
};

const stripTrailingHeadingHashes = (raw: string): string =>
  raw.replace(/[ \t]+#+$/u, "").trim();

const parseMarkdownButton = (
  trimmed: string,
  warnings: ImportWarning[],
  path: string,
  normalizeMergeTags: boolean
): Block | undefined => {
  const match = BUTTON_PATTERN.exec(trimmed);
  if (!match?.groups?.label || !match.groups.url) {
    return undefined;
  }
  const label = match.groups.label.trim();
  if (label === "") {
    return undefined;
  }
  const href = sanitizeLinkUrl(
    match.groups.url.trim(),
    warnings,
    path,
    normalizeMergeTags
  );
  return {
    id: createId(),
    props: {
      ...(href === undefined ? {} : { href }),
      label,
    },
    type: "button",
  };
};

const collectListBlock = (
  lines: readonly string[],
  startIndex: number,
  pattern: RegExp,
  listType: "bulletList" | "orderedList",
  warnings: ImportWarning[],
  path: string,
  normalizeMergeTags: boolean
): { block: Block; nextIndex: number } => {
  const items: RichTextListItem[] = [];
  let idx = startIndex;
  while (idx < lines.length) {
    const line = lines[idx] as string;
    const trimmed = line.trim();
    if (HR_PATTERN.test(trimmed)) {
      break;
    }
    const match = pattern.exec(line);
    if (!match?.groups?.item) {
      break;
    }
    items.push({
      content: [
        toParagraph([match.groups.item], warnings, path, normalizeMergeTags),
      ],
      type: "listItem",
    });
    idx += 1;
  }
  const content: RichTextDocument = {
    content: [{ content: items, type: listType }],
    type: "doc",
  };
  return {
    block: { id: createId(), props: { content }, type: "text" },
    nextIndex: idx,
  };
};

/**
 * Imports a Markdown email string into a validated Format `v7`
 * `BlocksDocument`. Supports headings (`#`–`######`, clamped to `1`–`3`),
 * paragraphs with bold/italic/links/Merge Tags, bullet and ordered lists,
 * standalone and linked images, `[[Button Label]](url)` buttons, horizontal
 * rules, and GFM pipe tables.
 *
 * @param markdown - Non-empty Markdown source string.
 * @param options - Optional `defaultLanguage`, `normalizeMergeTags`, and `flagExternalEspAssets`.
 * @returns Validated `ImportResult` with `format: "markdown"`.
 * @throws {ImportError} Synchronously if `markdown` is not a non-empty string.
 */
export const importMarkdown = (
  markdown: string,
  options: ImportOptions = {}
): ImportResult => {
  if (typeof markdown !== "string" || markdown.trim() === "") {
    throw new ImportError(
      "invalid-input",
      "Markdown input must be a non-empty string.",
      { format: "markdown" }
    );
  }

  const normalizeMergeTags = options.normalizeMergeTags === true;
  const warnings: ImportWarning[] = [];
  const blocks: Block[] = [];
  const lines = markdown
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .split("\n");

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] as string;
    const trimmed = line.trim();
    if (trimmed === "") {
      i += 1;
      continue;
    }
    const blockPath = `blocks[${blocks.length}]`;

    if (HR_PATTERN.test(trimmed)) {
      blocks.push({ id: createId(), props: {}, type: "divider" });
      i += 1;
      continue;
    }

    const headingMatch = HEADING_PATTERN.exec(trimmed);
    if (headingMatch?.groups?.hashes && headingMatch.groups.text) {
      const content: RichTextHeadingDocument = {
        content: [
          toParagraph(
            [stripTrailingHeadingHashes(headingMatch.groups.text)],
            warnings,
            blockPath,
            normalizeMergeTags
          ),
        ],
        type: "doc",
      };
      blocks.push({
        id: createId(),
        props: {
          content,
          level: toHeadingLevel(headingMatch.groups.hashes),
        },
        type: "heading",
      });
      i += 1;
      continue;
    }

    const buttonBlock = parseMarkdownButton(
      trimmed,
      warnings,
      blockPath,
      normalizeMergeTags
    );
    if (buttonBlock) {
      blocks.push(buttonBlock);
      i += 1;
      continue;
    }

    const imageSpec = parseStandaloneImage(trimmed);
    if (imageSpec) {
      blocks.push(
        createImageBlock(imageSpec, warnings, blockPath, normalizeMergeTags)
      );
      i += 1;
      continue;
    }

    if (isTableStart(lines, i)) {
      const parsed = parseGfmTable(lines, i, warnings, blockPath);
      blocks.push(parsed.block);
      i = parsed.nextIndex;
      continue;
    }

    if (BULLET_LIST_PATTERN.test(line)) {
      const parsed = collectListBlock(
        lines,
        i,
        BULLET_LIST_PATTERN,
        "bulletList",
        warnings,
        blockPath,
        normalizeMergeTags
      );
      blocks.push(parsed.block);
      i = parsed.nextIndex;
      continue;
    }

    if (ORDERED_LIST_PATTERN.test(line)) {
      const parsed = collectListBlock(
        lines,
        i,
        ORDERED_LIST_PATTERN,
        "orderedList",
        warnings,
        blockPath,
        normalizeMergeTags
      );
      blocks.push(parsed.block);
      i = parsed.nextIndex;
      continue;
    }

    const paragraphLines: string[] = [line];
    i += 1;
    while (i < lines.length && !isBlockBoundary(lines, i)) {
      paragraphLines.push(lines[i] as string);
      i += 1;
    }
    const content: RichTextDocument = {
      content: [
        toParagraph(paragraphLines, warnings, blockPath, normalizeMergeTags),
      ],
      type: "doc",
    };
    blocks.push({ id: createId(), props: { content }, type: "text" });
  }

  const rows: Row[] =
    blocks.length > 0
      ? [
          {
            columns: [{ blocks, id: createId(), props: {}, width: 100 }],
            id: createId(),
            props: {},
          },
        ]
      : [];

  return finalizeImportedDocument("markdown", {}, rows, warnings, options);
};
