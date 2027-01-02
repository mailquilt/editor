import {
  DOCUMENT_VERSION,
  loadBlocksDocument,
  sanitizeEmailHtml,
} from "@mailquilt/core";
import type {
  Block,
  BlocksDocument,
  Column,
  EmailSettings,
  RichTextDocument,
  RichTextHardBreak,
  RichTextHeadingDocument,
  RichTextList,
  RichTextListItem,
  RichTextMark,
  RichTextMergeTag,
  RichTextParagraph,
  RichTextText,
  Row,
} from "@mailquilt/core";
import type { SOCIAL_NETWORKS } from "@mailquilt/core/internal";
import {
  isAllowedLinkHref,
  isFontFamily,
  isWebFont,
  MERGE_TAG,
} from "@mailquilt/core/internal";
import { isTag, isText } from "domhandler";
import type { ChildNode, Element } from "domhandler";
import { parseDocument } from "htmlparser2";

import { applyEspPostPasses, normalizeEspMergeTagsInText } from "./esp.js";
import { ImportError } from "./types.js";
import type {
  ImportFormat,
  ImportOptions,
  ImportResult,
  ImportWarning,
} from "./types.js";

export type SocialNetworkKey = keyof typeof SOCIAL_NETWORKS;
export type TextAlign = "center" | "left" | "right";
export type VerticalAlign = "bottom" | "middle" | "top";

const DEFAULT_EMAIL_WIDTH = 600;
const DEFAULT_BACKGROUND_COLOR = "#f4f4f5";
const DEFAULT_FONT_FAMILY = "Arial, Helvetica, sans-serif";
const MAX_EMAIL_WIDTH = 1200;
const MAX_PADDING = 200;
const MAX_BORDER_WIDTH = 20;
const MAX_BORDER_RADIUS = 100;
const MAX_FONT_SIZE = 200;

const MERGE_TAG_GLOBAL = new RegExp(MERGE_TAG.source, "gu");
const ALLOWED_IMAGE_SRC = new RegExp(
  `^(?:[Hh][Tt][Tt][Pp][Ss]?:|${MERGE_TAG.source}[^:/?#]*(?:[/?#]|$))`,
  "u"
);

let fallbackCounter = 0;

export const createId = (): string => {
  const webCrypto = (
    globalThis as {
      crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array };
    }
  ).crypto;
  if (typeof webCrypto?.getRandomValues === "function") {
    const bytes = new Uint8Array(9);
    webCrypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
      ""
    );
  }
  fallbackCounter += 1;
  return `imp-${Date.now().toString(36)}-${fallbackCounter.toString(36)}`;
};

const NAMED_COLORS: Readonly<Record<string, string>> = {
  aqua: "#00ffff",
  beige: "#f5f5dc",
  black: "#000000",
  blue: "#0000ff",
  brown: "#a52a2a",
  coral: "#ff7f50",
  crimson: "#dc143c",
  cyan: "#00ffff",
  darkblue: "#00008b",
  darkgray: "#a9a9a9",
  darkgreen: "#006400",
  darkgrey: "#a9a9a9",
  darkred: "#8b0000",
  fuchsia: "#ff00ff",
  gold: "#ffd700",
  gray: "#808080",
  green: "#008000",
  grey: "#808080",
  indigo: "#4b0082",
  ivory: "#fffff0",
  khaki: "#f0e68c",
  lavender: "#e6e6fa",
  lightblue: "#add8e6",
  lightgray: "#d3d3d3",
  lightgreen: "#90ee90",
  lightgrey: "#d3d3d3",
  lime: "#00ff00",
  magenta: "#ff00ff",
  maroon: "#800000",
  navy: "#000080",
  olive: "#808000",
  orange: "#ffa500",
  pink: "#ffc0cb",
  purple: "#800080",
  red: "#ff0000",
  salmon: "#fa8072",
  silver: "#c0c0c0",
  skyblue: "#87ceeb",
  slategray: "#708090",
  slategrey: "#708090",
  tan: "#d2b48c",
  teal: "#008080",
  tomato: "#ff6347",
  turquoise: "#40e0d0",
  violet: "#ee82ee",
  white: "#ffffff",
  whitesmoke: "#f5f5f5",
  yellow: "#ffff00",
};

const HEX_3_OR_6 = /^#(?:[\da-f]{3}|[\da-f]{6})$/iu;
const HEX_8 = /^#(?<rgb>[\da-f]{6})(?<alpha>[\da-f]{2})$/iu;
const RGB_PATTERN =
  /^rgba?\(\s*(?<r>\d{1,3})\s*,\s*(?<g>\d{1,3})\s*,\s*(?<b>\d{1,3})(?:\s*,\s*(?<a>\d*(?:\.\d+)?))?\s*\)$/iu;

const SOCIAL_ALIASES: Readonly<Record<string, SocialNetworkKey>> = {
  bluesky: "bluesky",
  bsky: "bluesky",
  facebook: "facebook",
  fb: "facebook",
  ig: "instagram",
  instagram: "instagram",
  linkedin: "linkedin",
  pinterest: "pinterest",
  threads: "threads",
  tiktok: "tiktok",
  twitter: "x",
  web: "website",
  website: "website",
  x: "x",
  "x-twitter": "x",
  youtube: "youtube",
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const parseJsonObjectInput = (
  input: unknown,
  formatName: string,
  format?: ImportFormat
): Record<string, unknown> => {
  if (typeof input === "string") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new ImportError(
        "invalid-json",
        `Invalid ${formatName} JSON: ${reason}`,
        { cause: error, format }
      );
    }
    if (!isRecord(parsed)) {
      throw new ImportError(
        "invalid-structure",
        `${formatName} input must be a JSON object.`,
        { format }
      );
    }
    return parsed;
  }
  if (!isRecord(input)) {
    throw new ImportError(
      "invalid-input",
      `${formatName} input must be an object or JSON string.`,
      { format }
    );
  }
  return input;
};

const IGNORED_COLOR_KEYWORDS = new Set([
  "",
  "inherit",
  "initial",
  "none",
  "transparent",
]);

const formatRgbColor = (
  r: number,
  g: number,
  b: number,
  alpha: number | undefined,
  solidOnly: boolean
): string | undefined => {
  const hex = `#${[r, g, b].map((ch) => ch.toString(16).padStart(2, "0")).join("")}`;
  if (alpha === undefined) {
    return hex;
  }
  if (alpha <= 0) {
    return undefined;
  }
  if (solidOnly || alpha >= 1) {
    return hex;
  }
  return `rgba(${r}, ${g}, ${b}, ${Math.round(alpha * 1000) / 1000})`;
};

/** Normalizes CSS colors to `#rrggbb`, `rgb(...)`, or `rgba(...)` accepted by `@mailquilt/core`. */
export const normalizeColor = (
  raw: unknown,
  options: { readonly solidOnly?: boolean } = {}
): string | undefined => {
  if (typeof raw !== "string") {
    return undefined;
  }
  const trimmed = raw.trim().replace(/\s*!important$/iu, "");
  const lower = trimmed.toLowerCase();
  if (IGNORED_COLOR_KEYWORDS.has(lower)) {
    return undefined;
  }
  if (HEX_3_OR_6.test(trimmed)) {
    if (trimmed.length === 4) {
      return `#${lower[1]}${lower[1]}${lower[2]}${lower[2]}${lower[3]}${lower[3]}`;
    }
    return lower;
  }
  const solidOnly = options.solidOnly === true;
  const hex8Match = HEX_8.exec(trimmed);
  if (hex8Match?.groups?.rgb && hex8Match.groups.alpha) {
    const rgbHex = hex8Match.groups.rgb;
    const alphaByte = Number.parseInt(hex8Match.groups.alpha, 16);
    return formatRgbColor(
      Number.parseInt(rgbHex.slice(0, 2), 16),
      Number.parseInt(rgbHex.slice(2, 4), 16),
      Number.parseInt(rgbHex.slice(4, 6), 16),
      alphaByte / 255,
      solidOnly
    );
  }
  const rgbMatch = RGB_PATTERN.exec(trimmed);
  if (rgbMatch?.groups) {
    const rawAlpha = rgbMatch.groups.a;
    return formatRgbColor(
      Math.min(255, Number(rgbMatch.groups.r)),
      Math.min(255, Number(rgbMatch.groups.g)),
      Math.min(255, Number(rgbMatch.groups.b)),
      rawAlpha === undefined
        ? undefined
        : Math.min(1, Math.max(0, Number(rawAlpha))),
      solidOnly
    );
  }
  return Object.hasOwn(NAMED_COLORS, lower) ? NAMED_COLORS[lower] : undefined;
};

/** Parses a pixel dimension (`"16px"`, `16`, `"20pt"`) into a clamped whole integer. */
export const parsePx = (
  raw: unknown,
  bounds: { readonly min: number; readonly max: number }
): number | undefined => {
  let num: number | undefined;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    num = raw;
  } else if (typeof raw === "string") {
    const cleaned = raw.trim().replace(/\s*!important$/iu, "");
    const pxMatch = /^(?<num>-?\d+(?:\.\d+)?)\s*(?<unit>px|pt)?$/iu.exec(
      cleaned
    );
    if (pxMatch?.groups?.num) {
      const parsed = Number(pxMatch.groups.num);
      const unit = pxMatch.groups.unit?.toLowerCase();
      num = unit === "pt" ? parsed * (4 / 3) : parsed;
    }
  }
  if (num === undefined || !Number.isFinite(num)) {
    return undefined;
  }
  const rounded = Math.round(num);
  if (rounded < bounds.min) {
    return bounds.min === 0 ? 0 : undefined;
  }
  return Math.min(bounds.max, rounded);
};

export const parseFontSize = (raw: unknown): number | undefined =>
  parsePx(raw, { max: MAX_FONT_SIZE, min: 1 });

export const parseEmailWidth = (raw: unknown): number | undefined =>
  parsePx(raw, { max: MAX_EMAIL_WIDTH, min: 200 });

export const parseBorderRadius = (raw: unknown): number | undefined =>
  parsePx(raw, { max: MAX_BORDER_RADIUS, min: 0 });

export const parseAlign = (raw: unknown): TextAlign | undefined => {
  if (typeof raw !== "string") {
    return undefined;
  }
  const lower = raw.trim().toLowerCase();
  if (lower === "left" || lower === "start") {
    return "left";
  }
  if (lower === "center") {
    return "center";
  }
  if (lower === "right" || lower === "end") {
    return "right";
  }
  return undefined;
};

export const parseVerticalAlign = (raw: unknown): VerticalAlign | undefined => {
  if (typeof raw !== "string") {
    return undefined;
  }
  const lower = raw.trim().toLowerCase();
  if (lower === "top" || lower === "middle" || lower === "bottom") {
    return lower;
  }
  return undefined;
};

export interface PaddingProps {
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
}

/** Parses 1–4 value CSS `padding` shorthand into Mailquilt's flat padding props. */
export const parsePaddingShorthand = (raw: unknown): PaddingProps => {
  if (typeof raw !== "string") {
    return {};
  }
  const tokens = raw
    .trim()
    .replace(/\s*!important$/iu, "")
    .split(/\s+/u)
    .filter(Boolean);
  if (tokens.length === 0 || tokens.length > 4) {
    return {};
  }
  const values = tokens.map((token) =>
    parsePx(token, { max: MAX_PADDING, min: 0 })
  );
  if (values.some((value) => value === undefined)) {
    return {};
  }
  const [t, r, b, l] = values as number[];
  if (values.length === 1) {
    return {
      paddingBottom: t,
      paddingLeft: t,
      paddingRight: t,
      paddingTop: t,
    };
  }
  if (values.length === 2) {
    return {
      paddingBottom: t,
      paddingLeft: r,
      paddingRight: r,
      paddingTop: t,
    };
  }
  if (values.length === 3) {
    return {
      paddingBottom: b,
      paddingLeft: r,
      paddingRight: r,
      paddingTop: t,
    };
  }
  return {
    paddingBottom: b,
    paddingLeft: l,
    paddingRight: r,
    paddingTop: t,
  };
};

export const parseSidePaddingFromStyle = (
  styles: Readonly<Record<string, string>>
): PaddingProps => {
  const result: PaddingProps = {
    ...(styles.padding ? parsePaddingShorthand(styles.padding) : {}),
  };
  const top = parsePx(styles["padding-top"], { max: MAX_PADDING, min: 0 });
  const right = parsePx(styles["padding-right"], { max: MAX_PADDING, min: 0 });
  const bottom = parsePx(styles["padding-bottom"], {
    max: MAX_PADDING,
    min: 0,
  });
  const left = parsePx(styles["padding-left"], { max: MAX_PADDING, min: 0 });
  if (top !== undefined) {
    result.paddingTop = top;
  }
  if (right !== undefined) {
    result.paddingRight = right;
  }
  if (bottom !== undefined) {
    result.paddingBottom = bottom;
  }
  if (left !== undefined) {
    result.paddingLeft = left;
  }
  return result;
};

export interface BorderProps {
  borderColor?: string;
  borderStyle?: "dashed" | "dotted" | "solid";
  borderWidth?: number;
}

export const parseBorderShorthand = (raw: unknown): BorderProps => {
  if (typeof raw !== "string") {
    return {};
  }
  const cleaned = raw.trim().replace(/\s*!important$/iu, "");
  if (cleaned === "" || cleaned.toLowerCase() === "none") {
    return {};
  }
  const tokens = cleaned.split(/\s+/u);
  let borderWidth: number | undefined;
  let borderStyle: "dashed" | "dotted" | "solid" | undefined;
  let borderColor: string | undefined;

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower === "solid" || lower === "dashed" || lower === "dotted") {
      borderStyle = lower;
      continue;
    }
    const px = parsePx(token, { max: MAX_BORDER_WIDTH, min: 1 });
    if (px !== undefined && borderWidth === undefined) {
      borderWidth = px;
      continue;
    }
    const color = normalizeColor(token);
    if (color !== undefined && borderColor === undefined) {
      borderColor = color;
    }
  }

  // Handle `rgb(...)` or `rgba(...)` with spaces inside `border` shorthand.
  if (borderColor === undefined) {
    const rgbMatch = /rgba?\([^)]+\)/iu.exec(cleaned);
    if (rgbMatch) {
      borderColor = normalizeColor(rgbMatch[0]);
    }
  }

  if (borderWidth === undefined) {
    return {};
  }
  return {
    ...(borderColor === undefined ? {} : { borderColor }),
    ...(borderStyle === undefined ? {} : { borderStyle }),
    borderWidth,
  };
};

/** Parses inline `style="..."` into a lowercase CSS property map. */
export const parseInlineStyle = (
  raw: string | undefined
): Record<string, string> => {
  const styles: Record<string, string> = {};
  if (!raw) {
    return styles;
  }
  for (const decl of raw.split(";")) {
    const colon = decl.indexOf(":");
    if (colon === -1) {
      continue;
    }
    const key = decl.slice(0, colon).trim().toLowerCase();
    const value = decl
      .slice(colon + 1)
      .trim()
      .replace(/\s*!important$/iu, "");
    if (key && value) {
      styles[key] = value;
    }
  }
  return styles;
};

/** Cleans a CSS font-family list so it passes Mailquilt's `fontFamilySchema`. */
export const sanitizeFontFamily = (raw: unknown): string | undefined => {
  if (typeof raw !== "string") {
    return undefined;
  }
  const cleaned = raw.trim().replace(/\s*!important$/iu, "");
  if (cleaned === "") {
    return undefined;
  }
  if (isFontFamily(cleaned as unknown)) {
    return cleaned;
  }
  const parts = cleaned
    .split(",")
    .map((segment) => {
      const s = segment
        .trim()
        .replaceAll(/^['"]|['"]$/gu, "")
        .trim();
      if (
        s === "" ||
        /^(?:inherit|initial|unset|revert|revert-layer|default)$/iu.test(s)
      ) {
        return "";
      }
      if (/^[A-Za-z][\w-]*$/u.test(s)) {
        return s;
      }
      const safe = s.replaceAll(/["';:{}()\\]/gu, "").trim();
      return safe ? `'${safe}'` : "";
    })
    .filter(Boolean);
  const candidate = parts.join(", ");
  return candidate && isFontFamily(candidate) ? candidate : undefined;
};

/** Validates a link URL against Mailquilt's scheme allowlist, recording a warning if dropped. */
export const sanitizeLinkUrl = (
  raw: unknown,
  warnings: ImportWarning[],
  path?: string,
  normalizeMergeTags = false
): string | undefined => {
  if (typeof raw !== "string") {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "#") {
    return undefined;
  }
  const candidate = normalizeMergeTags
    ? normalizeEspMergeTagsInText(trimmed)
    : trimmed;
  if (isAllowedLinkHref(candidate)) {
    return candidate;
  }
  warnings.push({
    code: "dropped-attribute",
    message: `Dropped unsupported link URL "${trimmed.slice(0, 80)}".`,
    ...(path === undefined ? {} : { path }),
  });
  return undefined;
};

const INVISIBLE_PREVIEW_PADDING_PATTERN = /[\u034F\u200B-\u200D\uFEFF]+/gu;

/** Strips invisible email preview-padding characters (`&#847;`, zero-width joiners/spaces, BOM). */
export const stripPreheaderPadding = (raw: string): string =>
  raw.replaceAll(INVISIBLE_PREVIEW_PADDING_PATTERN, "").trim();

/** Validates an image URL against Mailquilt's scheme allowlist, recording a warning if dropped. */
export const sanitizeImageUrl = (
  raw: unknown,
  warnings: ImportWarning[],
  path?: string,
  normalizeMergeTags = false
): string | undefined => {
  if (typeof raw !== "string") {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed === "") {
    return undefined;
  }
  const candidate = normalizeMergeTags
    ? normalizeEspMergeTagsInText(trimmed)
    : trimmed;
  if (ALLOWED_IMAGE_SRC.test(candidate)) {
    return candidate;
  }
  warnings.push({
    code: "dropped-attribute",
    message: `Dropped unsupported image URL "${trimmed.slice(0, 80)}".`,
    ...(path === undefined ? {} : { path }),
  });
  return undefined;
};

export const normalizeSocialNetwork = (
  raw: unknown
): SocialNetworkKey | undefined => {
  if (typeof raw !== "string") {
    return undefined;
  }
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/-noshare$/u, "")
    .replace(/^icon-/u, "")
    .replaceAll(/[\s_]+/gu, "-");
  return Object.hasOwn(SOCIAL_ALIASES, cleaned)
    ? SOCIAL_ALIASES[cleaned]
    : undefined;
};

/** Normalizes 1–4 positive weights into Mailquilt column widths summing to 100. */
export const normalizeColumnWidths = (weights: readonly number[]): number[] => {
  if (weights.length <= 1) {
    return [100];
  }
  const positive = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 1));
  const total = positive.reduce((sum, w) => sum + w, 0);
  // Work in integer hundredths of a percent (sum = 10_000, min = 100 per column)
  // so floating-point drift never leaves column widths summing != 100.
  const hundredths = positive.map((w) =>
    Math.max(100, Math.round((w / total) * 10_000))
  );
  const diff = 10_000 - hundredths.reduce((acc, w) => acc + w, 0);
  if (diff > 0) {
    const lastIndex = hundredths.length - 1;
    const last = hundredths[lastIndex] ?? 0;
    hundredths[lastIndex] = last + diff;
  } else if (diff < 0) {
    let remaining = -diff;
    const indices = hundredths
      .map((_, idx) => idx)
      .toSorted((a, b) => (hundredths[b] ?? 0) - (hundredths[a] ?? 0));
    for (const idx of indices) {
      if (remaining <= 0) {
        break;
      }
      const current = hundredths[idx] ?? 0;
      const headroom = current - 100;
      if (headroom <= 0) {
        continue;
      }
      const take = Math.min(headroom, remaining);
      hundredths[idx] = current - take;
      remaining -= take;
    }
  }
  return hundredths.map((h) => h / 100);
};

/** Clamps columns to at most 4 (Mailquilt's maximum), merging excess blocks into the 4th column. */
export const clampRowColumns = (
  columns: Column[],
  warnings: ImportWarning[],
  path?: string
): Column[] => {
  if (columns.length === 0) {
    return [{ blocks: [], id: createId(), props: {}, width: 100 }];
  }
  if (columns.length <= 4) {
    const widths = normalizeColumnWidths(columns.map((col) => col.width));
    return columns.map((col, index) => ({
      ...col,
      width: widths[index] as number,
    }));
  }
  warnings.push({
    code: "lossy-layout",
    message: `Row had ${columns.length} columns; merged columns 5..${columns.length} into column 4 (Mailquilt supports up to 4 columns per Row).`,
    ...(path === undefined ? {} : { path }),
  });
  const kept = columns.slice(0, 4);
  const fourth = kept[3] as Column;
  for (const extra of columns.slice(4)) {
    fourth.blocks.push(...extra.blocks);
  }
  const widths = normalizeColumnWidths(kept.map((col) => col.width));
  return kept.map((col, index) => ({
    ...col,
    width: widths[index] as number,
  }));
};

type RichInline = RichTextText | RichTextHardBreak | RichTextMergeTag;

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

const pushTextWithMergeTags = (
  target: RichInline[],
  rawText: string,
  marks: readonly RichTextMark[]
) => {
  if (rawText === "") {
    return;
  }
  const cleanMarks = marks.length > 0 ? dedupeMarks(marks) : undefined;
  let lastIndex = 0;
  for (const match of rawText.matchAll(MERGE_TAG_GLOBAL)) {
    const start = match.index;
    const [token] = match;
    if (start > lastIndex) {
      const before = rawText.slice(lastIndex, start);
      if (before.length > 0) {
        target.push({
          ...(cleanMarks ? { marks: cleanMarks } : {}),
          text: before,
          type: "text",
        });
      }
    }
    const name = token.slice(2, -2);
    if (name.length > 0 && !name.includes("{") && !name.includes("}")) {
      target.push({
        attrs: { name },
        ...(cleanMarks ? { marks: cleanMarks } : {}),
        type: "mergeTag",
      });
    } else if (token.length > 0) {
      target.push({
        ...(cleanMarks ? { marks: cleanMarks } : {}),
        text: token,
        type: "text",
      });
    }
    lastIndex = start + token.length;
  }
  if (lastIndex < rawText.length) {
    const rest = rawText.slice(lastIndex);
    if (rest.length > 0) {
      target.push({
        ...(cleanMarks ? { marks: cleanMarks } : {}),
        text: rest,
        type: "text",
      });
    }
  }
};

const collapseInlineWhitespace = (text: string): string =>
  text.replaceAll(/[\r\n\t]+/gu, " ").replaceAll(/ {2,}/gu, " ");

const trimParagraphInlines = (inlines: RichInline[]): RichInline[] => {
  const result = inlines.map((node) => ({ ...node }));
  while (result.length > 0) {
    const first = result[0] as RichInline;
    if (first.type === "text") {
      const trimmed = first.text.trimStart();
      if (trimmed === "") {
        result.shift();
        continue;
      }
      first.text = trimmed;
    }
    break;
  }
  while (result.length > 0) {
    const last = result.at(-1) as RichInline;
    if (last.type === "text") {
      const trimmed = last.text.trimEnd();
      if (trimmed === "") {
        result.pop();
        continue;
      }
      last.text = trimmed;
    }
    break;
  }
  return result;
};

const marksFromElement = (
  el: Element,
  inherited: readonly RichTextMark[],
  warnings: ImportWarning[],
  path?: string,
  normalizeMergeTags = false
): RichTextMark[] => {
  const next = [...inherited];
  const tag = el.name.toLowerCase();
  const styles = parseInlineStyle(el.attribs.style);

  if (
    tag === "strong" ||
    tag === "b" ||
    styles["font-weight"] === "bold" ||
    (styles["font-weight"] !== undefined &&
      Number(styles["font-weight"]) >= 600)
  ) {
    next.push({ type: "bold" });
  }
  if (tag === "em" || tag === "i" || styles["font-style"] === "italic") {
    next.push({ type: "italic" });
  }
  if (
    tag === "u" ||
    tag === "ins" ||
    styles["text-decoration"]?.toLowerCase().includes("underline")
  ) {
    next.push({ type: "underline" });
  }
  if (tag === "a" && el.attribs.href) {
    const href = sanitizeLinkUrl(
      el.attribs.href,
      warnings,
      path,
      normalizeMergeTags
    );
    if (href) {
      next.push({ attrs: { href }, type: "link" });
    }
  }
  return dedupeMarks(next);
};

export const MAX_IMPORT_DEPTH = 256;

/** Iteratively asserts that a parsed DOM tree does not exceed `MAX_IMPORT_DEPTH`. */
export const assertMaxDomDepth = (
  root: { readonly children: readonly ChildNode[] },
  format: ImportFormat
): void => {
  const stack: { depth: number; node: ChildNode }[] = [];
  for (let i = root.children.length - 1; i >= 0; i -= 1) {
    const child = root.children[i];
    if (child) {
      stack.push({ depth: 1, node: child });
    }
  }
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }
    if (current.depth > MAX_IMPORT_DEPTH) {
      throw new ImportError(
        "invalid-structure",
        `Input nesting exceeds maximum supported depth (${MAX_IMPORT_DEPTH}).`,
        { format }
      );
    }
    if (isTag(current.node)) {
      const nextDepth = current.depth + 1;
      for (let i = current.node.children.length - 1; i >= 0; i -= 1) {
        const child = current.node.children[i];
        if (child) {
          stack.push({ depth: nextDepth, node: child });
        }
      }
    }
  }
};

const BLOCK_LEVEL_TEXT_TAGS = new Set([
  "address",
  "article",
  "blockquote",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "ol",
  "p",
  "pre",
  "section",
  "ul",
]);

interface InlineCollectState {
  emitted: number;
  pendingBreak: boolean;
}

const flushPendingBreak = (
  target: RichInline[],
  state: InlineCollectState
): void => {
  if (!state.pendingBreak) {
    return;
  }
  state.pendingBreak = false;
  const previous = target.at(-1);
  if (previous?.type === "text") {
    const trimmed = previous.text.trimEnd();
    if (trimmed === "") {
      target.pop();
    } else {
      previous.text = trimmed;
    }
  }
  if (target.length > 0 && target.at(-1)?.type !== "hardBreak") {
    target.push({ type: "hardBreak" });
  }
};

const appendInlineText = (
  rawText: string,
  marks: readonly RichTextMark[],
  target: RichInline[],
  state: InlineCollectState
): void => {
  const collapsed = collapseInlineWhitespace(rawText);
  if (collapsed === "" || (state.pendingBreak && collapsed.trim() === "")) {
    return;
  }
  const hadPending = state.pendingBreak;
  flushPendingBreak(target, state);
  const text = hadPending ? collapsed.trimStart() : collapsed;
  if (text !== "") {
    pushTextWithMergeTags(target, text, marks);
    state.emitted += 1;
  }
};

const collectInlinesFromNodes = (
  nodes: readonly ChildNode[],
  inheritedMarks: readonly RichTextMark[],
  target: RichInline[],
  warnings: ImportWarning[],
  path?: string,
  depth = 0,
  state?: InlineCollectState,
  normalizeMergeTags = false
) => {
  const activeState = state ?? { emitted: 0, pendingBreak: false };
  for (const node of nodes) {
    if (isText(node)) {
      appendInlineText(node.data, inheritedMarks, target, activeState);
      continue;
    }
    if (!isTag(node)) {
      continue;
    }
    const tag = node.name.toLowerCase();
    if (tag === "script") {
      warnings.push({
        code: "stripped-script",
        message: "Removed <script> element from imported rich text.",
        ...(path === undefined ? {} : { path }),
      });
      continue;
    }
    if (tag === "style" || tag === "head") {
      continue;
    }
    if (tag === "br") {
      activeState.pendingBreak = false;
      const cleanMarks =
        inheritedMarks.length > 0 ? dedupeMarks(inheritedMarks) : undefined;
      target.push({
        ...(cleanMarks ? { marks: cleanMarks } : {}),
        type: "hardBreak",
      });
      activeState.emitted += 1;
      continue;
    }
    const isBlock = BLOCK_LEVEL_TEXT_TAGS.has(tag);
    if (isBlock && target.length > 0) {
      activeState.pendingBreak = true;
    }
    const nextMarks = marksFromElement(
      node,
      inheritedMarks,
      warnings,
      path,
      normalizeMergeTags
    );
    if (depth >= MAX_IMPORT_DEPTH) {
      appendInlineText(nodeTextContent(node), nextMarks, target, activeState);
      continue;
    }
    const beforeEmitted = activeState.emitted;
    collectInlinesFromNodes(
      node.children,
      nextMarks,
      target,
      warnings,
      path,
      depth + 1,
      activeState,
      normalizeMergeTags
    );
    if (isBlock && activeState.emitted > beforeEmitted) {
      activeState.pendingBreak = true;
    }
  }
};

const extractListBlock = (
  node: Element,
  tag: "ol" | "ul",
  inheritedMarks: readonly RichTextMark[],
  warnings: ImportWarning[],
  path?: string,
  normalizeMergeTags = false
): RichTextList | undefined => {
  const items: RichTextListItem[] = [];
  for (const child of node.children) {
    if (isTag(child) && child.name.toLowerCase() === "li") {
      const itemInlines: RichInline[] = [];
      collectInlinesFromNodes(
        child.children,
        inheritedMarks,
        itemInlines,
        warnings,
        path,
        0,
        undefined,
        normalizeMergeTags
      );
      const trimmed = trimParagraphInlines(itemInlines);
      items.push({
        content: [
          trimmed.length > 0
            ? { content: trimmed, type: "paragraph" }
            : { type: "paragraph" },
        ],
        type: "listItem",
      });
    }
  }
  return items.length > 0
    ? { content: items, type: tag === "ol" ? "orderedList" : "bulletList" }
    : undefined;
};

const pushCollapsedText = (
  target: RichInline[],
  rawText: string,
  inheritedMarks: readonly RichTextMark[]
): void => {
  const collapsed = collapseInlineWhitespace(rawText);
  if (collapsed !== "") {
    pushTextWithMergeTags(target, collapsed, inheritedMarks);
  }
};

const pushHardBreak = (
  target: RichInline[],
  inheritedMarks: readonly RichTextMark[]
): void => {
  const cleanMarks =
    inheritedMarks.length > 0 ? dedupeMarks(inheritedMarks) : undefined;
  target.push({
    ...(cleanMarks ? { marks: cleanMarks } : {}),
    type: "hardBreak",
  });
};

const extractParagraphBlock = (
  children: readonly ChildNode[],
  inheritedMarks: readonly RichTextMark[],
  warnings: ImportWarning[],
  path: string | undefined,
  depth: number,
  normalizeMergeTags = false
): RichTextParagraph | undefined => {
  const paraInlines: RichInline[] = [];
  collectInlinesFromNodes(
    children,
    inheritedMarks,
    paraInlines,
    warnings,
    path,
    depth,
    undefined,
    normalizeMergeTags
  );
  const trimmed = trimParagraphInlines(paraInlines);
  return trimmed.length > 0
    ? { content: trimmed, type: "paragraph" }
    : undefined;
};

/** Converts an HTML fragment into Mailquilt ProseMirror `RichTextDocument`. */
export const htmlFragmentToRichText = (
  html: string,
  warnings: ImportWarning[],
  path?: string,
  normalizeMergeTags = false
): RichTextDocument => {
  const dom = parseDocument(html);
  const blocks: (RichTextParagraph | RichTextList)[] = [];
  let inlineBuffer: RichInline[] = [];

  const flushInlineBuffer = () => {
    const trimmed = trimParagraphInlines(inlineBuffer);
    inlineBuffer = [];
    if (trimmed.length > 0) {
      blocks.push({ content: trimmed, type: "paragraph" });
    }
  };

  const walk = (
    nodes: readonly ChildNode[],
    inheritedMarks: readonly RichTextMark[],
    depth = 0
  ) => {
    for (const node of nodes) {
      if (isText(node)) {
        pushCollapsedText(inlineBuffer, node.data, inheritedMarks);
        continue;
      }
      if (!isTag(node)) {
        continue;
      }
      const tag = node.name.toLowerCase();
      if (tag === "script") {
        warnings.push({
          code: "stripped-script",
          message: "Removed <script> element from imported rich text.",
          ...(path === undefined ? {} : { path }),
        });
        continue;
      }
      if (tag === "style" || tag === "head") {
        continue;
      }
      if (depth >= MAX_IMPORT_DEPTH) {
        pushCollapsedText(inlineBuffer, nodeTextContent(node), inheritedMarks);
        continue;
      }
      if (tag === "ul" || tag === "ol") {
        flushInlineBuffer();
        const list = extractListBlock(
          node,
          tag,
          inheritedMarks,
          warnings,
          path,
          normalizeMergeTags
        );
        if (list) {
          blocks.push(list);
        }
        continue;
      }
      if (BLOCK_LEVEL_TEXT_TAGS.has(tag)) {
        flushInlineBuffer();
        const nextMarks = marksFromElement(
          node,
          inheritedMarks,
          warnings,
          path,
          normalizeMergeTags
        );
        const hasNestedBlock = node.children.some(
          (child) =>
            isTag(child) && BLOCK_LEVEL_TEXT_TAGS.has(child.name.toLowerCase())
        );
        if (hasNestedBlock) {
          walk(node.children, nextMarks, depth + 1);
          flushInlineBuffer();
        } else {
          const paragraph = extractParagraphBlock(
            node.children,
            nextMarks,
            warnings,
            path,
            depth + 1,
            normalizeMergeTags
          );
          if (paragraph) {
            blocks.push(paragraph);
          }
        }
        continue;
      }
      if (tag === "br") {
        pushHardBreak(inlineBuffer, inheritedMarks);
        continue;
      }
      const nextMarks = marksFromElement(
        node,
        inheritedMarks,
        warnings,
        path,
        normalizeMergeTags
      );
      walk(node.children, nextMarks, depth + 1);
    }
  };

  walk(dom.children, []);
  flushInlineBuffer();

  if (blocks.length === 0) {
    return { content: [{ type: "paragraph" }], type: "doc" };
  }
  return { content: blocks, type: "doc" };
};

/** Converts an HTML fragment into Mailquilt `RichTextHeadingDocument` (paragraphs only). */
export const htmlFragmentToHeadingText = (
  html: string,
  warnings: ImportWarning[],
  path?: string,
  normalizeMergeTags = false
): RichTextHeadingDocument => {
  const rich = htmlFragmentToRichText(html, warnings, path, normalizeMergeTags);
  const paragraphs: RichTextParagraph[] = [];
  for (const node of rich.content) {
    if (node.type === "paragraph") {
      paragraphs.push(node);
    } else {
      for (const item of node.content) {
        paragraphs.push(item.content[0]);
      }
    }
  }
  return {
    content: paragraphs.length > 0 ? paragraphs : [{ type: "paragraph" }],
    type: "doc",
  };
};

/**
 * Converts an HTML fragment into a validated Format `v7` `RichTextDocument`
 * (paragraphs, 1-level lists, bold/italic/underline/link marks, line breaks,
 * and atomic Merge Tags). Runs without a DOM.
 */
export const htmlToRichText = (html: string): RichTextDocument =>
  htmlFragmentToRichText(html, []);

/**
 * Converts an HTML fragment into a validated Format `v7`
 * `RichTextHeadingDocument` (paragraphs only, no lists). Runs without a DOM.
 */
export const htmlToHeadingText = (html: string): RichTextHeadingDocument =>
  htmlFragmentToHeadingText(html, []);

export const plainTextToRichText = (text: string): RichTextDocument => {
  const lines = text
    .replaceAll("\r\n", "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { content: [{ type: "paragraph" }], type: "doc" };
  }
  return {
    content: lines.map((line) => {
      const inlines: RichInline[] = [];
      pushTextWithMergeTags(inlines, line, []);
      return inlines.length > 0
        ? { content: inlines, type: "paragraph" }
        : { type: "paragraph" };
    }),
    type: "doc",
  };
};

export const plainTextToHeadingText = (
  text: string
): RichTextHeadingDocument => {
  const rich = plainTextToRichText(text);
  return {
    content: rich.content.filter(
      (node): node is RichTextParagraph => node.type === "paragraph"
    ),
    type: "doc",
  };
};

/** Extracts plain text from a `domhandler` node tree, ignoring `<script>` and `<style>`. */
export const nodeTextContent = (root: ChildNode): string => {
  const parts: string[] = [];
  const stack: ChildNode[] = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node) {
      continue;
    }
    if (isText(node)) {
      parts.push(node.data);
      continue;
    }
    if (!isTag(node)) {
      continue;
    }
    const tag = node.name.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "head") {
      continue;
    }
    if (tag === "br") {
      parts.push("\n");
      continue;
    }
    for (let i = node.children.length - 1; i >= 0; i -= 1) {
      const child = node.children[i];
      if (child) {
        stack.push(child);
      }
    }
  }
  return parts.join("");
};

const VOID_HTML_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const escapeAttrValue = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

const escapeTextNode = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

/** Serializes a `domhandler` node back to an HTML string without needing `dom-serializer`. */
export const serializeNode = (root: ChildNode): string => {
  const parts: string[] = [];
  const stack: (ChildNode | string)[] = [root];
  while (stack.length > 0) {
    const entry = stack.pop();
    if (entry === undefined) {
      continue;
    }
    if (typeof entry === "string") {
      parts.push(entry);
      continue;
    }
    if (isText(entry)) {
      parts.push(escapeTextNode(entry.data));
      continue;
    }
    if (!isTag(entry)) {
      continue;
    }
    const attrs = Object.entries(entry.attribs)
      .map(([key, value]) =>
        value === "" ? key : `${key}="${escapeAttrValue(value)}"`
      )
      .join(" ");
    parts.push(attrs ? `<${entry.name} ${attrs}>` : `<${entry.name}>`);
    if (VOID_HTML_TAGS.has(entry.name.toLowerCase())) {
      continue;
    }
    stack.push(`</${entry.name}>`);
    for (let i = entry.children.length - 1; i >= 0; i -= 1) {
      const child = entry.children[i];
      if (child) {
        stack.push(child);
      }
    }
  }
  return parts.join("");
};

export const serializeChildren = (nodes: readonly ChildNode[]): string =>
  nodes.map(serializeNode).join("");

/** Builds either a sanitized `html` Block fallback or plain-text `text` Block depending on options. */
const SCRIPT_TAG_PATTERN = /<script[\s/>]/iu;

export const createFallbackBlock = (
  rawHtml: string,
  options: ImportOptions,
  warnings: ImportWarning[],
  reason: string,
  path?: string
): Block | undefined => {
  if (SCRIPT_TAG_PATTERN.test(rawHtml)) {
    warnings.push({
      code: "stripped-script",
      message: "Removed <script> tags during HTML sanitization.",
      ...(path === undefined ? {} : { path }),
    });
  }
  const sanitized = sanitizeEmailHtml(rawHtml);
  if (sanitized.trim() === "") {
    if (rawHtml.trim() !== "") {
      warnings.push({
        code: "dropped-element",
        message: `${reason} Removed because no safe email HTML remained after sanitization.`,
        ...(path === undefined ? {} : { path }),
      });
    }
    return undefined;
  }
  if (options.allowHtmlFallback !== false) {
    warnings.push({
      code: "html-fallback",
      message: reason,
      ...(path === undefined ? {} : { path }),
    });
    return {
      id: createId(),
      props: { html: sanitized },
      type: "html",
    };
  }
  const dom = parseDocument(sanitized);
  const plain = dom.children
    .map(nodeTextContent)
    .join(" ")
    .replaceAll(/\s+/gu, " ")
    .trim();
  warnings.push({
    code: "dropped-element",
    message: `${reason} Downgraded to plain text because allowHtmlFallback is false.`,
    ...(path === undefined ? {} : { path }),
  });
  if (plain === "") {
    return undefined;
  }
  return {
    id: createId(),
    props: { content: plainTextToRichText(plain) },
    type: "text",
  };
};

/** Builds a valid `image` Block, ensuring linked images always have non-blank alt text. */
export const createImageBlock = (
  raw: {
    align?: TextAlign | undefined;
    alt?: string | undefined;
    boxBackgroundColor?: string | undefined;
    href?: unknown;
    padding?: PaddingProps | undefined;
    src?: unknown;
    title?: string | undefined;
    width?: unknown;
  },
  warnings: ImportWarning[],
  path?: string,
  normalizeMergeTags = false
): Block => {
  const src = sanitizeImageUrl(raw.src, warnings, path, normalizeMergeTags);
  let href = sanitizeLinkUrl(raw.href, warnings, path, normalizeMergeTags);
  const alt = raw.alt?.trim() || raw.title?.trim() || undefined;
  if (href !== undefined && alt === undefined) {
    warnings.push({
      code: "dropped-attribute",
      message:
        "Dropped link on an image without alt text (Mailquilt requires alt text on linked images).",
      ...(path === undefined ? {} : { path }),
    });
    href = undefined;
  }
  const width = parsePx(raw.width, { max: 2400, min: 1 });
  return {
    id: createId(),
    props: {
      ...raw.padding,
      ...(raw.align === undefined ? {} : { align: raw.align }),
      ...(alt === undefined ? {} : { alt }),
      ...(raw.boxBackgroundColor === undefined
        ? {}
        : { boxBackgroundColor: raw.boxBackgroundColor }),
      ...(href === undefined ? {} : { href }),
      ...(src === undefined ? {} : { src }),
      ...(width === undefined ? {} : { width }),
    },
    type: "image",
  };
};

const collectFontFamilyNames = (
  stack: string | undefined,
  into: Set<string>
): void => {
  if (!stack) {
    return;
  }
  for (const part of stack.split(",")) {
    const cleaned = part
      .trim()
      .replaceAll(/^["']+|["']+$/gu, "")
      .trim()
      .toLowerCase();
    if (cleaned !== "") {
      into.add(cleaned);
    }
  }
};

const referencedFontNames = (
  settings: EmailSettings,
  rows: readonly Row[]
): Set<string> => {
  const used = new Set<string>();
  collectFontFamilyNames(settings.fontFamily, used);
  collectFontFamilyNames(settings.style?.headingFontFamily, used);
  for (const row of rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        const props = block.props as { fontFamily?: unknown };
        if (typeof props.fontFamily === "string") {
          collectFontFamilyNames(props.fontFamily, used);
        }
      }
    }
  }
  return used;
};

const cleanOptionalSettings = (
  partialSettings: Partial<EmailSettings>,
  options: ImportOptions
): Partial<EmailSettings> => {
  const language =
    partialSettings.language?.trim() ||
    options.defaultLanguage?.trim() ||
    undefined;
  const cleanedPreheader =
    partialSettings.preheader === undefined
      ? undefined
      : stripPreheaderPadding(partialSettings.preheader);
  let preheader: string | undefined;
  if (cleanedPreheader !== undefined && cleanedPreheader !== "") {
    preheader =
      options.normalizeMergeTags === true
        ? normalizeEspMergeTagsInText(cleanedPreheader)
        : cleanedPreheader;
  }
  const style = partialSettings.style
    ? Object.fromEntries(
        Object.entries(partialSettings.style).filter(
          ([, value]) => value !== undefined
        )
      )
    : undefined;
  const seenFontNames = new Set<string>();
  const validFonts = partialSettings.fonts?.filter((font) => {
    if (!isWebFont(font)) {
      return false;
    }
    const key = font.name.toLowerCase();
    if (seenFontNames.has(key)) {
      return false;
    }
    seenFontNames.add(key);
    return true;
  });
  return {
    ...(partialSettings.direction === undefined
      ? {}
      : { direction: partialSettings.direction }),
    ...(validFonts && validFonts.length > 0 ? { fonts: validFonts } : {}),
    ...(language === undefined ? {} : { language }),
    ...(partialSettings.mergeTagSyntax === undefined
      ? {}
      : { mergeTagSyntax: partialSettings.mergeTagSyntax }),
    ...(partialSettings.plainText === undefined
      ? {}
      : { plainText: partialSettings.plainText }),
    ...(preheader === undefined ? {} : { preheader }),
    ...(style && Object.keys(style).length > 0 ? { style } : {}),
  };
};

const normalizeEmailSettings = (
  partialSettings: Partial<EmailSettings>,
  rows: readonly Row[],
  options: ImportOptions
): EmailSettings => {
  const base: EmailSettings = {
    ...cleanOptionalSettings(partialSettings, options),
    backgroundColor:
      normalizeColor(partialSettings.backgroundColor) ??
      DEFAULT_BACKGROUND_COLOR,
    fontFamily:
      sanitizeFontFamily(partialSettings.fontFamily) ?? DEFAULT_FONT_FAMILY,
    width: parseEmailWidth(partialSettings.width) ?? DEFAULT_EMAIL_WIDTH,
  };
  if (base.fonts && base.fonts.length > 0) {
    const used = referencedFontNames(base, rows);
    const usedFonts = base.fonts.filter((font) =>
      used.has(font.name.toLowerCase())
    );
    if (usedFonts.length > 0) {
      base.fonts = usedFonts;
    } else {
      delete base.fonts;
    }
  }
  return base;
};

/** Strips empty/invalid fields from settings, filters unused web fonts, and verifies with `loadBlocksDocument`. */
export const finalizeImportedDocument = (
  format: ImportFormat,
  partialSettings: Partial<EmailSettings>,
  rows: Row[],
  warnings: ImportWarning[],
  options: ImportOptions
): ImportResult => {
  const processedRows = applyEspPostPasses(rows, warnings, options);
  const candidate: BlocksDocument = {
    kind: "blocks",
    rows: processedRows,
    settings: normalizeEmailSettings(partialSettings, processedRows, options),
    version: DOCUMENT_VERSION,
  };

  const loaded = loadBlocksDocument(candidate);
  if (!loaded.ok) {
    throw new ImportError(
      "validation-failed",
      `Imported ${format} document failed Mailquilt validation: ${loaded.reason}`,
      { format }
    );
  }
  return {
    document: loaded.document,
    format,
    warnings,
  };
};
