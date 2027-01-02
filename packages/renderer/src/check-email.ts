import {
  BUILTIN_CUSTOM_BLOCKS,
  countTranslationProgress,
  evaluateCondition,
  evaluateLoopItems,
  isHtmlDocument,
  isRtlLanguage,
  loadDocument,
  MailquiltError,
  sanitizeEmailHtml,
} from "@mailquilt/core";
import type {
  Block,
  BlocksDocument,
  Command,
  CustomBlockDefinition,
  EmailDocument,
  EmailSettings,
  EmailStyle,
  HtmlDocument,
  RichTextParagraph,
  Row,
} from "@mailquilt/core";
import {
  blockStyles,
  contrastRatio,
  EMAIL_LOOK,
  isHiddenOn,
  linkColor,
  menuLinks,
  MERGE_TAG,
  onPhone,
  relativeLuminance,
  resolveCustomBlockMap,
  rowBackground,
  TABLE_LOOK,
  videoAlt,
  videoLabel,
  videoShown,
} from "@mailquilt/core/internal";

import {
  collectBrandProblems,
  collectHtmlBrandProblems,
  collectHtmlSelfHostedSocialIconAdvisories,
  collectSelfHostedSocialIconAdvisories,
} from "./check-brand.js";
import type { BrandCheckOptions } from "./check-brand.js";
import {
  collectCompatibilityProblems,
  collectHtmlCompatibilityProblems,
} from "./check-compatibility.js";
import type {
  CompatibilityCheckOptions,
  CompatibilityDetail,
} from "./check-compatibility.js";
import {
  collectDeliverabilityProblems,
  collectHtmlDeliverabilityProblems,
} from "./check-deliverability.js";
import type { DeliverabilityCheckOptions } from "./check-deliverability.js";
import {
  collectBrokenLinkProblems,
  collectCheckableLinks,
  collectHtmlCheckableLinks,
  linksIn,
  parseHttpUrl,
  stripHtmlComments,
  stripNonRenderedHtmlElements,
  writtenLinksIn,
} from "./check-links.js";
import type {
  BrokenLinkDetail,
  CheckAbortSignal,
  LinkChecker,
} from "./check-links.js";
import { hexOf, over, parseColor, sameColor, WHITE } from "./color.js";
import type { Rgba } from "./color.js";
import type { RenderEmailOptions } from "./compile-html.js";
import {
  formatConditionWrapper,
  formatLoopWrapper,
  prepareDynamicDocument,
} from "./dynamic-render.js";
import { GMAIL_CLIP_BYTES, utf8Bytes } from "./gmail-size.js";
import { renderLoadedDocument } from "./render-email.js";
import {
  extractBodyInnerHtml,
  htmlToPlainText,
  renderText,
} from "./render-text.js";
import { drawnPieces } from "./text-to-html.js";

export type { BrandCheckOptions, BrandColor } from "./check-brand.js";
export type {
  CompatibilityCheckOptions,
  CompatibilityDetail,
  CompatibilityFeature,
} from "./check-compatibility.js";
export type { DeliverabilityCheckOptions } from "./check-deliverability.js";
export { checkableLinkUrls } from "./check-links.js";
export type {
  BrokenLinkDetail,
  CheckAbortSignal,
  LinkChecker,
  LinkCheckResult,
} from "./check-links.js";

/** What each Problem is, as a code a host can act on. */
export type ProblemCode =
  | "brand-color"
  | "brand-font"
  | "brand-link-domain"
  | "brand-word"
  | "broken-link"
  | "button-without-link"
  | "client-compatibility"
  | "custom-block"
  | "custom-rule"
  | "empty-plain-text"
  | "empty-preheader"
  | "html-too-large"
  | "image-without-alt"
  | "image-without-src"
  | "low-button-contrast"
  | "low-link-contrast"
  | "low-text-contrast"
  | "malformed-merge-tag"
  | "missing-merge-tag-fallback"
  | "missing-translation"
  | "no-language"
  | "no-unsubscribe-link"
  | "placeholder-link"
  | "rtl-direction-mismatch"
  | "style-too-large"
  | "unknown-merge-tag"
  | "unsupported-dynamic-syntax"
  | "vague-link-text"
  | "video-without-link";

/** Whether a finding blocks readiness (`problem`) or is informational (`advisory`). */
export type ProblemSeverity = "advisory" | "problem";

/** An executable 1-click fix attached to a Problem (e.g. Brand Check or custom rules). */
export interface CheckEmailFix {
  readonly label: string;
  readonly commands: readonly Command[];
}

/** Structured Brand Check metadata attached to `brand-*` Problems. */
export interface BrandFinding {
  readonly kind: "color" | "font" | "link-domain" | "word";
  readonly actual: string;
  readonly suggested?: string | undefined;
  readonly suggestedName?: string | undefined;
  readonly target: "block" | "column" | "row" | "settings" | "style";
}

/** Context passed to each host-supplied custom `CheckRule`. */
export interface CheckRuleContext {
  readonly document: EmailDocument;
  readonly html: string;
  readonly text: string;
  readonly signal?: CheckAbortSignal | undefined;
}

/** A finding returned by a host-supplied custom `CheckRule`. */
export interface CustomRuleFinding {
  readonly code?: string | undefined;
  readonly severity?: ProblemSeverity | undefined;
  readonly title?: string | undefined;
  readonly message: string;
  readonly rowId?: string | undefined;
  readonly columnId?: string | undefined;
  readonly blockId?: string | undefined;
  readonly field?: string | undefined;
  readonly fix?: CheckEmailFix | undefined;
}

/** A sync or async host-supplied custom check rule. */
export type CheckRule = (
  context: CheckRuleContext
) => Promise<readonly CustomRuleFinding[]> | readonly CustomRuleFinding[];

const KNOWN_PROBLEM_CODES: ReadonlySet<string> = new Set<ProblemCode>([
  "brand-color",
  "brand-font",
  "brand-link-domain",
  "brand-word",
  "broken-link",
  "button-without-link",
  "client-compatibility",
  "custom-block",
  "custom-rule",
  "empty-plain-text",
  "empty-preheader",
  "html-too-large",
  "image-without-alt",
  "image-without-src",
  "low-button-contrast",
  "low-link-contrast",
  "low-text-contrast",
  "malformed-merge-tag",
  "missing-merge-tag-fallback",
  "missing-translation",
  "no-language",
  "no-unsubscribe-link",
  "placeholder-link",
  "rtl-direction-mismatch",
  "style-too-large",
  "unknown-merge-tag",
  "unsupported-dynamic-syntax",
  "vague-link-text",
  "video-without-link",
]);

/**
 * Something in an email that would go wrong for its readers. It never stops an
 * export. A Problem in a Block names its Row, Column and Block, and `field` is
 * the setting that fixes it.
 */
export interface Problem {
  code: ProblemCode;
  /** Optional severity (`"advisory"` for non-blocking client notes; omitted or `"problem"` for blocking issues). */
  severity?: ProblemSeverity;
  /** Optional display title returned by a custom host rule. */
  title?: string;
  /** Optional custom code returned by a Custom Block's `check()` hook or a custom host rule. */
  customCode?: string;
  /** What's wrong and why it matters, in English, for developers. */
  message: string;
  rowId?: string;
  columnId?: string;
  blockId?: string;
  field?: string;
  /** For `unknown-merge-tag`, the tag's name, which goes between the braces. */
  mergeTag?: string;
  /** For the contrast codes, the first text found too hard to read. */
  contrast?: Contrast;
  /** For `vague-link-text`, what the link says. */
  linkText?: string;
  /** For `brand-*` codes, structured Brand Check details and nearest suggestion. */
  brand?: BrandFinding;
  /** For `client-compatibility`, affected email clients and Can I email note. */
  compatibility?: CompatibilityDetail;
  /** For `broken-link`, the failed URL, HTTP status, and reason. */
  link?: BrokenLinkDetail;
  /** Optional 1-click undoable fix commands (populated by Brand Check and custom rules). */
  fix?: CheckEmailFix;
}

/**
 * Text's contrast with what's behind it, each color as `#rrggbb` as it's
 * drawn, with a see-through one over what's behind it, and the ratio WCAG AA
 * asks of text its size.
 */
export interface Contrast {
  color: string;
  background: string;
  ratio: number;
  required: number;
}

/** A Merge Tag declaration passed to `checkEmail({ mergeTags })`. */
export interface CheckMergeTag {
  /** Tag name without braces (for example `"first_name"` or `"unsubscribe_url"`). */
  readonly name: string;
  /** Marks this tag as the email's unsubscribe link so `checkEmail()` verifies it is linked. */
  readonly unsubscribe?: boolean | undefined;
}

/**
 * Estimated bytes an ESP adds to exported HTML after rendering (click-tracking
 * redirect rewrites, open-tracking pixel, and footer). Non-finite or negative
 * values are ignored.
 *
 * Tracked links are counted from `<a href>` tags with `http://` or `https://`
 * URLs in the rendered HTML (excluding non-rendered elements, `mailto:`,
 * `tel:`, and unresolved Merge Tag URLs), falling back to checkable
 * `http://`/`https://` links in the document when the supplied `html` string
 * contains none.
 */
export interface CheckTrackingOverhead {
  /** Estimated extra bytes added per tracked clickable `http://` or `https://` link. */
  readonly bytesPerTrackedLink?: number | undefined;
  /** Estimated bytes added for an open-tracking pixel element. */
  readonly openPixelBytes?: number | undefined;
  /** Estimated bytes added for an ESP-appended footer or legal block. */
  readonly footerBytes?: number | undefined;
}

/** What the Host app tells the check, and how the email is rendered. */
export interface CheckEmailOptions extends RenderEmailOptions {
  /**
   * Optional host-defined Brand Check guardrails (approved colors, fonts,
   * disallowed words, allowed link domains, and optional HTML size budget).
   */
  brand?: BrandCheckOptions | undefined;
  /**
   * Optional async broken-link callback supplied by the Host app. Mailquilt
   * never performs network requests on its own.
   */
  checkLinks?: LinkChecker | undefined;
  /**
   * Enables offline Can I email HTML/CSS compatibility advisories (`true` or
   * filter options). Defaults to `false` for backwards compatibility with
   * existing `checkEmail()` callers.
   */
  compatibility?: boolean | CompatibilityCheckOptions | undefined;
  /**
   * Enables opt-in ESP-agnostic deliverability advisories (`true` or options).
   * Advisories use `code: "custom-rule"` and `severity: "advisory"`. Defaults
   * to `false` so existing `checkEmail()` callers see no change.
   */
  deliverability?: boolean | DeliverabilityCheckOptions | undefined;
  /**
   * Built-in `ProblemCode`s to omit from results. Findings returned by
   * host-supplied `rules` are never suppressed.
   */
  disabledChecks?: readonly ProblemCode[] | undefined;
  /**
   * The email's HTML, if it has been rendered already, which is measured
   * instead of rendering it again.
   */
  html?: string | undefined;
  /**
   * The Host app's Merge Tags, as given to the editor. With them, a tag not in
   * the list is a Problem. A tag with `unsubscribe` is the unsubscribe link, and
   * an email with no link to it is a Problem.
   */
  mergeTags?: readonly CheckMergeTag[] | undefined;
  /** When true, flags Merge Tag nodes in Text/Heading blocks that have no fallback value. */
  requireMergeTagFallbacks?: boolean | undefined;
  /** Optional sync or async custom host rules evaluated after built-in checks. */
  rules?: readonly CheckRule[] | undefined;
  /** Optional AbortSignal forwarded to `checkLinks` and custom `rules`. */
  signal?: CheckAbortSignal | undefined;
  /** Optional email subject line checked for unknown/malformed Merge Tags and Brand disallowed words. */
  subject?: string | undefined;
  /**
   * Optional estimated ESP tracking overhead added to the effective HTML byte
   * size evaluated by the Gmail 102 KB (and brand `maxHtmlKilobytes`) check.
   * When omitted, raw rendered HTML bytes are evaluated unchanged.
   */
  trackingOverhead?: CheckTrackingOverhead | undefined;
}

type BlockProblem = Pick<
  Problem,
  | "code"
  | "contrast"
  | "customCode"
  | "field"
  | "linkText"
  | "mergeTag"
  | "message"
>;

const MERGE_TAGS = new RegExp(MERGE_TAG.source, "gu");

type Inline = NonNullable<RichTextParagraph["content"]>[number];

/** A piece of a paragraph as it's exported, with a Merge Tag in its braces. */
const inlineText = (inline: Inline) => {
  switch (inline.type) {
    case "text": {
      return inline.text;
    }
    case "mergeTag": {
      return `{{${inline.attrs.name}}}`;
    }
    default: {
      return "\n";
    }
  }
};

/**
 * Each line of a paragraph between hard breaks, so a Merge Tag split across
 * runs of text on one line is read as one, while `{{` before a hard break and
 * `}}` after it stay separate.
 */
const paragraphLines = ({ content = [] }: RichTextParagraph) => {
  const lines = [""];
  for (const inline of content) {
    if (inline.type === "hardBreak") {
      lines.push("");
    } else {
      lines[lines.length - 1] += inlineText(inline);
    }
  }
  return lines;
};

const isParagraph = (value: object): value is RichTextParagraph =>
  "type" in value && value.type === "paragraph";

/**
 * Every text in a value, such as a Block's prop, and each paragraph's lines, so
 * a Merge Tag split across runs of text is read as one, as it's exported.
 */
const textsIn = (value: unknown): string[] => {
  if (typeof value === "string") {
    return [value];
  }
  if (typeof value !== "object" || value === null) {
    return [];
  }
  const texts = Array.isArray(value) ? value : Object.values(value);
  return [
    ...(isParagraph(value) ? paragraphLines(value) : []),
    ...texts.flatMap(textsIn),
  ];
};

/**
 * The names of the Merge Tags in each text, once each, without the spaces
 * around them, as a sending service reads `{{ first_name }}` as `first_name`.
 */
const mergeTagsIn = (texts: readonly string[]) =>
  new Set(
    texts.flatMap((text) =>
      Array.from(text.matchAll(MERGE_TAGS), ([tag]) => tag.slice(2, -2).trim())
    )
  );

const HBS_EACH_ALIAS =
  /\{\{#each\b[^{}]*?\bas\s*\|\s*(?<aliases>[A-Za-z_][\w-]*(?:\s+[A-Za-z_][\w-]*)*)\s*\|\s*\}\}/gu;
const LIQUID_FOR_ALIAS =
  /\{%-?\s*for\s+(?<alias>[A-Za-z_][\w-]*)\s+in\b[^%]*-?%\}/gu;

const extractTemplateLoopAliases = (texts: readonly string[]): Set<string> => {
  const aliases = new Set<string>();
  for (const text of texts) {
    for (const match of text.matchAll(HBS_EACH_ALIAS)) {
      for (const alias of (match.groups?.aliases ?? "").split(/\s+/u)) {
        if (alias) {
          aliases.add(alias);
        }
      }
    }
    for (const match of text.matchAll(LIQUID_FOR_ALIAS)) {
      if (match.groups?.alias) {
        aliases.add(match.groups.alias);
      }
    }
  }
  return aliases;
};

const normalizeRawHtmlTagName = (inner: string): string | undefined => {
  // Ignore Handlebars block helpers/closers/comments (`#if`, `#unless`, `#each`,
  // `else`, `/if`, `!comment`) and loop metadata (`@index`, `@first`, etc.).
  if (
    inner === "" ||
    inner.startsWith("#") ||
    inner.startsWith("/") ||
    inner.startsWith("!") ||
    inner.startsWith("@") ||
    inner === "else" ||
    /^else\s/u.test(inner)
  ) {
    return undefined;
  }
  // Strip Liquid / Jinja filter pipes (`first_name | default: "there"` -> `first_name`).
  const pipe = inner.indexOf("|");
  const candidate = (pipe === -1 ? inner : inner.slice(0, pipe)).trim();
  if (
    candidate === "" ||
    candidate === "this" ||
    candidate.startsWith("this.")
  ) {
    return undefined;
  }
  return candidate;
};

const isKnownMergeTag = (
  name: string,
  known: ReadonlySet<string>,
  loopAlias?: string,
  templateAliases?: ReadonlySet<string>
): boolean => {
  if (known.has(name)) {
    return true;
  }
  if (
    loopAlias !== undefined &&
    (name === loopAlias || name.startsWith(`${loopAlias}.`))
  ) {
    return true;
  }
  if (templateAliases && templateAliases.size > 0) {
    for (const alias of templateAliases) {
      if (name === alias || name.startsWith(`${alias}.`)) {
        return true;
      }
    }
  }
  return false;
};

/**
 * Extracts only visible copy from a RichTextDocument/RichTextHeadingDocument
 * (never AST keys like `"paragraph"` or link `href` URLs) for Brand Check.
 */
const visibleRichTextStrings = (value: unknown): string[] => {
  if (typeof value !== "object" || value === null) {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap(visibleRichTextStrings);
  }
  if (isParagraph(value)) {
    const line = (value.content ?? [])
      .map((node) => {
        if (node.type === "text") {
          return node.text;
        }
        if (node.type === "mergeTag") {
          return node.attrs.fallback ?? "";
        }
        return "\n";
      })
      .join("");
    return line === "" ? [] : [line];
  }
  if ("content" in value) {
    return visibleRichTextStrings((value as { content: unknown }).content);
  }
  return [];
};

/**
 * Texts inspected for malformed Merge Tags. Joins split text runs inside each
 * paragraph line (matching rendered output) instead of also inspecting raw
 * individual runs, while still checking link hrefs and merge-tag fallbacks.
 */
const malformedTextsIn = (value: unknown): string[] => {
  if (typeof value === "string") {
    return [value];
  }
  if (typeof value !== "object" || value === null) {
    return [];
  }
  if (isParagraph(value)) {
    const extra: string[] = [];
    for (const inline of value.content ?? []) {
      if (inline.type === "mergeTag" && inline.attrs.fallback !== undefined) {
        extra.push(inline.attrs.fallback);
      }
      for (const mark of inline.marks ?? []) {
        if (mark.type === "link") {
          extra.push(mark.attrs.href);
        }
      }
    }
    return [...paragraphLines(value), ...extra];
  }
  const values = Array.isArray(value) ? value : Object.values(value);
  return values.flatMap(malformedTextsIn);
};

/**
 * Matches broken/unclosed Merge Tag braces after stripping valid `{{tag}}` tokens:
 * empty `{{}}`, mismatched `{{first_name}` / `{first_name}}`, unclosed
 * `{{first_name`, or unopened `first_name}}`.
 */
const MALFORMED_MERGE_TAG =
  /\{\{\s*\}\}|\{\{[^}\r\n]+\}(?!\})|\{\{\s*[A-Za-z_][\w.-]*|(?<!\{)\{[^{}\r\n]+\}\}|(?:^|\s)[A-Za-z_][\w.-]*\s*\}\}/u;

const stripStyleBlocksAndAttrs = (rawHtml: string): string =>
  stripNonRenderedHtmlElements(rawHtml).replaceAll(
    /(?<=[\s/])style\s*=\s*(?:"[^"]*"|'[^']*')/giu,
    ""
  );

const firstMalformedMergeTag = (
  texts: readonly string[],
  isRawHtml = false
): string | undefined => {
  for (const raw of texts) {
    const cleaned = (isRawHtml ? stripStyleBlocksAndAttrs(raw) : raw)
      // Remove valid triple-mustache or double-mustache tags first.
      .replaceAll(/\{\{\{[^{}]+\}\}\}/gu, "")
      .replaceAll(MERGE_TAGS, "");
    const match = MALFORMED_MERGE_TAG.exec(cleaned);
    if (match) {
      return match[0].trim();
    }
  }
  return undefined;
};

const malformedMergeTags = (
  fields: Record<string, unknown>,
  rawHtmlFields: ReadonlySet<string> = new Set()
): BlockProblem[] => {
  const problems: BlockProblem[] = [];
  for (const [field, value] of Object.entries(fields)) {
    const malformed = firstMalformedMergeTag(
      malformedTextsIn(value),
      rawHtmlFields.has(field)
    );
    if (malformed !== undefined) {
      problems.push({
        code: "malformed-merge-tag",
        field,
        mergeTag: malformed,
        message: `Malformed Merge Tag “${malformed}” has mismatched or empty braces and will reach readers as raw text.`,
      });
    }
  }
  return problems;
};
/** A Problem for each tag in each field that isn't in the Host app's list. */
const unknownMergeTags = (
  fields: Record<string, unknown>,
  known: ReadonlySet<string> | undefined,
  loopAlias?: string,
  rawHtmlFields: ReadonlySet<string> = new Set()
): BlockProblem[] =>
  known === undefined
    ? []
    : Object.entries(fields).flatMap(([field, value]) => {
        const texts = textsIn(value);
        const isRawHtml = rawHtmlFields.has(field);
        const templateAliases = isRawHtml
          ? extractTemplateLoopAliases(texts)
          : undefined;
        const names = isRawHtml
          ? new Set(
              [...mergeTagsIn(texts)]
                .map(normalizeRawHtmlTagName)
                .filter((name): name is string => name !== undefined)
            )
          : mergeTagsIn(texts);
        return [...names]
          .filter(
            (name) => !isKnownMergeTag(name, known, loopAlias, templateAliases)
          )
          .map((name) => ({
            code: "unknown-merge-tag" as const,
            field,
            mergeTag: name,
            message: `The Merge Tag {{${name}}} isn't one of the Host app's, so it may reach readers as it's written.`,
          }));
      });

const unknownConditionFields = (
  condition: { rules: readonly { field: string }[] } | undefined,
  known: ReadonlySet<string> | undefined,
  loopAlias?: string
): BlockProblem[] => {
  if (known === undefined || !condition) {
    return [];
  }
  const seen = new Set<string>();
  const problems: BlockProblem[] = [];
  for (const { field } of condition.rules) {
    const trimmed = field.trim();
    if (
      trimmed === "" ||
      seen.has(trimmed) ||
      isKnownMergeTag(trimmed, known, loopAlias)
    ) {
      continue;
    }
    seen.add(trimmed);
    problems.push({
      code: "unknown-merge-tag",
      field: "condition",
      mergeTag: trimmed,
      message: `The Merge Tag {{${trimmed}}} used in a Display Condition isn't one of the Host app's.`,
    });
  }
  return problems;
};

/** WCAG 2.2's relative luminance. */
const luminance = ([red, green, blue]: Rgba) =>
  relativeLuminance(red, green, blue);

const contrast = (first: Rgba, second: Rgba) =>
  contrastRatio(luminance(first), luminance(second));

/**
 * Text's contrast, and what WCAG AA asks: 4.5:1, or 3:1 for large text, which
 * is 24px, or 18.67px (14pt) when bold.
 */
const contrastOf = (
  color: string,
  behind: Rgba,
  fontSize: string = EMAIL_LOOK.fontSize,
  bold = false
): Contrast => {
  const pixels = Number(fontSize.slice(0, -"px".length));
  const large = pixels >= 24 || (bold && pixels * 3 >= 56);
  const drawn = over(color, behind);
  return {
    background: hexOf(behind),
    color: hexOf(drawn),
    ratio: contrast(drawn, behind),
    required: large ? 3 : 4.5,
  };
};

const isReadable = ({ ratio, required }: Contrast) => ratio >= required;

/**
 * What's behind a Row's Blocks: the Row's own color, or else the Email style's
 * color behind the Rows, over the page around the email, over white, which
 * email clients show by default.
 */
const behindRow = (
  row: Row,
  { backgroundColor }: EmailSettings,
  style: EmailStyle
) => {
  const page = over(backgroundColor, WHITE);
  const rowColor = rowBackground(row, style);
  return rowColor === undefined ? page : over(rowColor, page);
};

/** Each paragraph in a Block's text, in a List's items too. */
const paragraphsIn = (value: unknown): RichTextParagraph[] => {
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return isParagraph(value)
    ? [value]
    : Object.values(value).flatMap(paragraphsIn);
};

/** How a piece of text the reader sees is drawn. */
interface Run {
  bold: boolean;
  link: boolean;
}

const marked = (inline: Inline, type: string) =>
  inline.marks?.some((mark) => mark.type === type) ?? false;

/**
 * Each piece of a paragraph's text that the reader sees, as the renderer draws
 * it, with an address written in the text as a link.
 */
const visibleRuns = ({ content }: RichTextParagraph): Run[] =>
  drawnPieces(content)
    .filter((piece) => piece.type === "text" && piece.text.trim() !== "")
    .map((piece) => ({
      bold: marked(piece, "bold"),
      link: marked(piece, "link"),
    }));

const LINK_CONTRAST_MESSAGE =
  "Links have too little contrast with what's behind them for everyone to read them. They need 4.5:1, or 3:1 for large text.";

const hasVisibleTableText = (cells: readonly { text: string }[]) =>
  cells.some(({ text }) => text.trim() !== "");

const tableLowContrast = (
  props: Extract<Block, { type: "table" }>["props"],
  css: Record<string, string>,
  behind: Rgba,
  style: EmailStyle
): BlockProblem[] => {
  const problems: BlockProblem[] = [];
  const {
    headerBackgroundColor = TABLE_LOOK.headerBackgroundColor,
    headerRow = TABLE_LOOK.headerRow,
    headerTextColor = style.textColor ?? TABLE_LOOK.headerTextColor,
    rows,
    striped = TABLE_LOOK.striped,
  } = props;
  const headRow = headerRow ? rows[0] : undefined;
  const bodyRows = headerRow ? rows.slice(1) : rows;

  if (headRow && hasVisibleTableText(headRow)) {
    const headerContrast = contrastOf(
      headerTextColor,
      over(headerBackgroundColor, behind),
      css["font-size"],
      true
    );
    if (!isReadable(headerContrast)) {
      problems.push({
        code: "low-text-contrast",
        contrast: headerContrast,
        field: "headerTextColor",
        message:
          "Table header text has too little contrast with its header background for everyone to read it. It needs 4.5:1, or 3:1 for large text.",
      });
    }
  }

  if (bodyRows.some(hasVisibleTableText)) {
    const bodyColor = css.color as string;
    const plainContrast = contrastOf(bodyColor, behind, css["font-size"]);
    let failingBody = isReadable(plainContrast) ? undefined : plainContrast;
    if (
      failingBody === undefined &&
      striped &&
      bodyRows.some((row, index) => index % 2 === 1 && hasVisibleTableText(row))
    ) {
      const stripedContrast = contrastOf(
        bodyColor,
        over(TABLE_LOOK.stripeBackgroundColor, behind),
        css["font-size"]
      );
      if (!isReadable(stripedContrast)) {
        failingBody = stripedContrast;
      }
    }
    if (failingBody !== undefined) {
      problems.push({
        code: "low-text-contrast",
        contrast: failingBody,
        field: "color",
        message:
          "Table text has too little contrast with what's behind it for everyone to read it. It needs 4.5:1, or 3:1 for large text.",
      });
    }
  }
  return problems;
};

const lowContrast = (
  block: Block,
  behind: Rgba,
  style: EmailStyle
): BlockProblem[] => {
  const css = blockStyles(block, style);
  switch (block.type) {
    case "text":
    case "heading": {
      // A Block with only spaces in it has none, so nothing to read.
      const runs = paragraphsIn(block.props.content).flatMap(visibleRuns);
      const color = css.color as string;
      const links = linkColor(block.props, style, color);
      // Links in the text's own color are checked as text.
      const linksMatchText = sameColor(links, color);
      /** The first of `inRuns` too hard to read in `runColor`. */
      const unreadable = (runColor: string, inRuns: Run[]) =>
        inRuns
          .map(({ bold }) =>
            contrastOf(
              runColor,
              behind,
              css["font-size"],
              bold || css["font-weight"] === "700"
            )
          )
          .find((found) => !isReadable(found));
      const textFails = unreadable(
        color,
        runs.filter((run) => linksMatchText || !run.link)
      );
      const linksFail = linksMatchText
        ? undefined
        : unreadable(
            links,
            runs.filter((run) => run.link)
          );
      return [
        ...(textFails
          ? [
              {
                code: "low-text-contrast" as const,
                contrast: textFails,
                field: "color",
                message:
                  "Text has too little contrast with what's behind it for everyone to read it. It needs 4.5:1, or 3:1 for large text.",
              },
            ]
          : []),
        ...(linksFail
          ? [
              {
                code: "low-link-contrast" as const,
                contrast: linksFail,
                field: "color",
                message: LINK_CONTRAST_MESSAGE,
              },
            ]
          : []),
      ];
    }
    case "menu":
    case "video": {
      // Only the links the email shows, which are all links: a Menu's, and a
      // Video's line.
      if (
        block.type === "menu"
          ? menuLinks(block.props).shown.length === 0
          : !videoShown(block.props)?.line
      ) {
        return [];
      }
      const links = contrastOf(css.color as string, behind, css["font-size"]);
      return isReadable(links)
        ? []
        : [
            {
              code: "low-link-contrast",
              contrast: links,
              field: "color",
              message: LINK_CONTRAST_MESSAGE,
            },
          ];
    }
    case "button": {
      const label = contrastOf(
        css.color as string,
        parseColor(css["background-color"] as string),
        css["font-size"]
      );
      return isReadable(label)
        ? []
        : [
            {
              code: "low-button-contrast",
              contrast: label,
              field: "color",
              message:
                "A Button's label has too little contrast with the Button's color for everyone to read it. It needs 4.5:1, or 3:1 for large text.",
            },
          ];
    }
    case "table": {
      return tableLowContrast(block.props, css, behind, style);
    }
    default: {
      return [];
    }
  }
};

/** Link text that says nothing of where it goes, across all supported editor locales. */
const VAGUE_LINK_TEXT = new Set([
  // English
  "click here",
  "here",
  "learn more",
  "link",
  "read more",
  "see more",
  "this link",
  // French
  "cliquez ici",
  "en savoir plus",
  "ici",
  "lire plus",
  "voir plus",
  // German
  "hier",
  "hier klicken",
  "mehr",
  "mehr erfahren",
  "weiterlesen",
  // Spanish
  "aquí",
  "clic aquí",
  "haz clic aquí",
  "leer más",
  "más información",
  "ver más",
  // Portuguese (BR)
  "aqui",
  "clique aqui",
  "leia mais",
  "saiba mais",
  "ver mais",
  // Arabic
  "اضغط هنا",
  "اقرأ المزيد",
  "المزيد",
  "انقر هنا",
  "هنا",
  // Hebrew
  "כאן",
  "לחץ כאן",
  "לחצו כאן",
  "למידע נוסף",
  "קרא עוד",
  // Japanese
  "こちら",
  "こちらをクリック",
  "詳細",
  "詳細を見る",
  "もっと見る",
]);

const isVague = (text: string) =>
  VAGUE_LINK_TEXT.has(
    text
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
      .trim()
  );

const hrefOf = (inline: Inline) =>
  inline.marks?.find((mark) => mark.type === "link")?.attrs.href;

/** The text of each link in a paragraph, a run of text with the same URL. */
const linkTexts = ({ content = [] }: RichTextParagraph) => {
  const texts: string[] = [];
  let previous: string | undefined;
  for (const inline of content) {
    const href = hrefOf(inline);
    const text = inlineText(inline);
    if (href !== undefined && href === previous) {
      texts[texts.length - 1] += text;
    } else if (href !== undefined) {
      texts.push(text);
    }
    previous = href;
  }
  return texts;
};

/** Each link's text in a Block, in the field that holds it. */
const linkTextsOf = (block: Block): [field: string, texts: string[]] => {
  switch (block.type) {
    case "button": {
      return ["label", [block.props.label]];
    }
    case "text":
    case "heading": {
      return ["content", paragraphsIn(block.props.content).flatMap(linkTexts)];
    }
    case "menu": {
      return ["links", menuLinks(block.props).shown.map(({ label }) => label)];
    }
    case "video": {
      return videoShown(block.props)?.line
        ? ["label", [videoLabel(block.props)]]
        : ["", []];
    }
    default: {
      return ["", []];
    }
  }
};

const vagueLinks = (block: Block): BlockProblem[] => {
  const [field, texts] = linkTextsOf(block);
  const vague = texts.find(isVague);
  return vague === undefined
    ? []
    : [
        {
          code: "vague-link-text",
          field,
          linkText: vague.trim(),
          message:
            "A link says only something like “click here”, which doesn't say where it goes to someone who hears or scans the email's links on their own.",
        },
      ];
};

/**
 * A Block's props that are in the email: nothing for an Image without an image
 * or a Video the email leaves out, a Menu's links with a label and a URL, and a
 * Video's link, exported alt text (falling back to `videoAlt` when the line is
 * hidden), active picture (mapped to `thumbnail`, the editable field) and line
 * words when shown.
 */
const shownProps = (block: Block): Record<string, unknown> => {
  if (block.type === "image" && block.props.src === undefined) {
    return {};
  }
  if (block.type === "menu") {
    return { ...block.props, links: menuLinks(block.props).shown };
  }
  if (block.type === "custom") {
    return block.props.data;
  }
  if (block.type !== "video") {
    return { ...block.props };
  }
  const shown = videoShown(block.props);
  if (!shown) {
    return {};
  }
  return {
    alt: shown.line ? block.props.alt : videoAlt(block.props),
    // `shown.picture` is `playThumbnail` when drawn on the picture, or
    // `thumbnail` otherwise; `thumbnail` is the field a person edits to replace
    // either.
    thumbnail: shown.picture,
    url: shown.url,
    ...(shown.line ? { label: videoLabel(block.props) } : {}),
  };
};

/**
 * What's too hard to read, at desktop sizes and then on phones, where a Phone
 * font size can be smaller. Each code once, as the desktop's if both have it.
 */
const contrastProblems = (
  block: Block,
  behind: Rgba,
  style: EmailStyle,
  rowHiddenOnDesktop: boolean,
  rowHiddenOnPhone: boolean
): BlockProblem[] => {
  const desktop =
    rowHiddenOnDesktop || isHiddenOn(block, "desktop")
      ? []
      : lowContrast(block, behind, style);
  const phone =
    rowHiddenOnPhone || isHiddenOn(block, "phone")
      ? []
      : lowContrast(onPhone(block), behind, style);
  return [
    ...desktop,
    ...phone.filter(
      ({ code, field }) =>
        !desktop.some((found) => found.code === code && found.field === field)
    ),
  ];
};

const customBlockProblems = (
  block: Extract<Block, { type: "custom" }>,
  settings: EmailSettings,
  style: EmailStyle,
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>
): BlockProblem[] => {
  const definition = customBlocks.get(block.props.customType);
  if (!definition?.check) {
    return [];
  }
  return definition
    .check(block.props.data, { settings, style })
    .map((found) => {
      const isKnown =
        found.code !== undefined && KNOWN_PROBLEM_CODES.has(found.code);
      return {
        code: isKnown ? (found.code as ProblemCode) : "custom-block",
        ...(!isKnown && found.code !== undefined
          ? { customCode: found.code }
          : {}),
        ...(found.field === undefined ? {} : { field: found.field }),
        message: found.message,
      };
    });
};

const LOCAL_PLACEHOLDER_HOSTS = new Set([
  "0.0.0.0",
  "127.0.0.1",
  "[::1]",
  "localhost",
]);

const isPlaceholderUrl = (raw: string): boolean => {
  const trimmed = raw.trim();
  if (trimmed === "#") {
    return true;
  }
  const parsed = parseHttpUrl(trimmed);
  if (!parsed) {
    return false;
  }
  return (
    LOCAL_PLACEHOLDER_HOSTS.has(parsed.hostname) ||
    parsed.hostname.endsWith(".localhost")
  );
};

const placeholderLinkProblems = (block: Block): BlockProblem[] => {
  if (block.type === "html") {
    return [];
  }
  const links = blockLinksIn(block);
  const bad = links.find(isPlaceholderUrl);
  if (bad === undefined) {
    return [];
  }
  let field = "href";
  if (block.type === "text" || block.type === "heading") {
    field = "content";
  } else if (block.type === "menu" || block.type === "social") {
    field = "links";
  } else if (block.type === "video") {
    field = "url";
  }
  return [
    {
      code: "placeholder-link",
      field,
      message: `Link “${bad}” points to a local or placeholder destination that won't work for recipients.`,
    },
  ];
};

const HTML_RAW_FIELDS = new Set(["html"]);

const blockProblems = (
  block: Block,
  knownTags: ReadonlySet<string> | undefined,
  behind: Rgba,
  settings: EmailSettings,
  style: EmailStyle,
  rowHiddenOnDesktop: boolean,
  rowHiddenOnPhone: boolean,
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>,
  loopAlias?: string
): BlockProblem[] => {
  const problems: BlockProblem[] = [];
  switch (block.type) {
    case "image": {
      const { alt = "", decorative, src } = block.props;
      // Without an image, it's left out, so its alt text doesn't matter yet.
      // A decorative one is skipped by screen readers, so it needs none.
      if (src === undefined) {
        problems.push({
          code: "image-without-src",
          field: "src",
          message: "An Image has no image, so it's left out of the email.",
        });
      } else if (!decorative && alt.trim() === "") {
        problems.push({
          code: "image-without-alt",
          field: "alt",
          message:
            "An Image has no alt text, so readers who can't see it, or whose email client blocks images, don't know what it shows.",
        });
      }
      break;
    }
    case "video": {
      const { alt = "", thumbnail, url } = block.props;
      // Left out until it has both, so its alt text doesn't matter yet.
      if (url === undefined) {
        problems.push({
          code: "video-without-link",
          field: "url",
          message: "A Video has no link, so it's left out of the email.",
        });
      } else if (thumbnail === undefined) {
        problems.push({
          code: "image-without-src",
          field: "thumbnail",
          message: "A Video has no thumbnail, so it's left out of the email.",
        });
      } else if (alt.trim() === "") {
        problems.push({
          code: "image-without-alt",
          field: "alt",
          message:
            "A Video's thumbnail has no alt text, so readers who can't see it, or whose email client blocks images, only get the fallback label instead of a description of the picture.",
        });
      }
      break;
    }
    case "button": {
      if (block.props.href === undefined) {
        problems.push({
          code: "button-without-link",
          field: "href",
          message: "A Button has no link, so pressing it does nothing.",
        });
      }
      break;
    }
    case "html": {
      const sanitized = sanitizeEmailHtml(block.props.html);
      for (const found of [
        ...collectHtmlImageProblems(sanitized),
        ...collectHtmlAnchorInfo(block.props.html).problems,
      ]) {
        problems.push({
          code: found.code,
          field: "html",
          ...(found.linkText === undefined ? {} : { linkText: found.linkText }),
          message: found.message,
        });
      }
      break;
    }
    case "custom": {
      problems.push(
        ...customBlockProblems(block, settings, style, customBlocks)
      );
      break;
    }
    default:
  }
  const visibleProps = shownProps(block);
  problems.push(
    ...contrastProblems(
      block,
      behind,
      style,
      rowHiddenOnDesktop,
      rowHiddenOnPhone
    ),
    ...vagueLinks(block),
    ...placeholderLinkProblems(block),
    // A Menu's link without a label or a URL isn't in the email, nor what an
    // omitted Image or Video doesn't show.
    ...unknownMergeTags(
      visibleProps,
      knownTags,
      loopAlias,
      block.type === "html" ? HTML_RAW_FIELDS : undefined
    ),
    ...malformedMergeTags(
      visibleProps,
      block.type === "html" ? HTML_RAW_FIELDS : undefined
    ),
    ...unknownConditionFields(block.props.condition, knownTags, loopAlias)
  );
  return problems;
};

const settingsProblems = (
  { language, plainText, preheader = "" }: EmailSettings,
  knownTags: ReadonlySet<string> | undefined,
  subject?: string
) => {
  const problems: Problem[] = [];
  if (preheader.trim() === "") {
    problems.push({
      code: "empty-preheader",
      field: "preheader",
      message:
        "The email has no preheader, so inboxes show its first words after the subject instead.",
    });
  }
  if (language === undefined || language.trim() === "") {
    problems.push({
      code: "no-language",
      field: "language",
      message:
        "The email has no language, so screen readers may read it in the wrong voice.",
    });
  }
  if (plainText !== undefined && plainText.trim() === "") {
    problems.push({
      code: "empty-plain-text",
      field: "plainText",
      message:
        "Custom plain text is empty, so text-only clients receive a blank message.",
    });
  }
  const tagFields = { language, plainText, preheader, subject };
  problems.push(
    ...unknownMergeTags(tagFields, knownTags),
    ...malformedMergeTags(tagFields)
  );
  return problems;
};

/**
 * Gmail shows only the start of an email whose HTML is larger, in bytes.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export { GMAIL_CLIP_BYTES } from "./gmail-size.js";

/**
 * The URLs a Block links to, leaving out an Image with no image, a Menu's link
 * without a label and a Video without a thumbnail.
 */
const htmlHrefLinks = (rawHtml: string) => {
  const sanitized = sanitizeEmailHtml(rawHtml);
  const links: string[] = [];
  for (const match of sanitized.matchAll(
    /(?<=[\s/])href="(?<href>[^"]+)"/giu
  )) {
    const href = match.groups?.href;
    if (href) {
      links.push(href);
    }
  }
  return links;
};

const blockLinksIn = (block: Block) => {
  if (block.type === "menu") {
    return linksIn(menuLinks(block.props).shown);
  }
  if (block.type === "video") {
    return linksIn({ url: videoShown(block.props)?.url });
  }
  if (block.type === "html") {
    return htmlHrefLinks(block.props.html);
  }
  if (block.type !== "image" || block.props.src !== undefined) {
    return [...linksIn(block.props), ...writtenLinksIn(block)];
  }
  return [];
};

const missingUnsubscribeProblem = (
  mergeTags: CheckEmailOptions["mergeTags"],
  desktopLinks: readonly string[],
  phoneLinks: readonly string[],
  customPlainText?: string
): Problem[] => {
  const unsubscribe = mergeTags
    ?.filter((tag) => tag.unsubscribe)
    .map(({ name }) => name);
  if (unsubscribe === undefined || unsubscribe.length === 0) {
    return [];
  }
  const problems: Problem[] = [];
  const desktopTags = mergeTagsIn(desktopLinks);
  const phoneTags = mergeTagsIn(phoneLinks);
  const hasDesktop = unsubscribe.some((name) => desktopTags.has(name));
  const hasPhone = unsubscribe.some((name) => phoneTags.has(name));
  if (!hasDesktop || !hasPhone) {
    let where = "";
    if (hasDesktop) {
      where = " on phones,";
    } else if (hasPhone) {
      where = " on desktops,";
    }
    problems.push({
      code: "no-unsubscribe-link",
      message: `The email has no link to the unsubscribe Merge Tag, {{${unsubscribe[0]}}},${where} which the law and sending services ask for.`,
    });
  }
  if (
    customPlainText !== undefined &&
    customPlainText.trim() !== "" &&
    !unsubscribe.some((name) => mergeTagsIn([customPlainText]).has(name))
  ) {
    problems.push({
      code: "no-unsubscribe-link",
      field: "plainText",
      message: `Custom plain text does not include the unsubscribe Merge Tag, {{${unsubscribe[0]}}}.`,
    });
  }
  return problems;
};

/** Gmail drops all `<style>` blocks once combined `<style>` content exceeds 16,384 bytes. */
const GMAIL_STYLE_MAX_BYTES = 16 * 1024;

const checkStyleSizeProblem = (
  renderedHtml: string,
  checkBodyStyles = false
): Problem[] => {
  const cleaned = stripHtmlComments(renderedHtml);
  const problems: Problem[] = [];
  let totalStyleBytes = 0;
  for (const match of cleaned.matchAll(
    /<style\b[^>]*>(?<css>[\s\S]*?)<\/style>/giu
  )) {
    totalStyleBytes += utf8Bytes(match.groups?.css ?? "");
  }
  if (totalStyleBytes > GMAIL_STYLE_MAX_BYTES) {
    const kb = Math.round((totalStyleBytes / 1024) * 10) / 10;
    problems.push({
      code: "style-too-large",
      field: "html",
      message: `Combined <style> blocks are ${kb} KB, exceeding Gmail's 16 KB limit so Gmail strips styles.`,
    });
  }
  if (checkBodyStyles) {
    const body = extractBodyInnerHtml(cleaned);
    if (body !== undefined && /<style\b/iu.test(body)) {
      problems.push({
        code: "style-too-large",
        field: "html",
        message:
          "A <style> block appears inside <body>, where Gmail strips it; move styles into <head>.",
      });
    }
  }
  return problems;
};

const MAILCHIMP_CONDITION_OPS = new Set(["equals", "exists", "notExists"]);

const isConditionUnsupported = (
  condition: NonNullable<Row["props"]["condition"]>,
  effectiveSyntax: NonNullable<RenderEmailOptions["mergeTagSyntax"]>
): boolean =>
  typeof effectiveSyntax === "object"
    ? formatConditionWrapper(condition, effectiveSyntax) === undefined
    : condition.rules.length > 1 ||
      condition.rules.some(
        ({ operator }) => !MAILCHIMP_CONDITION_OPS.has(operator)
      );

const collectUnsupportedDynamicSyntaxProblems = (
  document: BlocksDocument,
  effectiveSyntax: RenderEmailOptions["mergeTagSyntax"]
): Problem[] => {
  const isMailchimp = effectiveSyntax === "mailchimp";
  const isCustom = typeof effectiveSyntax === "object";
  if (!isMailchimp && !isCustom) {
    return [];
  }
  const syntaxLabel = isMailchimp ? "Mailchimp" : "custom delimiter";
  const problems: Problem[] = [];
  for (const row of document.rows) {
    if (
      row.props.loop &&
      (isMailchimp ||
        formatLoopWrapper(row.props.loop, effectiveSyntax) === undefined)
    ) {
      problems.push({
        code: "unsupported-dynamic-syntax",
        field: "loop",
        message: `Repeating Row Loops aren't supported by ${syntaxLabel} syntax and will be omitted on export.`,
        rowId: row.id,
      });
    }
    if (
      row.props.condition &&
      isConditionUnsupported(row.props.condition, effectiveSyntax)
    ) {
      problems.push({
        code: "unsupported-dynamic-syntax",
        field: "condition",
        message: `This Display Condition uses rules or operators not supported by ${syntaxLabel} syntax.`,
        rowId: row.id,
      });
    }
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (
          block.props.condition &&
          isConditionUnsupported(block.props.condition, effectiveSyntax)
        ) {
          problems.push({
            blockId: block.id,
            code: "unsupported-dynamic-syntax",
            columnId: column.id,
            field: "condition",
            message: `This Display Condition uses rules or operators not supported by ${syntaxLabel} syntax.`,
            rowId: row.id,
          });
        }
      }
    }
  }
  return problems;
};

const collectBackgroundTagProblems = (
  url: string | undefined,
  knownTags: ReadonlySet<string> | undefined,
  loopAlias: string | undefined,
  includeMalformed: boolean
): BlockProblem[] => {
  if (url === undefined) {
    return [];
  }
  const fields = { backgroundImage: url };
  return includeMalformed
    ? [
        ...unknownMergeTags(fields, knownTags, loopAlias),
        ...malformedMergeTags(fields),
      ]
    : unknownMergeTags(fields, knownTags, loopAlias);
};

const collectRowProblems = (
  row: Row,
  settings: EmailSettings,
  style: EmailStyle,
  knownTags: ReadonlySet<string> | undefined,
  desktopLinks: string[],
  phoneLinks: string[],
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>
): Problem[] => {
  const problems: Problem[] = [];
  const rowHiddenOnDesktop = isHiddenOn(row, "desktop");
  const rowHiddenOnPhone = isHiddenOn(row, "phone");
  const loopAlias = row.props.loop?.itemAlias;
  if (
    knownTags !== undefined &&
    row.props.loop &&
    !knownTags.has(row.props.loop.collection)
  ) {
    problems.push({
      code: "unknown-merge-tag",
      field: "loop",
      mergeTag: row.props.loop.collection,
      message: `The Merge Tag {{${row.props.loop.collection}}} used in a Repeating Row Loop isn't one of the Host app's.`,
      rowId: row.id,
    });
  }
  for (const problem of [
    ...unknownConditionFields(row.props.condition, knownTags),
    ...collectBackgroundTagProblems(
      row.props.backgroundImage?.url,
      knownTags,
      loopAlias,
      true
    ),
  ]) {
    problems.push({ ...problem, rowId: row.id });
  }
  const behindColumns = behindRow(row, settings, style);
  for (const column of row.columns) {
    for (const problem of collectBackgroundTagProblems(
      column.props.backgroundImage?.url,
      knownTags,
      loopAlias,
      true
    )) {
      problems.push({ ...problem, columnId: column.id, rowId: row.id });
    }
    const behindBlocks = over(column.props.backgroundColor, behindColumns);
    for (const block of column.blocks) {
      // A Block's own Box background, over its Column's.
      const behind = over(
        (block.props as { boxBackgroundColor?: string }).boxBackgroundColor,
        behindBlocks
      );
      const onDesktop = !rowHiddenOnDesktop && !isHiddenOn(block, "desktop");
      const onPhoneView = !rowHiddenOnPhone && !isHiddenOn(block, "phone");
      if (onDesktop || onPhoneView) {
        const blockLinks = blockLinksIn(block);
        if (onDesktop) {
          desktopLinks.push(...blockLinks);
        }
        if (onPhoneView) {
          phoneLinks.push(...blockLinks);
        }
      }
      for (const problem of blockProblems(
        block,
        knownTags,
        behind,
        settings,
        style,
        rowHiddenOnDesktop,
        rowHiddenOnPhone,
        customBlocks,
        loopAlias
      )) {
        problems.push({
          ...problem,
          blockId: block.id,
          columnId: column.id,
          rowId: row.id,
        });
      }
    }
  }
  return problems;
};

const collectPersonaBlockTemplateChecks = (
  row: Row,
  columnId: string,
  block: Block,
  options: {
    desktopLinks: string[];
    knownTags: ReadonlySet<string> | undefined;
    loopAlias: string | undefined;
    personaValues: Readonly<Record<string, unknown>>;
    phoneLinks: string[];
    rowHiddenOnDesktop: boolean;
    rowHiddenOnPhone: boolean;
    tagProblems: Problem[];
  }
) => {
  if (
    block.props.condition &&
    !evaluateCondition(block.props.condition, options.personaValues)
  ) {
    return;
  }
  const onDesktop =
    !options.rowHiddenOnDesktop && !isHiddenOn(block, "desktop");
  const onPhoneView = !options.rowHiddenOnPhone && !isHiddenOn(block, "phone");
  if (onDesktop || onPhoneView) {
    const blockLinks = blockLinksIn(block);
    if (onDesktop) {
      options.desktopLinks.push(...blockLinks);
    }
    if (onPhoneView) {
      options.phoneLinks.push(...blockLinks);
    }
  }
  for (const problem of [
    ...unknownMergeTags(
      shownProps(block),
      options.knownTags,
      options.loopAlias,
      block.type === "html" ? HTML_RAW_FIELDS : undefined
    ),
    ...unknownConditionFields(
      block.props.condition,
      options.knownTags,
      options.loopAlias
    ),
  ]) {
    options.tagProblems.push({
      ...problem,
      blockId: block.id,
      columnId,
      rowId: row.id,
    });
  }
};

const dedupeAppendedTagProblems = (
  tagProblems: Problem[],
  beforeCount: number,
  seenKeys: Set<string>
): void => {
  for (let idx = tagProblems.length - 1; idx >= beforeCount; idx -= 1) {
    const item = tagProblems[idx];
    if (!item) {
      continue;
    }
    const key = `${item.code}:${item.field ?? ""}:${item.mergeTag ?? ""}:${item.message}`;
    if (seenKeys.has(key)) {
      tagProblems.splice(idx, 1);
    } else {
      seenKeys.add(key);
    }
  }
};

const collectPersonaRowTemplateChecks = (
  row: Row,
  knownTags: ReadonlySet<string> | undefined,
  personaValues: Readonly<Record<string, unknown>>,
  out: {
    desktopLinks: string[];
    phoneLinks: string[];
    tagProblems: Problem[];
  }
): void => {
  if (
    row.props.condition &&
    !evaluateCondition(row.props.condition, personaValues)
  ) {
    return;
  }
  const { loop } = row.props;
  const loopAlias = loop?.itemAlias;
  if (knownTags !== undefined && loop && !knownTags.has(loop.collection)) {
    out.tagProblems.push({
      code: "unknown-merge-tag",
      field: "loop",
      mergeTag: loop.collection,
      message: `The Merge Tag {{${loop.collection}}} used in a Repeating Row Loop isn't one of the Host app's.`,
      rowId: row.id,
    });
  }
  for (const problem of unknownConditionFields(
    row.props.condition,
    knownTags
  )) {
    out.tagProblems.push({ ...problem, rowId: row.id });
  }
  const scopes: Readonly<Record<string, unknown>>[] = loop
    ? evaluateLoopItems(loop, personaValues).map((item) => ({
        ...personaValues,
        [loop.itemAlias]: item,
      }))
    : [personaValues];
  if (scopes.length === 0) {
    return;
  }
  for (const problem of collectBackgroundTagProblems(
    row.props.backgroundImage?.url,
    knownTags,
    loopAlias,
    false
  )) {
    out.tagProblems.push({ ...problem, rowId: row.id });
  }
  const rowHiddenOnDesktop = isHiddenOn(row, "desktop");
  const rowHiddenOnPhone = isHiddenOn(row, "phone");
  for (const column of row.columns) {
    for (const problem of collectBackgroundTagProblems(
      column.props.backgroundImage?.url,
      knownTags,
      loopAlias,
      false
    )) {
      out.tagProblems.push({ ...problem, columnId: column.id, rowId: row.id });
    }
    for (const block of column.blocks) {
      const seenBlockTagKeys = new Set<string>();
      for (const scopedValues of scopes) {
        const beforeCount = out.tagProblems.length;
        collectPersonaBlockTemplateChecks(row, column.id, block, {
          desktopLinks: out.desktopLinks,
          knownTags,
          loopAlias,
          personaValues: scopedValues,
          phoneLinks: out.phoneLinks,
          rowHiddenOnDesktop,
          rowHiddenOnPhone,
          tagProblems: out.tagProblems,
        });
        if (scopes.length > 1) {
          dedupeAppendedTagProblems(
            out.tagProblems,
            beforeCount,
            seenBlockTagKeys
          );
        }
      }
    }
  }
};

/**
 * Evaluates template-level Merge Tag & unsubscribe link checks before persona
 * value substitution while still respecting persona Display Conditions.
 */
const collectPersonaTemplateChecks = (
  localizedDocument: BlocksDocument,
  knownTags: ReadonlySet<string> | undefined,
  personaValues: Readonly<Record<string, unknown>>
): {
  desktopLinks: string[];
  phoneLinks: string[];
  tagProblems: Problem[];
} => {
  const out = {
    desktopLinks: [] as string[],
    phoneLinks: [] as string[],
    tagProblems: [] as Problem[],
  };
  for (const row of localizedDocument.rows) {
    collectPersonaRowTemplateChecks(row, knownTags, personaValues, out);
  }
  return out;
};

const nonNegativeFinite = (value: number | undefined): number =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : 0;

const estimateTrackingOverheadBytes = (
  overhead: CheckTrackingOverhead | undefined,
  renderedHtml: string,
  documentLinks: readonly { readonly url: string }[]
): number => {
  if (overhead === undefined) {
    return 0;
  }
  const perLink = nonNegativeFinite(overhead.bytesPerTrackedLink);
  const openPixel = nonNegativeFinite(overhead.openPixelBytes);
  const footer = nonNegativeFinite(overhead.footerBytes);
  let linkCount = 0;
  if (perLink > 0) {
    const htmlLinks = collectHtmlCheckableLinks(renderedHtml);
    linkCount = htmlLinks.length > 0 ? htmlLinks.length : documentLinks.length;
  }
  return linkCount * perLink + openPixel + footer;
};

const checkHtmlSizeProblem = (
  renderedHtml: string,
  maxHtmlKilobytes: number | undefined,
  extraBytes = 0
): Problem[] => {
  const bytes = utf8Bytes(renderedHtml) + extraBytes;
  const overheadNote =
    extraBytes > 0 ? " (including estimated ESP tracking overhead)" : "";
  const brandLimitBytes =
    maxHtmlKilobytes !== undefined &&
    Number.isFinite(maxHtmlKilobytes) &&
    maxHtmlKilobytes > 0
      ? Math.floor(maxHtmlKilobytes * 1024)
      : undefined;
  if (
    brandLimitBytes !== undefined &&
    brandLimitBytes < GMAIL_CLIP_BYTES &&
    bytes > brandLimitBytes
  ) {
    return [
      {
        code: "html-too-large",
        message: `The email's HTML is over your brand limit of ${maxHtmlKilobytes} KB${overheadNote}.`,
      },
    ];
  }
  if (bytes > GMAIL_CLIP_BYTES) {
    return [
      {
        code: "html-too-large",
        message: `The email's HTML is over 102 KB${overheadNote}, so Gmail cuts it off and hides the rest behind a link.`,
      },
    ];
  }
  return [];
};

const filterDisabledProblems = (
  problems: Problem[],
  disabledChecks: readonly ProblemCode[] | undefined
): Problem[] => {
  if (!disabledChecks || disabledChecks.length === 0) {
    return problems;
  }
  const disabled = new Set<ProblemCode>(disabledChecks);
  return problems.filter((problem) => !disabled.has(problem.code));
};

const mapCustomRuleFinding = (finding: CustomRuleFinding): Problem => {
  const isKnown =
    finding.code !== undefined && KNOWN_PROBLEM_CODES.has(finding.code);
  return {
    ...(finding.blockId === undefined ? {} : { blockId: finding.blockId }),
    code: isKnown ? (finding.code as ProblemCode) : "custom-rule",
    ...(finding.columnId === undefined ? {} : { columnId: finding.columnId }),
    ...(!isKnown && finding.code !== undefined
      ? { customCode: finding.code }
      : {}),
    ...(finding.field === undefined ? {} : { field: finding.field }),
    ...(finding.fix === undefined ? {} : { fix: finding.fix }),
    message: finding.message,
    ...(finding.rowId === undefined ? {} : { rowId: finding.rowId }),
    ...(finding.severity === undefined ? {} : { severity: finding.severity }),
    ...(finding.title === undefined ? {} : { title: finding.title }),
  };
};

const throwIfAborted = (signal: CheckAbortSignal | undefined) => {
  if (!signal?.aborted) {
    return;
  }
  if (signal.reason instanceof Error) {
    throw signal.reason;
  }
  const error = new Error("Check aborted");
  error.name = "AbortError";
  throw error;
};

const runCustomRules = async (
  sourceDocument: EmailDocument,
  ruleDocument: EmailDocument,
  renderedHtml: string,
  rules: readonly CheckRule[],
  renderOptions: RenderEmailOptions,
  signal: CheckAbortSignal | undefined
): Promise<Problem[]> => {
  throwIfAborted(signal);
  const text = renderText(sourceDocument, {
    ...(renderOptions.customBlocks === undefined
      ? {}
      : { customBlocks: renderOptions.customBlocks }),
    ...(renderOptions.locale === undefined
      ? {}
      : { locale: renderOptions.locale }),
    ...(renderOptions.mergeTagSyntax === undefined
      ? {}
      : { mergeTagSyntax: renderOptions.mergeTagSyntax }),
    ...(renderOptions.persona === undefined
      ? {}
      : { persona: renderOptions.persona }),
    ...(renderOptions.sampleValues === undefined
      ? {}
      : { sampleValues: renderOptions.sampleValues }),
  });
  const ruleContext: CheckRuleContext = {
    document: ruleDocument,
    html: renderedHtml,
    ...(signal === undefined ? {} : { signal }),
    text,
  };
  const ruleResults = await Promise.all(rules.map((rule) => rule(ruleContext)));
  throwIfAborted(signal);
  return ruleResults.flatMap((findings) => findings.map(mapCustomRuleFinding));
};

const resolveDeliverabilityOptions = (
  deliverability: boolean | DeliverabilityCheckOptions | undefined
): DeliverabilityCheckOptions | undefined => {
  if (deliverability === true) {
    return {};
  }
  return typeof deliverability === "object" ? deliverability : undefined;
};

const SHORTENER_KEY_HOST = /“(?<host>[^”]+)”/u;

const reportedCompatibilityShorteners = (
  problems: readonly Problem[],
  disabledChecks: readonly ProblemCode[] | undefined
): ReadonlySet<string> => {
  if (disabledChecks?.includes("client-compatibility")) {
    return new Set();
  }
  const keys = new Set<string>();
  for (const problem of problems) {
    if (
      problem.code === "client-compatibility" &&
      problem.compatibility?.feature === "url-shortener"
    ) {
      const host = SHORTENER_KEY_HOST.exec(problem.message)?.groups?.host;
      if (host !== undefined) {
        keys.add(`${problem.blockId ?? ""}:${problem.field ?? ""}:${host}`);
      }
    }
  }
  return keys;
};

const collectExtendedProblems = async (
  sourceDocument: BlocksDocument,
  document: BlocksDocument,
  renderedHtml: string,
  customBlockMap: ReadonlyMap<string, CustomBlockDefinition>,
  options: Pick<
    CheckEmailOptions,
    | "brand"
    | "checkLinks"
    | "compatibility"
    | "deliverability"
    | "disabledChecks"
    | "rules"
    | "signal"
    | "subject"
  > & {
    readonly checkableLinks: ReturnType<typeof collectCheckableLinks>;
    readonly hasSuppliedHtml: boolean;
    readonly renderOptions: RenderEmailOptions;
  }
): Promise<{
  brandAdvisories: Problem[];
  builtInProblems: Problem[];
  customRuleProblems: Problem[];
  deliverabilityProblems: Problem[];
}> => {
  const brandAdvisories: Problem[] = [];
  const builtInProblems: Problem[] = [];
  const deliverabilityProblems: Problem[] = [];
  const {
    brand,
    checkableLinks,
    checkLinks,
    compatibility,
    deliverability,
    disabledChecks,
    hasSuppliedHtml,
    renderOptions,
    rules,
    signal,
    subject,
  } = options;
  const deliverabilityOptions = resolveDeliverabilityOptions(deliverability);

  if (brand !== undefined) {
    builtInProblems.push(
      ...collectBrandProblems(
        document,
        brand,
        checkableLinks,
        visibleRichTextStrings,
        subject,
        customBlockMap
      )
    );
    brandAdvisories.push(
      ...collectSelfHostedSocialIconAdvisories(document, brand, {
        hasSuppliedHtml,
        renderedHtml,
        socialIconsUrl: renderOptions.socialIconsUrl,
      })
    );
  }
  if (compatibility === true || typeof compatibility === "object") {
    builtInProblems.push(
      ...collectCompatibilityProblems(
        document,
        compatibility === true ? {} : compatibility,
        { links: checkableLinks, renderedHtml }
      )
    );
  }
  if (deliverabilityOptions !== undefined) {
    const plainText = renderText(sourceDocument, {
      ...(renderOptions.customBlocks === undefined
        ? {}
        : { customBlocks: renderOptions.customBlocks }),
      ...(renderOptions.locale === undefined
        ? {}
        : { locale: renderOptions.locale }),
      ...(renderOptions.mergeTagSyntax === undefined
        ? {}
        : { mergeTagSyntax: renderOptions.mergeTagSyntax }),
      ...(renderOptions.persona === undefined
        ? {}
        : { persona: renderOptions.persona }),
      ...(renderOptions.sampleValues === undefined
        ? {}
        : { sampleValues: renderOptions.sampleValues }),
    });
    deliverabilityProblems.push(
      ...collectDeliverabilityProblems(document, deliverabilityOptions, {
        links: checkableLinks,
        plainText,
        reportedShorteners: reportedCompatibilityShorteners(
          builtInProblems,
          disabledChecks
        ),
        subject,
      })
    );
  }
  if (checkLinks !== undefined) {
    builtInProblems.push(
      ...(await collectBrokenLinkProblems(checkableLinks, checkLinks, signal))
    );
  }
  const customRuleProblems =
    rules !== undefined && rules.length > 0
      ? await runCustomRules(
          sourceDocument,
          document,
          renderedHtml,
          rules,
          renderOptions,
          signal
        )
      : [];
  return {
    brandAdvisories,
    builtInProblems,
    customRuleProblems,
    deliverabilityProblems,
  };
};

const translatableBlockField = (block: Block): string => {
  switch (block.type) {
    case "button":
    case "video": {
      return "label";
    }
    case "image": {
      return "alt";
    }
    case "table": {
      return "rows";
    }
    default: {
      return "content";
    }
  }
};

const findBlockLocation = (
  document: BlocksDocument,
  blockId: string
): { block: Block; columnId: string; rowId: string } | undefined => {
  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (block.id === blockId) {
          return { block, columnId: column.id, rowId: row.id };
        }
      }
    }
  }
  return undefined;
};

export const collectMissingTranslationProblems = (
  document: BlocksDocument,
  locale?: string
): Problem[] => {
  if (!document.translations) {
    return [];
  }
  const problems: Problem[] = [];
  const localesToCheck = locale ? [locale] : Object.keys(document.translations);
  for (const code of localesToCheck) {
    if (!Object.hasOwn(document.translations, code)) {
      continue;
    }
    const progress = countTranslationProgress(document, code);
    const missingCount =
      progress.missingBlockIds.length + (progress.missingPreheader ? 1 : 0);
    if (missingCount > 0) {
      const [firstBlockId] = progress.missingBlockIds;
      const located =
        !progress.missingPreheader && firstBlockId !== undefined
          ? findBlockLocation(document, firstBlockId)
          : undefined;
      let field = "content";
      if (progress.missingPreheader) {
        field = "preheader";
      } else if (located) {
        field = translatableBlockField(located.block);
      }
      problems.push({
        ...(located === undefined
          ? {}
          : {
              blockId: located.block.id,
              columnId: located.columnId,
              rowId: located.rowId,
            }),
        code: "missing-translation",
        field,
        message: `Translation "${code}" is missing ${missingCount} ${missingCount === 1 ? "field" : "fields"} (${progress.translated}/${progress.total} translated).`,
      });
    }
  }
  return problems;
};

const collectMissingFallbackProblems = (
  document: BlocksDocument
): Problem[] => {
  const problems: Problem[] = [];
  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (block.type !== "text" && block.type !== "heading") {
          continue;
        }
        const paragraphs =
          block.type === "heading"
            ? block.props.content.content
            : block.props.content.content.flatMap((node) =>
                node.type === "paragraph"
                  ? [node]
                  : node.content.map((item) => item.content[0])
              );
        for (const paragraph of paragraphs) {
          for (const inline of paragraph.content ?? []) {
            if (inline.type === "mergeTag" && !inline.attrs.fallback?.trim()) {
              problems.push({
                blockId: block.id,
                code: "missing-merge-tag-fallback",
                columnId: column.id,
                field: "content",
                mergeTag: inline.attrs.name,
                message: `Merge Tag "{{${inline.attrs.name}}}" has no fallback value.`,
                rowId: row.id,
                severity: "advisory",
              });
            }
          }
        }
      }
    }
  }
  return problems;
};

const collectV6GovernanceProblems = (
  loadedDocument: BlocksDocument,
  targetDocument: BlocksDocument,
  options: {
    locale?: string | undefined;
    requireMergeTagFallbacks?: boolean | undefined;
  }
): Problem[] => {
  const problems: Problem[] = [];
  if (
    isRtlLanguage(targetDocument.settings.language) &&
    targetDocument.settings.direction !== "rtl"
  ) {
    const canFixBaseSettings =
      !options.locale ||
      !loadedDocument.translations ||
      !Object.hasOwn(loadedDocument.translations, options.locale);
    problems.push({
      code: "rtl-direction-mismatch",
      field: "direction",
      ...(canFixBaseSettings
        ? {
            fix: {
              commands: [
                {
                  settings: { direction: "rtl" },
                  type: "updateEmailSettings",
                },
              ],
              label: "Set direction to RTL",
            },
          }
        : {}),
      message: `Language "${targetDocument.settings.language}" is written right-to-left, but email direction is not set to RTL.`,
    });
  }
  problems.push(
    ...collectMissingTranslationProblems(loadedDocument, options.locale)
  );
  if (options.requireMergeTagFallbacks) {
    problems.push(...collectMissingFallbackProblems(targetDocument));
  }
  return problems;
};

/**
 * Lists an email's Problems: first the email's settings, then each Block in
 * order, then the email as a whole, followed by optional Brand Check,
 * Can I email compatibility advisories, broken-link checks, and custom rules.
 * `document` is checked as `renderEmail` checks it, and the promise rejects
 * with the reason if it isn't an email Mailquilt accepts. It renders the email
 * to measure its HTML, unless `html` is given.
 */
const ATTR_VALUE = String.raw`(?:"(?<dq>[^"]*)"|'(?<sq>[^']*)'|(?<uq>[^\s"'=<>\u0060]+))`;
const HTML_LANG_ATTR = new RegExp(
  String.raw`<html\b[^>]*?(?<=[\s/])lang\s*=\s*${ATTR_VALUE}`,
  "iu"
);
const HTML_DIR_RTL_ATTR =
  /<(?:html|body)\b[^>]*?(?<=[\s/])dir\s*=\s*(?:"rtl"|'rtl'|rtl\b)/iu;
const HTML_IMG_TAG = /<img\b(?<attrs>[^>]*)>/giu;
const HTML_ANCHOR_TAG = /<a\b(?<attrs>[^>]*)>(?<inner>[\s\S]*?)<\/a>/giu;
const ATTR_SRC = new RegExp(
  String.raw`(?<=[\s/])src\s*=\s*${ATTR_VALUE}`,
  "iu"
);
const ATTR_ALT = new RegExp(
  String.raw`(?<=[\s/])alt\s*=\s*${ATTR_VALUE}`,
  "iu"
);
const ATTR_HREF = new RegExp(
  String.raw`(?<=[\s/])href\s*=\s*${ATTR_VALUE}`,
  "iu"
);
const ATTR_DECORATIVE =
  /(?<=[\s/])(?:role\s*=\s*(?:"presentation"|"none"|'presentation'|'none'|presentation\b|none\b)|aria-hidden\s*=\s*(?:"true"|'true'|true\b))/iu;

const attrValue = (match: RegExpExecArray | null): string =>
  (match?.groups?.dq ?? match?.groups?.sq ?? match?.groups?.uq ?? "").trim();

const collectHtmlImageProblems = (rawHtml: string): Problem[] => {
  const cleaned = stripNonRenderedHtmlElements(rawHtml);
  const problems: Problem[] = [];
  let reportedMissingAlt = false;
  let reportedMissingSrc = false;

  for (const match of cleaned.matchAll(HTML_IMG_TAG)) {
    const attrs = match.groups?.attrs ?? "";
    if (attrValue(ATTR_SRC.exec(attrs)) === "") {
      if (!reportedMissingSrc) {
        reportedMissingSrc = true;
        problems.push({
          code: "image-without-src",
          field: "html",
          message: "An <img> tag in the HTML has no src attribute.",
        });
      }
      continue;
    }
    const altMatch = ATTR_ALT.exec(attrs);
    const hasAltAttr = altMatch !== null;
    const isDecorative =
      (hasAltAttr && attrValue(altMatch) === "") || ATTR_DECORATIVE.test(attrs);
    if (!hasAltAttr && !isDecorative && !reportedMissingAlt) {
      reportedMissingAlt = true;
      problems.push({
        code: "image-without-alt",
        field: "html",
        message:
          "An Image has no alt text, so readers who can't see it, or whose email client blocks images, don't know what it shows.",
      });
    }
  }
  return problems;
};

const collectHtmlAnchorInfo = (
  rawHtml: string
): { links: string[]; problems: Problem[] } => {
  const cleaned = stripNonRenderedHtmlElements(rawHtml);
  const links: string[] = [];
  const problems: Problem[] = [];
  let reportedVague = false;
  let reportedPlaceholder = false;

  for (const match of cleaned.matchAll(HTML_ANCHOR_TAG)) {
    const attrs = match.groups?.attrs ?? "";
    const inner = match.groups?.inner ?? "";
    const href = attrValue(ATTR_HREF.exec(attrs));
    if (href === "") {
      continue;
    }
    links.push(href);
    if (!reportedPlaceholder && isPlaceholderUrl(href)) {
      reportedPlaceholder = true;
      problems.push({
        code: "placeholder-link",
        field: "html",
        message: `Link “${href}” points to a local or placeholder destination that won't work for recipients.`,
      });
    }
    if (reportedVague) {
      continue;
    }
    const visibleText = inner
      .replaceAll(/<[^>]+>/gu, " ")
      .replaceAll(/\s+/gu, " ")
      .trim();
    if (visibleText !== "" && isVague(visibleText)) {
      reportedVague = true;
      problems.push({
        code: "vague-link-text",
        field: "html",
        linkText: visibleText,
        message:
          "A link says only something like “click here”, which doesn't say where it goes to someone who hears or scans the email's links on their own.",
      });
    }
  }
  return { links, problems };
};

const collectHtmlSettingsProblems = (
  document: HtmlDocument,
  renderedHtml: string,
  knownTags: ReadonlySet<string> | undefined,
  subject?: string
): Problem[] => {
  const { settings } = document;
  const cleanedHtml = stripHtmlComments(renderedHtml);
  const htmlLang = attrValue(HTML_LANG_ATTR.exec(cleanedHtml));
  const effectiveLang = settings.language?.trim() || htmlLang || undefined;
  const problems: Problem[] = [];

  if ((settings.preheader ?? "").trim() === "") {
    problems.push({
      code: "empty-preheader",
      field: "preheader",
      message:
        "The email has no preheader, so inboxes show its first words after the subject instead.",
    });
  }
  if (effectiveLang === undefined) {
    problems.push({
      code: "no-language",
      field: "language",
      message:
        "The email has no language, so screen readers may read it in the wrong voice.",
    });
  }
  if (
    isRtlLanguage(effectiveLang) &&
    settings.direction !== "rtl" &&
    !HTML_DIR_RTL_ATTR.test(cleanedHtml)
  ) {
    problems.push({
      code: "rtl-direction-mismatch",
      field: "direction",
      message: `Language "${effectiveLang}" is written right-to-left, but email direction is not set to RTL.`,
    });
  }
  if (settings.plainText !== undefined && settings.plainText.trim() === "") {
    problems.push({
      code: "empty-plain-text",
      field: "plainText",
      message:
        "Custom plain text is empty, so text-only clients receive a blank message.",
    });
  }
  const tagFields = {
    language: settings.language,
    plainText: settings.plainText,
    preheader: settings.preheader,
    subject,
  };
  problems.push(
    ...unknownMergeTags(tagFields, knownTags),
    ...malformedMergeTags(tagFields)
  );
  return problems;
};

const shouldCollectLinks = (options: {
  readonly brand?: BrandCheckOptions | undefined;
  readonly checkLinks?: LinkChecker | undefined;
  readonly compatibility?: boolean | CompatibilityCheckOptions | undefined;
  readonly deliverability?: boolean | DeliverabilityCheckOptions | undefined;
  readonly trackingOverhead?: CheckTrackingOverhead | undefined;
}): boolean =>
  options.checkLinks !== undefined ||
  Boolean(options.brand?.allowedLinkDomains?.length) ||
  options.compatibility === true ||
  typeof options.compatibility === "object" ||
  resolveDeliverabilityOptions(options.deliverability) !== undefined ||
  nonNegativeFinite(options.trackingOverhead?.bytesPerTrackedLink) > 0;

const checkHtmlDocument = async (
  document: HtmlDocument,
  options: {
    brand?: BrandCheckOptions | undefined;
    checkLinks?: LinkChecker | undefined;
    compatibility?: boolean | CompatibilityCheckOptions | undefined;
    deliverability?: boolean | DeliverabilityCheckOptions | undefined;
    disabledChecks?: readonly ProblemCode[] | undefined;
    html?: string | undefined;
    mergeTags?: CheckEmailOptions["mergeTags"];
    renderOptions: RenderEmailOptions;
    rules?: readonly CheckRule[] | undefined;
    signal?: CheckAbortSignal | undefined;
    subject?: string | undefined;
    trackingOverhead?: CheckTrackingOverhead | undefined;
  }
): Promise<Problem[]> => {
  const {
    brand,
    checkLinks,
    compatibility,
    deliverability,
    disabledChecks,
    html,
    mergeTags,
    renderOptions,
    rules,
    signal,
    subject,
    trackingOverhead,
  } = options;
  const renderedHtml =
    html ?? (await renderLoadedDocument(document, renderOptions));
  // Inspect unsubstituted template HTML (stripped of comments) for Merge Tag
  // and unsubscribe checks so persona, sampleValues, and non-Handlebars
  // mergeTagSyntax never cause false-positive `no-unsubscribe-link` or
  // false-negative `unknown-merge-tag`.
  const inspectionHtml = stripHtmlComments(document.html);
  const knownTags = mergeTags
    ? new Set(mergeTags.map(({ name }) => name))
    : undefined;
  const deliverabilityOptions = resolveDeliverabilityOptions(deliverability);
  const checkableLinks = shouldCollectLinks({
    brand,
    checkLinks,
    compatibility,
    deliverability,
    trackingOverhead,
  })
    ? collectHtmlCheckableLinks(renderedHtml)
    : [];
  const extraBytes = estimateTrackingOverheadBytes(
    trackingOverhead,
    renderedHtml,
    checkableLinks
  );
  const anchors = collectHtmlAnchorInfo(inspectionHtml);
  const builtInProblems: Problem[] = [
    ...collectHtmlSettingsProblems(document, renderedHtml, knownTags, subject),
    ...collectHtmlImageProblems(renderedHtml),
    ...anchors.problems,
    ...unknownMergeTags(
      { html: inspectionHtml },
      knownTags,
      undefined,
      HTML_RAW_FIELDS
    ),
    ...malformedMergeTags({ html: inspectionHtml }, HTML_RAW_FIELDS),
    ...checkHtmlSizeProblem(renderedHtml, brand?.maxHtmlKilobytes, extraBytes),
    ...checkStyleSizeProblem(renderedHtml, true),
    ...missingUnsubscribeProblem(
      mergeTags,
      anchors.links,
      anchors.links,
      document.settings.plainText
    ),
  ];

  const brandAdvisories: Problem[] = [];
  if (brand !== undefined) {
    const htmlBodyText = htmlToPlainText(renderedHtml, { includeLinks: false });
    const combinedText =
      document.settings.plainText === undefined
        ? htmlBodyText
        : `${htmlBodyText}\n${renderText(document, renderOptions)}`;
    builtInProblems.push(
      ...collectHtmlBrandProblems(
        document.settings.preheader,
        combinedText,
        brand,
        checkableLinks,
        subject
      )
    );
    brandAdvisories.push(
      ...collectHtmlSelfHostedSocialIconAdvisories(brand, renderedHtml)
    );
  }
  if (compatibility === true || typeof compatibility === "object") {
    builtInProblems.push(
      ...collectHtmlCompatibilityProblems(
        renderedHtml,
        compatibility === true ? {} : compatibility,
        checkableLinks
      )
    );
  }
  const deliverabilityProblems =
    deliverabilityOptions === undefined
      ? []
      : collectHtmlDeliverabilityProblems(renderedHtml, deliverabilityOptions, {
          links: checkableLinks,
          reportedShorteners: reportedCompatibilityShorteners(
            builtInProblems,
            disabledChecks
          ),
          subject,
        });
  if (checkLinks !== undefined) {
    builtInProblems.push(
      ...(await collectBrokenLinkProblems(checkableLinks, checkLinks, signal))
    );
  }
  const customRuleProblems =
    rules !== undefined && rules.length > 0
      ? await runCustomRules(
          document,
          document,
          renderedHtml,
          rules,
          renderOptions,
          signal
        )
      : [];
  return [
    ...filterDisabledProblems(builtInProblems, disabledChecks),
    ...brandAdvisories,
    ...deliverabilityProblems,
    ...customRuleProblems,
  ];
};

const remapProblemFix = (
  fix: Problem["fix"],
  expandedRowSourceIds: ReadonlyMap<string, string>
): Problem["fix"] => {
  if (!fix) {
    return undefined;
  }
  return {
    ...fix,
    commands: fix.commands.map((cmd) => {
      if (!("rowId" in cmd)) {
        return cmd;
      }
      const sourceId = expandedRowSourceIds.get(cmd.rowId);
      return sourceId === undefined ? cmd : { ...cmd, rowId: sourceId };
    }),
  };
};

const remapExpandedLoopProblems = (
  problems: Problem[],
  expandedRowSourceIds: ReadonlyMap<string, string> | undefined
): Problem[] => {
  if (!expandedRowSourceIds || expandedRowSourceIds.size === 0) {
    return problems;
  }
  const remapped: Problem[] = [];
  const seenExpanded = new Set<string>();
  for (const problem of problems) {
    const nextFix = remapProblemFix(problem.fix, expandedRowSourceIds);
    const sourceRowId =
      problem.rowId === undefined
        ? undefined
        : expandedRowSourceIds.get(problem.rowId);
    if (sourceRowId === undefined) {
      remapped.push(
        nextFix === undefined ? problem : { ...problem, fix: nextFix }
      );
      continue;
    }
    const mapped: Problem = {
      ...problem,
      ...(nextFix === undefined ? {} : { fix: nextFix }),
      rowId: sourceRowId,
    };
    const key = `${mapped.code}:${mapped.customCode ?? ""}:${mapped.rowId ?? ""}:${mapped.columnId ?? ""}:${mapped.blockId ?? ""}:${mapped.field ?? ""}:${mapped.mergeTag ?? ""}:${mapped.message}`;
    if (seenExpanded.has(key)) {
      continue;
    }
    seenExpanded.add(key);
    remapped.push(mapped);
  }
  return remapped;
};

/**
 * Runs pre-flight checks on a Format `v7` email (`BlocksDocument` or
 * `HtmlDocument`), returning accessibility, size, Merge Tag, Brand Check,
 * broken-link, custom-rule, and optional Can I email compatibility findings.
 *
 * Pass a pre-rendered `html` string to avoid compiling the email twice. When
 * `compatibility` is enabled, client advisories carry `severity: "advisory"`;
 * filter on `p.severity !== "advisory"` when gating a send or CI check.
 *
 * @param document - Mailquilt email document (`BlocksDocument`, `HtmlDocument`, or older `v1`–`v6` JSON).
 * @param options - Optional pre-rendered `html`, `mergeTags`, `brand`, `compatibility`, `checkLinks`, `rules`, `signal`, and rendering options.
 * @returns Array of structured `Problem` findings.
 * @throws {MailquiltError} Rejects with a typed `MailquiltError` if `document` fails `loadDocument()`.
 * @example
 * ```ts
 * const html = await renderEmail(savedEmail);
 * const findings = await checkEmail(savedEmail, { html, compatibility: true });
 * const blocking = findings.filter((p) => p.severity !== "advisory");
 * ```
 */
const collectBlocksProblems = (
  localizedDocument: BlocksDocument,
  targetDocument: BlocksDocument,
  options: {
    readonly customBlocks: ReadonlyMap<string, CustomBlockDefinition>;
    readonly knownTags: ReadonlySet<string> | undefined;
    readonly persona: RenderEmailOptions["persona"];
    readonly subject: string | undefined;
  }
): {
  desktopLinks: string[];
  personaTemplate: ReturnType<typeof collectPersonaTemplateChecks> | undefined;
  phoneLinks: string[];
  problems: Problem[];
} => {
  const { customBlocks, knownTags, persona, subject } = options;
  const { rows, settings } = targetDocument;
  const style = settings.style ?? {};
  const problems = settingsProblems(
    persona ? localizedDocument.settings : settings,
    knownTags,
    subject
  );
  const desktopLinks: string[] = [];
  const phoneLinks: string[] = [];
  for (const row of rows) {
    problems.push(
      ...collectRowProblems(
        row,
        settings,
        style,
        persona ? undefined : knownTags,
        desktopLinks,
        phoneLinks,
        customBlocks
      )
    );
  }
  const personaTemplate = persona
    ? collectPersonaTemplateChecks(localizedDocument, knownTags, persona.values)
    : undefined;
  if (personaTemplate) {
    problems.push(...personaTemplate.tagProblems);
  }
  return { desktopLinks, personaTemplate, phoneLinks, problems };
};

export const checkEmail = async (
  document: unknown,
  options: CheckEmailOptions = {}
): Promise<Problem[]> => {
  const {
    brand,
    checkLinks,
    compatibility,
    deliverability,
    disabledChecks,
    html,
    mergeTags,
    requireMergeTagFallbacks,
    rules,
    signal,
    subject,
    trackingOverhead,
    ...renderOptions
  } = options;
  const loaded = loadDocument(document);
  if (!loaded.ok) {
    throw new MailquiltError(loaded.code, loaded.reason);
  }
  if (isHtmlDocument(loaded.document)) {
    return await checkHtmlDocument(loaded.document, {
      brand,
      checkLinks,
      compatibility,
      deliverability,
      disabledChecks,
      html,
      mergeTags,
      renderOptions,
      rules,
      signal,
      subject,
      trackingOverhead,
    });
  }
  const { document: localizedDocument } = prepareDynamicDocument(
    loaded.document,
    { locale: renderOptions.locale }
  );
  const { persona } = renderOptions;
  const preparedPersona = persona
    ? prepareDynamicDocument(loaded.document, {
        locale: renderOptions.locale,
        persona,
      })
    : undefined;
  const targetDocument = preparedPersona?.document ?? localizedDocument;
  const expandedRowSourceIds = preparedPersona?.expandedRowSourceIds;
  const knownTags = mergeTags
    ? new Set(mergeTags.map(({ name }) => name))
    : undefined;
  const customBlocks = resolveCustomBlockMap(
    renderOptions.customBlocks,
    BUILTIN_CUSTOM_BLOCKS
  );
  const { desktopLinks, personaTemplate, phoneLinks, problems } =
    collectBlocksProblems(localizedDocument, targetDocument, {
      customBlocks,
      knownTags,
      persona,
      subject,
    });
  const renderedHtml =
    html ?? (await renderLoadedDocument(loaded.document, renderOptions));
  const effectiveSyntax =
    renderOptions.mergeTagSyntax ?? localizedDocument.settings.mergeTagSyntax;
  const checkableLinks = shouldCollectLinks({
    brand,
    checkLinks,
    compatibility,
    deliverability,
    trackingOverhead,
  })
    ? collectCheckableLinks(targetDocument, writtenLinksIn, linksIn)
    : [];
  const extraBytes = estimateTrackingOverheadBytes(
    trackingOverhead,
    renderedHtml,
    checkableLinks
  );
  problems.push(
    ...collectUnsupportedDynamicSyntaxProblems(
      localizedDocument,
      effectiveSyntax
    ),
    ...checkHtmlSizeProblem(renderedHtml, brand?.maxHtmlKilobytes, extraBytes),
    ...checkStyleSizeProblem(renderedHtml),
    ...missingUnsubscribeProblem(
      mergeTags,
      personaTemplate ? personaTemplate.desktopLinks : desktopLinks,
      personaTemplate ? personaTemplate.phoneLinks : phoneLinks,
      localizedDocument.settings.plainText
    ),
    ...collectV6GovernanceProblems(loaded.document, localizedDocument, {
      locale: renderOptions.locale,
      requireMergeTagFallbacks,
    })
  );
  const {
    brandAdvisories,
    builtInProblems,
    customRuleProblems,
    deliverabilityProblems,
  } = await collectExtendedProblems(
    loaded.document,
    targetDocument,
    renderedHtml,
    customBlocks,
    {
      brand,
      checkableLinks,
      checkLinks,
      compatibility,
      deliverability,
      disabledChecks,
      hasSuppliedHtml: html !== undefined,
      renderOptions,
      rules,
      signal,
      subject,
    }
  );
  const filteredBuiltIn = filterDisabledProblems(
    [...problems, ...builtInProblems],
    disabledChecks
  );
  return remapExpandedLoopProblems(
    [
      ...filteredBuiltIn,
      ...brandAdvisories,
      ...deliverabilityProblems,
      ...customRuleProblems,
    ],
    expandedRowSourceIds
  );
};
