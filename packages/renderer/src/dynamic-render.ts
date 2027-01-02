import {
  evaluateCondition,
  evaluateLoopItems,
  formatMergeTag,
  resolveDocumentLocale,
  resolvePathValue,
} from "@mailquilt/core";
import type {
  Block,
  BlocksDocument,
  ConditionRule,
  DisplayCondition,
  MergeTagSyntax,
  RichTextParagraph,
  Row,
  RowLoop,
  TestPersona,
} from "@mailquilt/core";
import {
  isAllowedImageSrc,
  isAllowedLinkHref,
  MERGE_TAG,
} from "@mailquilt/core/internal";

import { decodeHtmlAttributeEntities } from "./escape.js";

const MERGE_TAGS_GLOBAL = new RegExp(MERGE_TAG.source, "gu");

/** Summary of how a `TestPersona` affected dynamic Rows and Blocks during rendering. */
export interface PersonaEvaluationSummary {
  /** Number of conditional Rows omitted because their `condition` evaluated to `false`. */
  readonly hiddenRows: number;
  /** Number of conditional Blocks omitted because their `condition` evaluated to `false`. */
  readonly hiddenBlocks: number;
  /** Total number of Row instances expanded from repeating `loop` Rows. */
  readonly expandedLoopItems: number;
}

export interface DynamicWrapperPair {
  readonly close: string;
  readonly open: string;
}

// oxlint-disable-next-line no-control-regex -- Intentionally stripping ASCII control chars from ESP condition literals.
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/gu;

const stripHtmlAndControl = (value: string) =>
  value.replaceAll(CONTROL_CHARS, "").replaceAll(/[<>]/gu, "");

const stripUntilFixed = (value: string, pattern: RegExp): string => {
  let current = value;
  for (;;) {
    const next = current.replaceAll(pattern, "");
    if (next === current) {
      return current;
    }
    current = next;
  }
};

const formatLiquidOperand = (
  value: string | number | boolean | undefined
): string => {
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  // Liquid does not support backslash escaping inside string literals; choose
  // the outer quote first, then strip delimiters to a fixed point so nested or
  // quote-split sequences cannot reconstruct Liquid/Mustache tags.
  const base = stripHtmlAndControl(String(value ?? ""));
  const useSingle = base.includes('"') && !base.includes("'");
  const withoutQuote = useSingle ? base : base.replaceAll('"', "");
  const cleaned = stripUntilFixed(withoutQuote, /\{\{|\}\}|\{%|%\}/gu);
  return useSingle ? `'${cleaned}'` : `"${cleaned}"`;
};

const formatJinjaOperand = (
  value: string | number | boolean | undefined
): string => {
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  const escaped = String(value ?? "")
    .replaceAll(CONTROL_CHARS, "")
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("<", "\\x3c")
    .replaceAll(">", "\\x3e")
    .replaceAll("%", "\\x25")
    .replaceAll("{", "\\x7b")
    .replaceAll("}", "\\x7d");
  return `"${escaped}"`;
};

const formatHandlebarsOperand = (
  value: string | number | boolean | undefined
): string => {
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  const cleaned = stripUntilFixed(
    stripHtmlAndControl(String(value ?? "")),
    /\{\{|\}\}/gu
  )
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"');
  return `"${cleaned}"`;
};

const formatMailchimpOperand = (
  value: string | number | boolean | undefined
): string => stripHtmlAndControl(String(value ?? "")).replaceAll(/[|*]/gu, "");

const formatLiquidRule = (rule: ConditionRule): string => {
  switch (rule.operator) {
    case "exists": {
      return rule.field;
    }
    case "notExists": {
      return `${rule.field} == blank`;
    }
    case "equals": {
      return `${rule.field} == ${formatLiquidOperand(rule.value)}`;
    }
    case "notEquals": {
      return `${rule.field} != ${formatLiquidOperand(rule.value)}`;
    }
    case "contains": {
      return `${rule.field} contains ${formatLiquidOperand(rule.value)}`;
    }
    case "notContains": {
      return `not (${rule.field} contains ${formatLiquidOperand(rule.value)})`;
    }
    case "gt": {
      return `${rule.field} > ${formatLiquidOperand(rule.value)}`;
    }
    case "lt": {
      return `${rule.field} < ${formatLiquidOperand(rule.value)}`;
    }
    default: {
      return rule.field;
    }
  }
};

const formatJinjaRule = (rule: ConditionRule): string => {
  switch (rule.operator) {
    case "exists": {
      return rule.field;
    }
    case "notExists": {
      return `not ${rule.field}`;
    }
    case "equals": {
      return `${rule.field} == ${formatJinjaOperand(rule.value)}`;
    }
    case "notEquals": {
      return `${rule.field} != ${formatJinjaOperand(rule.value)}`;
    }
    case "contains": {
      return `${formatJinjaOperand(rule.value)} in ${rule.field}`;
    }
    case "notContains": {
      return `${formatJinjaOperand(rule.value)} not in ${rule.field}`;
    }
    case "gt": {
      return `${rule.field} > ${formatJinjaOperand(rule.value)}`;
    }
    case "lt": {
      return `${rule.field} < ${formatJinjaOperand(rule.value)}`;
    }
    default: {
      return rule.field;
    }
  }
};

const formatHandlebarsRule = (rule: ConditionRule): string => {
  switch (rule.operator) {
    case "exists": {
      return rule.field;
    }
    case "notExists": {
      return `(not ${rule.field})`;
    }
    case "equals": {
      return `(eq ${rule.field} ${formatHandlebarsOperand(rule.value)})`;
    }
    case "notEquals": {
      return `(ne ${rule.field} ${formatHandlebarsOperand(rule.value)})`;
    }
    case "contains": {
      return `(contains ${rule.field} ${formatHandlebarsOperand(rule.value)})`;
    }
    case "notContains": {
      return `(not (contains ${rule.field} ${formatHandlebarsOperand(rule.value)}))`;
    }
    case "gt": {
      return `(gt ${rule.field} ${formatHandlebarsOperand(rule.value)})`;
    }
    case "lt": {
      return `(lt ${rule.field} ${formatHandlebarsOperand(rule.value)})`;
    }
    default: {
      return rule.field;
    }
  }
};

const formatLiquidConditionWrapper = (
  condition: DisplayCondition
): DynamicWrapperPair => {
  const notContainsRules = condition.rules.filter(
    (rule) => rule.operator === "notContains"
  );
  const otherRules = condition.rules.filter(
    (rule) => rule.operator !== "notContains"
  );
  if (notContainsRules.length === 0) {
    const joiner = condition.match === "all" ? " and " : " or ";
    const expr = condition.rules.map(formatLiquidRule).join(joiner);
    return { close: "{% endif %}", open: `{% if ${expr} %}` };
  }
  if (condition.rules.length === 1) {
    const only = notContainsRules[0] as ConditionRule;
    return {
      close: "{% endunless %}",
      open: `{% unless ${only.field} contains ${formatLiquidOperand(only.value)} %}`,
    };
  }
  if (condition.match === "all") {
    const opens: string[] = [];
    const closes: string[] = [];
    if (otherRules.length > 0) {
      opens.push(`{% if ${otherRules.map(formatLiquidRule).join(" and ")} %}`);
      closes.unshift("{% endif %}");
    }
    for (const rule of notContainsRules) {
      opens.push(
        `{% unless ${rule.field} contains ${formatLiquidOperand(rule.value)} %}`
      );
      closes.unshift("{% endunless %}");
    }
    return { close: closes.join(""), open: opens.join("") };
  }
  // Standard Liquid has no unary `not` or parentheses in `{% if %}`, so a
  // compound `match: "any"` combining `notContains` evaluates via a guard flag.
  const parts: string[] = ["{% assign __mq_cond = false %}"];
  if (otherRules.length > 0) {
    parts.push(
      `{% if ${otherRules.map(formatLiquidRule).join(" or ")} %}{% assign __mq_cond = true %}{% endif %}`
    );
  }
  for (const rule of notContainsRules) {
    parts.push(
      `{% unless ${rule.field} contains ${formatLiquidOperand(rule.value)} %}{% assign __mq_cond = true %}{% endunless %}`
    );
  }
  parts.push("{% if __mq_cond %}");
  return { close: "{% endif %}", open: parts.join("") };
};

const normalizeWrapperPair = (
  pair: DynamicWrapperPair | undefined
): DynamicWrapperPair | undefined => {
  if (
    !pair ||
    typeof pair.open !== "string" ||
    typeof pair.close !== "string" ||
    pair.open.trim().length === 0 ||
    pair.close.trim().length === 0
  ) {
    return undefined;
  }
  return { close: pair.close, open: pair.open };
};

/** Formats opening and closing ESP tags for a structured DisplayCondition. */
export const formatConditionWrapper = (
  condition: DisplayCondition,
  syntax: MergeTagSyntax
): DynamicWrapperPair | undefined => {
  if (typeof syntax !== "string") {
    return typeof syntax.formatCondition === "function"
      ? normalizeWrapperPair(syntax.formatCondition(condition))
      : undefined;
  }
  const joiner = condition.match === "all" ? " and " : " or ";
  switch (syntax) {
    case "liquid": {
      return formatLiquidConditionWrapper(condition);
    }
    case "jinja": {
      const expr = condition.rules.map(formatJinjaRule).join(joiner);
      return { close: "{% endif %}", open: `{% if ${expr} %}` };
    }
    case "mailchimp": {
      const [first] = condition.rules;
      if (!first) {
        return undefined;
      }
      const field = first.field.toUpperCase();
      if (first.operator === "notExists") {
        return { close: "*|END:IF|*", open: `*|IFNOT:${field}|*` };
      }
      if (first.operator === "equals" && first.value !== undefined) {
        return {
          close: "*|END:IF|*",
          open: `*|IF:${field}=${formatMailchimpOperand(first.value)}|*`,
        };
      }
      return { close: "*|END:IF|*", open: `*|IF:${field}|*` };
    }
    default: {
      if (condition.rules.length === 1) {
        const only = condition.rules[0] as ConditionRule;
        if (only.operator === "notExists") {
          return { close: "{{/unless}}", open: `{{#unless ${only.field}}}` };
        }
        return {
          close: "{{/if}}",
          open: `{{#if ${formatHandlebarsRule(only)}}}`,
        };
      }
      const fn = condition.match === "all" ? "and" : "or";
      const expr = condition.rules.map(formatHandlebarsRule).join(" ");
      return { close: "{{/if}}", open: `{{#if (${fn} ${expr})}}` };
    }
  }
};

/** Formats opening and closing ESP tags for a structured RowLoop. */
export const formatLoopWrapper = (
  loop: RowLoop,
  syntax: MergeTagSyntax
): DynamicWrapperPair | undefined => {
  if (typeof syntax !== "string") {
    return typeof syntax.formatLoop === "function"
      ? normalizeWrapperPair(syntax.formatLoop(loop))
      : undefined;
  }
  switch (syntax) {
    case "liquid":
    case "jinja": {
      return {
        close: "{% endfor %}",
        open: `{% for ${loop.itemAlias} in ${loop.collection} %}`,
      };
    }
    case "handlebars": {
      return {
        close: "{{/each}}",
        open: `{{#each ${loop.collection} as |${loop.itemAlias}|}}`,
      };
    }
    case "mailchimp": {
      return undefined;
    }
    default: {
      return undefined;
    }
  }
};

/** Rewrites plain `{{name}}` tokens in a string to a non-default ESP syntax. */
export const rewriteMergeTagsInString = (
  text: string,
  syntax: MergeTagSyntax | undefined
): string => {
  if (!syntax || syntax === "handlebars" || !MERGE_TAG.test(text)) {
    return text;
  }
  return text.replaceAll(MERGE_TAGS_GLOBAL, (tag) =>
    formatMergeTag(tag.slice(2, -2).trim(), { syntax })
  );
};

const escapeHtmlSample = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

export type SampleSubstitutionContext = "html" | "image" | "link" | "plain";

const lookupPersonaValue = (
  values: Record<string, unknown>,
  name: string
): string | undefined => {
  const resolved = resolvePathValue(values, name);
  if (resolved === undefined || resolved === null) {
    return undefined;
  }
  return typeof resolved === "string" ||
    typeof resolved === "number" ||
    typeof resolved === "boolean"
    ? String(resolved)
    : undefined;
};

const lookupSampleValue = (
  sampleValues: Readonly<Record<string, string>>,
  name: string
): string | undefined => {
  if (!Object.hasOwn(sampleValues, name)) {
    return undefined;
  }
  const sample = sampleValues[name];
  return typeof sample === "string" ? sample : undefined;
};

const substituteWithLookup = (
  text: string,
  lookup: (name: string) => string | undefined,
  context: SampleSubstitutionContext = "plain"
): string => {
  if (!MERGE_TAG.test(text)) {
    return text;
  }
  const replaced = text.replaceAll(MERGE_TAGS_GLOBAL, (tag) => {
    const resolved = lookup(tag.slice(2, -2).trim());
    if (resolved === undefined) {
      return tag;
    }
    return context === "html" ? escapeHtmlSample(resolved) : resolved;
  });
  if (context === "link" && !isAllowedLinkHref(replaced.trim())) {
    return text;
  }
  if (context === "image" && !isAllowedImageSrc(replaced.trim())) {
    return text;
  }
  return replaced;
};

const LINK_HTML_ATTRS = new Set(["action", "formaction", "href", "xlink:href"]);
const IMAGE_HTML_ATTRS = new Set(["background", "poster", "src"]);
const RAW_TEXT_TAGS = new Set([
  "iframe",
  "noembed",
  "noframes",
  "script",
  "style",
  "xmp",
]);
const RCDATA_TAGS = new Set(["textarea", "title"]);
const ASCII_LETTER = /^[A-Za-z]$/u;
const TAG_NAME_CHAR = /^[A-Za-z\d:-]$/u;
const MSO_REVEALED_OPEN = /<!--\[if\b[^<>]*?\]><!-->/iuy;
const MSO_HIDDEN_OPEN = /<!--\[if\b[^<>]*?\]>/iuy;
const MSO_CLOSE = /<!--<!\[endif\]-->/iuy;
const MSO_HIDDEN_END = /<!\[endif\]-->|--!?>/giu;

const isAsciiWhitespace = (ch: string | undefined): boolean =>
  ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";

const substituteUrlAttributeValue = (
  rawValue: string,
  lookup: (name: string) => string | undefined,
  urlContext: "image" | "link"
): string | undefined => {
  const decodedRaw = decodeHtmlAttributeEntities(rawValue);
  const candidate = substituteWithLookup(decodedRaw, lookup, "plain");
  if (candidate === decodedRaw) {
    return undefined;
  }
  const trimmed = candidate.trim();
  const allowed =
    urlContext === "link"
      ? isAllowedLinkHref(trimmed)
      : isAllowedImageSrc(trimmed);
  if (!allowed) {
    return undefined;
  }
  // Substitute only the Merge Tag tokens inside `rawValue` so existing HTML
  // entities like `&amp;` in query strings are preserved without double-escaping.
  return substituteWithLookup(rawValue, lookup, "html");
};

const substituteAttributeValue = (
  lowerName: string,
  rawValue: string,
  lookup: (name: string) => string | undefined
): string | undefined => {
  if (!MERGE_TAG.test(rawValue)) {
    return undefined;
  }
  if (LINK_HTML_ATTRS.has(lowerName)) {
    return substituteUrlAttributeValue(rawValue, lookup, "link");
  }
  if (IMAGE_HTML_ATTRS.has(lowerName)) {
    return substituteUrlAttributeValue(rawValue, lookup, "image");
  }
  const substituted = substituteWithLookup(rawValue, lookup, "html");
  return substituted === rawValue ? undefined : substituted;
};

const findHtmlCommentClose = (html: string, from: number): number => {
  const normal = html.indexOf("-->", from);
  const bang = html.indexOf("--!>", from);
  if (normal === -1 && bang === -1) {
    return html.length;
  }
  if (bang !== -1 && (normal === -1 || bang < normal)) {
    return bang + 4;
  }
  return normal + 3;
};

const scanHtmlComment = (
  html: string,
  lt: number
): { end: number; kind: "mso-hidden" | "verbatim" } => {
  MSO_REVEALED_OPEN.lastIndex = lt;
  const revealed = MSO_REVEALED_OPEN.exec(html);
  if (revealed) {
    return { end: lt + revealed[0].length, kind: "verbatim" };
  }
  MSO_HIDDEN_OPEN.lastIndex = lt;
  const hidden = MSO_HIDDEN_OPEN.exec(html);
  if (hidden) {
    return { end: lt + hidden[0].length, kind: "mso-hidden" };
  }
  MSO_CLOSE.lastIndex = lt;
  const msoClose = MSO_CLOSE.exec(html);
  if (msoClose) {
    return { end: lt + msoClose[0].length, kind: "verbatim" };
  }
  // HTML5 abrupt comment closures (`<!-->` and `<!--->`) must be handled before
  // searching for `-->` / `--!>` from `lt + 4`.
  if (html.startsWith("<!-->", lt)) {
    return { end: lt + 5, kind: "verbatim" };
  }
  if (html.startsWith("<!--->", lt)) {
    return { end: lt + 6, kind: "verbatim" };
  }
  return { end: findHtmlCommentClose(html, lt + 4), kind: "verbatim" };
};

const readUnquotedAttrValue = (html: string, start: number): number => {
  let pos = start;
  while (pos < html.length) {
    const ch = html[pos] as string;
    if (isAsciiWhitespace(ch) || ch === ">") {
      break;
    }
    if (ch === "/" && html[pos + 1] === ">") {
      break;
    }
    // Keep `{{ ... }}` tokens (including internal spaces like `{{ cta }}`) whole.
    if (ch === "{" && html[pos + 1] === "{") {
      const closeBraces = html.indexOf("}}", pos + 2);
      if (closeBraces !== -1) {
        const inner = html.slice(pos + 2, closeBraces);
        if (!/[{}>\r\n]/u.test(inner)) {
          pos = closeBraces + 2;
          continue;
        }
      }
    }
    pos += 1;
  }
  return pos;
};

const scanTagNameEnd = (html: string, lt: number): number => {
  if (!ASCII_LETTER.test(html[lt + 1] ?? "")) {
    return -1;
  }
  let pos = lt + 2;
  while (pos < html.length && TAG_NAME_CHAR.test(html[pos] as string)) {
    pos += 1;
  }
  const afterName = html[pos];
  return afterName === undefined ||
    isAsciiWhitespace(afterName) ||
    afterName === "/" ||
    afterName === ">"
    ? pos
    : -1;
};

const skipAsciiWhitespace = (html: string, start: number): number => {
  let pos = start;
  while (pos < html.length && isAsciiWhitespace(html[pos])) {
    pos += 1;
  }
  return pos;
};

const readAttrNameEnd = (html: string, start: number): number => {
  let pos = start;
  // Per HTML5 §13.2.5.32, a leading `=` in before-attribute-name state becomes
  // part of the attribute name rather than an empty-named value separator.
  if (html[pos] === "=") {
    pos += 1;
  }
  while (pos < html.length) {
    const ch = html[pos] as string;
    if (isAsciiWhitespace(ch) || ch === "=" || ch === "/" || ch === ">") {
      break;
    }
    pos += 1;
  }
  return pos;
};

const scanAndSubstituteHtmlTag = (
  html: string,
  lt: number,
  lookup: (name: string) => string | undefined
): { end: number; html: string; tagName: string } | undefined => {
  const nameEnd = scanTagNameEnd(html, lt);
  if (nameEnd === -1) {
    return undefined;
  }
  const tagName = html.slice(lt + 1, nameEnd).toLowerCase();
  let pos = nameEnd;
  let out = html.slice(lt, pos);
  while (pos < html.length) {
    const leadStart = pos;
    while (
      pos < html.length &&
      (isAsciiWhitespace(html[pos]) || html[pos] === "/")
    ) {
      pos += 1;
    }
    if (pos >= html.length) {
      return { end: html.length, html: out + html.slice(leadStart), tagName };
    }
    if (html[pos] === ">") {
      return {
        end: pos + 1,
        html: `${out}${html.slice(leadStart, pos + 1)}`,
        tagName,
      };
    }
    const attrNameStart = pos;
    pos = readAttrNameEnd(html, attrNameStart);
    const name = html.slice(attrNameStart, pos);
    const assignPos = skipAsciiWhitespace(html, pos);
    if (html[assignPos] !== "=") {
      out += html.slice(leadStart, pos);
      continue;
    }
    const valStart = skipAsciiWhitespace(html, assignPos + 1);
    const quote =
      html[valStart] === '"' || html[valStart] === "'"
        ? html[valStart]
        : undefined;
    let rawValue: string;
    let valEnd: number;
    if (quote === undefined) {
      valEnd = readUnquotedAttrValue(html, valStart);
      rawValue = html.slice(valStart, valEnd);
    } else {
      const endQuote = html.indexOf(quote, valStart + 1);
      if (endQuote === -1) {
        return { end: html.length, html: out + html.slice(leadStart), tagName };
      }
      rawValue = html.slice(valStart + 1, endQuote);
      valEnd = endQuote + 1;
    }
    const replaced = substituteAttributeValue(
      name.toLowerCase(),
      rawValue,
      lookup
    );
    if (replaced === undefined) {
      out += html.slice(leadStart, valEnd);
    } else {
      // Always quote unquoted attributes after substitution and escape any
      // pre-existing `"` from the template so the value cannot break out.
      const outQuote = quote ?? '"';
      const serialized =
        quote === undefined ? replaced.replaceAll('"', "&quot;") : replaced;
      out += `${html.slice(leadStart, valStart)}${outQuote}${serialized}${outQuote}`;
    }
    pos = valEnd;
  }
  return { end: html.length, html: out, tagName };
};

const findClosingRawTag = (
  html: string,
  from: number,
  tagName: string
): { contentEnd: number; end: number } | undefined => {
  const closePattern = new RegExp(
    `</${tagName}(?=[ \\t\\n\\r\\f/>])[^>]*>`,
    "giu"
  );
  closePattern.lastIndex = from;
  const match = closePattern.exec(html);
  return match
    ? { contentEnd: match.index, end: match.index + match[0].length }
    : undefined;
};

const substituteHtmlWithLookup = (
  html: string,
  lookup: (name: string) => string | undefined
): string => {
  if (!MERGE_TAG.test(html)) {
    return html;
  }
  let result = "";
  let lastIndex = 0;
  let pos = 0;
  while (pos < html.length) {
    const lt = html.indexOf("<", pos);
    if (lt === -1) {
      break;
    }
    if (html.startsWith("<!--", lt)) {
      const comment = scanHtmlComment(html, lt);
      if (lt > lastIndex) {
        result += substituteWithLookup(
          html.slice(lastIndex, lt),
          lookup,
          "html"
        );
      }
      if (comment.kind === "mso-hidden") {
        // Bound hidden Outlook conditional scanning to its closing marker so
        // an unclosed quote inside MSO markup cannot swallow real body links.
        MSO_HIDDEN_END.lastIndex = comment.end;
        const endMatch = MSO_HIDDEN_END.exec(html);
        const closeStart = endMatch ? endMatch.index : html.length;
        const closeEnd = endMatch
          ? endMatch.index + endMatch[0].length
          : html.length;
        result += html.slice(lt, comment.end);
        result += substituteHtmlWithLookup(
          html.slice(comment.end, closeStart),
          lookup
        );
        result += html.slice(closeStart, closeEnd);
        lastIndex = closeEnd;
        pos = closeEnd;
        continue;
      }
      result += html.slice(lt, comment.end);
      lastIndex = comment.end;
      pos = comment.end;
      continue;
    }
    const scannedTag = scanAndSubstituteHtmlTag(html, lt, lookup);
    if (!scannedTag) {
      pos = lt + 1;
      continue;
    }
    if (lt > lastIndex) {
      result += substituteWithLookup(html.slice(lastIndex, lt), lookup, "html");
    }
    result += scannedTag.html;
    if (
      RAW_TEXT_TAGS.has(scannedTag.tagName) ||
      RCDATA_TAGS.has(scannedTag.tagName)
    ) {
      const closing = findClosingRawTag(
        html,
        scannedTag.end,
        scannedTag.tagName
      );
      const contentEnd = closing ? closing.contentEnd : html.length;
      const bodySlice = html.slice(scannedTag.end, contentEnd);
      result += RCDATA_TAGS.has(scannedTag.tagName)
        ? substituteWithLookup(bodySlice, lookup, "html")
        : bodySlice;
      if (closing) {
        result += html.slice(closing.contentEnd, closing.end);
      }
      const nextPos = closing ? closing.end : html.length;
      lastIndex = nextPos;
      pos = nextPos;
      continue;
    }
    lastIndex = scannedTag.end;
    pos = scannedTag.end;
  }
  if (lastIndex < html.length) {
    result += substituteWithLookup(html.slice(lastIndex), lookup, "html");
  }
  return result;
};

/**
 * Substitutes `{{tag}}` placeholders inside raw HTML (`HtmlDocument` or HTML
 * Block), validating URL attributes (`href`, `src`, `background`, `action`,
 * `formaction`, `xlink:href`, `poster`) against scheme allowlists, quoting
 * substituted unquoted attributes, and HTML-escaping all substituted values.
 */
export const substituteHtmlTemplate = (
  html: string,
  source:
    | { readonly personaValues: Record<string, unknown> }
    | { readonly sampleValues: Readonly<Record<string, string>> }
): string => {
  if (!MERGE_TAG.test(html)) {
    return html;
  }
  const lookup =
    "personaValues" in source
      ? (name: string) => lookupPersonaValue(source.personaValues, name)
      : (name: string) => lookupSampleValue(source.sampleValues, name);
  return substituteHtmlWithLookup(html, lookup);
};

export const substituteString = (
  text: string,
  values: Record<string, unknown>,
  context: SampleSubstitutionContext = "plain"
): string =>
  substituteWithLookup(
    text,
    (name) => lookupPersonaValue(values, name),
    context
  );

/**
 * Replaces `{{name}}` tags whose trimmed name is an own string property of
 * `sampleValues`, escaping HTML in HTML contexts and rejecting disallowed URL
 * schemes (such as `javascript:`) in link/image contexts.
 */
export const substituteSampleString = (
  text: string,
  sampleValues: Readonly<Record<string, string>>,
  context: SampleSubstitutionContext = "plain"
): string =>
  substituteWithLookup(
    text,
    (name) => lookupSampleValue(sampleValues, name),
    context
  );

interface SubstitutionMode {
  readonly sampleValues?: Readonly<Record<string, string>>;
  readonly stripCondition: boolean;
}

const substituteField = (
  text: string,
  values: Record<string, unknown>,
  mode: SubstitutionMode,
  context: SampleSubstitutionContext = "plain"
): string => {
  if (context === "html") {
    return substituteHtmlTemplate(
      text,
      mode.sampleValues === undefined
        ? { personaValues: values }
        : { sampleValues: mode.sampleValues }
    );
  }
  if (mode.sampleValues !== undefined) {
    return substituteSampleString(text, mode.sampleValues, context);
  }
  return substituteString(text, values, context);
};

const substituteInline = (
  inline: RichTextParagraph["content"],
  values: Record<string, unknown>,
  mode: SubstitutionMode
): RichTextParagraph["content"] => {
  if (!inline) {
    return inline;
  }
  return inline.map((node) => {
    const marks = node.marks?.map((mark) =>
      mark.type === "link"
        ? {
            ...mark,
            attrs: {
              href: substituteField(mark.attrs.href, values, mode, "link"),
            },
          }
        : mark
    );
    if (node.type === "mergeTag") {
      if (mode.sampleValues !== undefined) {
        const key = node.attrs.name.trim();
        if (Object.hasOwn(mode.sampleValues, key)) {
          const sample = mode.sampleValues[key];
          if (typeof sample === "string") {
            return {
              ...(marks ? { marks } : {}),
              text: sample,
              type: "text" as const,
            };
          }
        }
        return { ...node, ...(marks ? { marks } : {}) };
      }
      const resolved = resolvePathValue(values, node.attrs.name.trim());
      const filled =
        resolved !== undefined && resolved !== null && String(resolved) !== ""
          ? String(resolved)
          : node.attrs.fallback;
      if (filled !== undefined && filled.length > 0) {
        return {
          ...(marks ? { marks } : {}),
          text: filled,
          type: "text" as const,
        };
      }
      return { ...node, ...(marks ? { marks } : {}) };
    }
    if (node.type === "text") {
      return {
        ...node,
        ...(marks ? { marks } : {}),
        text: substituteField(node.text, values, mode, "plain"),
      };
    }
    return { ...node, ...(marks ? { marks } : {}) };
  });
};

const CUSTOM_IMAGE_KEYS = new Set([
  "imageUrl",
  "playThumbnail",
  "src",
  "thumbnail",
]);
const CUSTOM_LINK_KEYS = new Set(["ctaUrl", "href", "link", "url"]);

const substituteCustomData = (
  value: unknown,
  values: Record<string, unknown>,
  mode: SubstitutionMode,
  keyHint?: string
): unknown => {
  if (typeof value === "string") {
    let context: SampleSubstitutionContext = "plain";
    if (keyHint !== undefined && CUSTOM_IMAGE_KEYS.has(keyHint)) {
      context = "image";
    } else if (keyHint !== undefined && CUSTOM_LINK_KEYS.has(keyHint)) {
      context = "link";
    }
    return substituteField(value, values, mode, context);
  }
  if (Array.isArray(value)) {
    return value.map((item) => substituteCustomData(item, values, mode));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, inner]) => [
        key,
        substituteCustomData(inner, values, mode, key),
      ])
    );
  }
  return value;
};

const substituteBackgroundImage = <
  Props extends { backgroundImage?: { url: string } },
>(
  props: Props,
  values: Record<string, unknown>,
  mode: SubstitutionMode
): Props =>
  props.backgroundImage === undefined
    ? props
    : {
        ...props,
        backgroundImage: {
          ...props.backgroundImage,
          url: substituteField(
            props.backgroundImage.url,
            values,
            mode,
            "image"
          ),
        },
      };

const PERSONA_SUBSTITUTION_MODE: SubstitutionMode = { stripCondition: true };

const substituteVideoProps = (
  props: Extract<Block, { type: "video" }>["props"],
  baseProps: Record<string, unknown>,
  values: Record<string, unknown>,
  mode: SubstitutionMode
) => ({
  ...baseProps,
  ...(props.alt === undefined
    ? {}
    : { alt: substituteField(props.alt, values, mode, "plain") }),
  ...(props.label === undefined
    ? {}
    : { label: substituteField(props.label, values, mode, "plain") }),
  ...(props.playThumbnail === undefined
    ? {}
    : {
        playThumbnail: substituteField(
          props.playThumbnail,
          values,
          mode,
          "image"
        ),
      }),
  ...(props.thumbnail === undefined
    ? {}
    : { thumbnail: substituteField(props.thumbnail, values, mode, "image") }),
  ...(props.url === undefined
    ? {}
    : { url: substituteField(props.url, values, mode, "link") }),
});

const substituteBlock = (
  block: Block,
  values: Record<string, unknown>,
  mode: SubstitutionMode = PERSONA_SUBSTITUTION_MODE
): Block => {
  const baseProps = mode.stripCondition
    ? (() => {
        const { condition: _cond, ...restProps } = block.props;
        return restProps;
      })()
    : { ...block.props };
  switch (block.type) {
    case "text": {
      const content = {
        ...block.props.content,
        content: block.props.content.content.map((node) =>
          node.type === "paragraph"
            ? {
                ...node,
                content: substituteInline(node.content, values, mode),
              }
            : {
                ...node,
                content: node.content.map(({ content: [para], type }) => ({
                  content: [
                    {
                      ...para,
                      content: substituteInline(para.content, values, mode),
                    },
                  ] as [RichTextParagraph],
                  type,
                })),
              }
        ),
      };
      return { ...block, props: { ...baseProps, content } } as Block;
    }
    case "heading": {
      const content = {
        ...block.props.content,
        content: block.props.content.content.map((para) => ({
          ...para,
          content: substituteInline(para.content, values, mode),
        })),
      };
      return { ...block, props: { ...baseProps, content } } as Block;
    }
    case "button": {
      return {
        ...block,
        props: {
          ...baseProps,
          ...(block.props.href === undefined
            ? {}
            : {
                href: substituteField(block.props.href, values, mode, "link"),
              }),
          label: substituteField(block.props.label, values, mode, "plain"),
        },
      } as Block;
    }
    case "image": {
      return {
        ...block,
        props: {
          ...baseProps,
          ...(block.props.alt === undefined
            ? {}
            : { alt: substituteField(block.props.alt, values, mode, "plain") }),
          ...(block.props.href === undefined
            ? {}
            : {
                href: substituteField(block.props.href, values, mode, "link"),
              }),
          ...(block.props.src === undefined
            ? {}
            : {
                src: substituteField(block.props.src, values, mode, "image"),
              }),
        },
      } as Block;
    }
    case "table": {
      return {
        ...block,
        props: {
          ...baseProps,
          rows: block.props.rows.map((row) =>
            row.map((cell) => ({
              ...cell,
              text: substituteField(cell.text, values, mode, "plain"),
            }))
          ),
        },
      } as Block;
    }
    case "html": {
      return {
        ...block,
        props: {
          ...baseProps,
          html: substituteField(block.props.html, values, mode, "html"),
        },
      } as Block;
    }
    case "video": {
      return {
        ...block,
        props: substituteVideoProps(block.props, baseProps, values, mode),
      } as Block;
    }
    case "menu": {
      return {
        ...block,
        props: {
          ...baseProps,
          links: block.props.links.map((link) => ({
            ...link,
            ...(link.label === undefined
              ? {}
              : {
                  label: substituteField(link.label, values, mode, "plain"),
                }),
            ...(link.url === undefined
              ? {}
              : { url: substituteField(link.url, values, mode, "link") }),
          })),
        },
      } as Block;
    }
    case "social": {
      return {
        ...block,
        props: {
          ...baseProps,
          links: block.props.links.map((link) => ({
            ...link,
            ...(link.url === undefined
              ? {}
              : { url: substituteField(link.url, values, mode, "link") }),
          })),
        },
      } as Block;
    }
    case "custom": {
      return {
        ...block,
        props: {
          ...baseProps,
          data: substituteCustomData(block.props.data, values, mode) as Record<
            string,
            unknown
          >,
        },
      } as Block;
    }
    default: {
      return { ...block, props: baseProps } as Block;
    }
  }
};

const evaluateRowForPersona = (
  row: Row,
  values: Record<string, unknown>,
  counters: { hiddenBlocks: number }
): Row => {
  const { condition: _cond, loop: _loop, ...cleanRowProps } = row.props;
  return {
    ...row,
    columns: row.columns.map((column) => ({
      ...column,
      blocks: column.blocks.flatMap((block) => {
        if (
          block.props.condition &&
          !evaluateCondition(block.props.condition, values)
        ) {
          counters.hiddenBlocks += 1;
          return [];
        }
        return [substituteBlock(block, values)];
      }),
      props: substituteBackgroundImage(
        column.props,
        values,
        PERSONA_SUBSTITUTION_MODE
      ),
    })),
    props: substituteBackgroundImage(
      cleanRowProps,
      values,
      PERSONA_SUBSTITUTION_MODE
    ),
  };
};

/**
 * Replaces Merge Tags across a `BlocksDocument` using `sampleValues` without
 * evaluating Display Conditions or expanding Repeating Loops.
 */
export const applyDocumentSampleValues = (
  document: BlocksDocument,
  sampleValues: Readonly<Record<string, string>>
): BlocksDocument => {
  const mode: SubstitutionMode = { sampleValues, stripCondition: false };
  return {
    ...document,
    rows: document.rows.map((row) => ({
      ...row,
      columns: row.columns.map((column) => ({
        ...column,
        blocks: column.blocks.map((block) => substituteBlock(block, {}, mode)),
        props: substituteBackgroundImage(column.props, {}, mode),
      })),
      props: substituteBackgroundImage(row.props, {}, mode),
    })),
    settings: {
      ...document.settings,
      ...(document.settings.language === undefined
        ? {}
        : {
            language: substituteSampleString(
              document.settings.language,
              sampleValues,
              "plain"
            ),
          }),
      ...(document.settings.preheader === undefined
        ? {}
        : {
            preheader: substituteSampleString(
              document.settings.preheader,
              sampleValues,
              "plain"
            ),
          }),
      ...(document.settings.plainText === undefined
        ? {}
        : {
            plainText: substituteSampleString(
              document.settings.plainText,
              sampleValues,
              "plain"
            ),
          }),
    },
  };
};

/**
 * Resolves a document's optional `locale`, `persona`, and `sampleValues` before
 * HTML, plain-text, or check rendering. Returns the original document untouched
 * when none are supplied.
 */
export const prepareDynamicDocument = (
  document: BlocksDocument,
  options: {
    locale?: string | undefined;
    persona?: TestPersona | undefined;
    sampleValues?: Readonly<Record<string, string>> | undefined;
  } = {}
): {
  document: BlocksDocument;
  evaluation?: PersonaEvaluationSummary;
  expandedRowSourceIds?: ReadonlyMap<string, string>;
} => {
  const localized = resolveDocumentLocale(document, options.locale);
  if (!options.persona) {
    if (options.sampleValues) {
      return {
        document: applyDocumentSampleValues(localized, options.sampleValues),
      };
    }
    return { document: localized };
  }
  const { values } = options.persona;
  let hiddenRows = 0;
  let expandedLoopItems = 0;
  const counters = { hiddenBlocks: 0 };
  const expandedRowSourceIds = new Map<string, string>();

  const evaluatedRows: Row[] = [];
  for (const row of localized.rows) {
    if (
      row.props.condition &&
      !evaluateCondition(row.props.condition, values)
    ) {
      hiddenRows += 1;
      continue;
    }
    if (row.props.loop) {
      const items = evaluateLoopItems(row.props.loop, values);
      const { itemAlias } = row.props.loop;
      expandedLoopItems += items.length;
      for (const [itemIndex, item] of items.entries()) {
        const scopedValues = { ...values, [itemAlias]: item };
        const expandedId = `${row.id}__item_${itemIndex}`;
        expandedRowSourceIds.set(expandedId, row.id);
        const expanded = evaluateRowForPersona(
          { ...row, id: expandedId },
          scopedValues,
          counters
        );
        evaluatedRows.push(expanded);
      }
      continue;
    }
    evaluatedRows.push(evaluateRowForPersona(row, values, counters));
  }

  const nextSettings = {
    ...localized.settings,
    ...(localized.settings.language === undefined
      ? {}
      : { language: substituteString(localized.settings.language, values) }),
    ...(localized.settings.preheader === undefined
      ? {}
      : { preheader: substituteString(localized.settings.preheader, values) }),
    ...(localized.settings.plainText === undefined
      ? {}
      : { plainText: substituteString(localized.settings.plainText, values) }),
  };

  return {
    document: {
      ...localized,
      rows: evaluatedRows,
      settings: nextSettings,
    },
    evaluation: {
      expandedLoopItems,
      hiddenBlocks: counters.hiddenBlocks,
      hiddenRows,
    },
    ...(expandedRowSourceIds.size > 0 ? { expandedRowSourceIds } : {}),
  };
};
