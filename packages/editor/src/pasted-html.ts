import { DOMParser } from "prosemirror-model";
import type { ParseOptions, Schema } from "prosemirror-model";

/*
 * ProseMirror reads pasted or dropped HTML into a document of its own, which
 * has the page's Content Security Policy. Without `'unsafe-inline'` in
 * `style-src`, Chromium and WebKit block that HTML's `style` attributes, and
 * Chromium its `<style>` elements, and report each one, so Google Docs' text
 * came in all bold and lost its italic and underline. So the HTML reaches
 * ProseMirror with neither, and its styles are given back through the CSSOM,
 * which the policy allows, before its parse rules read them. (ADR 0006)
 */

/** Holds a `style` attribute's CSS until it's given back. */
export const STYLE = "data-mailquilt-style";
/** On an empty `<template>`, holds a `<style>` element's CSS until it's given back. */
const STYLE_SHEET = "data-mailquilt-style-sheet";

/**
 * Elements whose content the HTML parser reads as text, to their end tag.
 * Scripts are off in ProseMirror's document, so `<noscript>` isn't one.
 */
const TEXT_ONLY = new Set([
  "iframe",
  "noembed",
  "noframes",
  "plaintext",
  "script",
  "style",
  "textarea",
  "title",
  "xmp",
]);

const isSpace = (char: string) =>
  char === " " ||
  char === "\t" ||
  char === "\n" ||
  char === "\f" ||
  char === "\r";

/** Ends a tag's name, or an attribute's. */
const endsName = (char: string) =>
  isSpace(char) || char === "/" || char === ">";

const isLetter = (char: string) => /^[A-Za-z]$/u.test(char);

/** HTML's names ignore the case of ASCII letters only. */
const asciiLowerCase = (text: string) =>
  text.replaceAll(/[A-Z]/gu, (letter) => letter.toLowerCase());

const asAttributeValue = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

/**
 * Reads a tag from its name at `from`, as the HTML spec's tokenizer does: its
 * name, the index just past it, and where each attribute named `style` starts.
 * One the HTML ends inside runs to the end, as the parser drops it.
 */
const readTag = (html: string, from: number) => {
  let at = from;
  while (at < html.length && !endsName(html.charAt(at))) {
    at += 1;
  }
  const name = asciiLowerCase(html.slice(from, at));
  const styles: number[] = [];
  while (at < html.length) {
    const char = html.charAt(at);
    if (char === ">") {
      return { end: at + 1, name, styles };
    }
    if (isSpace(char) || char === "/") {
      at += 1;
    } else {
      // An attribute's name, whose first character can be anything, even "=".
      const start = at;
      at += 1;
      while (
        at < html.length &&
        !endsName(html.charAt(at)) &&
        html.charAt(at) !== "="
      ) {
        at += 1;
      }
      if (asciiLowerCase(html.slice(start, at)) === "style") {
        styles.push(start);
      }
      while (isSpace(html.charAt(at))) {
        at += 1;
      }
      if (html.charAt(at) === "=") {
        at += 1;
        while (isSpace(html.charAt(at))) {
          at += 1;
        }
        const quote = html.charAt(at);
        if (quote === '"' || quote === "'") {
          const close = html.indexOf(quote, at + 1);
          at = close === -1 ? html.length : close + 1;
        } else {
          while (
            at < html.length &&
            !isSpace(html.charAt(at)) &&
            html.charAt(at) !== ">"
          ) {
            at += 1;
          }
        }
      }
    }
  }
  return { end: html.length, name, styles };
};

/** Where a text-only element's content ends: at its end tag, or the end. */
const textEnd = (html: string, from: number, name: string) => {
  if (name === "plaintext") {
    return html.length;
  }
  let at = html.indexOf("</", from);
  while (at !== -1) {
    const after = html.charAt(at + 2 + name.length);
    if (
      asciiLowerCase(html.slice(at + 2, at + 2 + name.length)) === name &&
      (isSpace(after) || after === "/" || after === ">")
    ) {
      return at;
    }
    at = html.indexOf("</", at + 2);
  }
  return html.length;
};

/** Where a comment starting at `from` ends, just past its `-->`. */
const commentEnd = (html: string, from: number) => {
  for (const ended of ["<!-->", "<!--->"]) {
    if (html.startsWith(ended, from)) {
      return from + ended.length;
    }
  }
  const close = /--!?>/gu;
  close.lastIndex = from + "<!--".length;
  const found = close.exec(html);
  return found ? found.index + found[0].length : html.length;
};

/**
 * Pasted HTML with each `style` attribute and `<style>` element moved where the
 * policy doesn't look, read once as the HTML spec's tokenizer reads it, so
 * nothing else changes. For ProseMirror's `transformPastedHTML`.
 */
export const withoutStyles = (html: string) => {
  let moved = "";
  let at = html.indexOf("<");
  let copied = 0;
  while (at !== -1) {
    const next = html.charAt(at + 1);
    let end = at + 1;
    if (html.startsWith("<!--", at)) {
      end = commentEnd(html, at);
    } else if (next === "/" && isLetter(html.charAt(at + 2))) {
      // An end tag, whose attributes do nothing.
      ({ end } = readTag(html, at + 2));
    } else if (next === "!" || next === "?" || next === "/") {
      // A doctype, or what the parser reads as a comment, to its ">".
      const close = html.indexOf(">", at);
      end = close === -1 ? html.length : close + 1;
    } else if (isLetter(next)) {
      const tag = readTag(html, at + 1);
      end = TEXT_ONLY.has(tag.name)
        ? textEnd(html, tag.end, tag.name)
        : tag.end;
      if (tag.name === "style") {
        const css = html.slice(tag.end, end);
        moved += `${html.slice(copied, at)}<template ${STYLE_SHEET}="${asAttributeValue(css)}"></template>`;
        // Past its end tag, if it has one.
        end = end < html.length ? readTag(html, end + 2).end : end;
        copied = end;
      } else {
        for (const style of tag.styles) {
          moved += `${html.slice(copied, style)}${STYLE}`;
          copied = style + "style".length;
        }
      }
    }
    at = html.indexOf("<", end);
  }
  return moved + html.slice(copied);
};

/**
 * The body of a document of its own, where nothing loads or runs, holding
 * pasted `html` without the styles that the page's Content Security Policy
 * would report.
 */
export const inertBody = (html: string) => {
  const holder = document.implementation.createHTMLDocument("").body;
  holder.innerHTML = withoutStyles(html);
  return holder;
};

type Specificity = readonly [number, number, number];

interface CascadedDeclaration {
  important: number;
  inline: number;
  specificity: Specificity;
  order: number;
  value: string;
}

const PSEUDO_ELEMENTS = new Set([
  ":after",
  ":before",
  ":first-letter",
  ":first-line",
]);

const maxSpecificity = (a: Specificity, b: Specificity): Specificity => {
  if (a[0] !== b[0]) {
    return a[0] > b[0] ? a : b;
  }
  if (a[1] !== b[1]) {
    return a[1] > b[1] ? a : b;
  }
  return a[2] >= b[2] ? a : b;
};

const skipCssQuote = (text: string, start: number): number => {
  const quote = text[start] as string;
  let i = start + 1;
  while (i < text.length) {
    const ch = text[i] as string;
    i += 1;
    if (ch === "\\" && i < text.length) {
      i += 1;
    } else if (ch === quote) {
      break;
    }
  }
  return i;
};

const skipCssComment = (text: string, start: number): number => {
  const end = text.indexOf("*/", start + 2);
  return end === -1 ? text.length : end + 2;
};

const readBalancedEnd = (
  text: string,
  openIndex: number,
  openChar: "(" | "[",
  closeChar: ")" | "]"
): number => {
  let depth = 0;
  let i = openIndex;
  while (i < text.length) {
    const ch = text[i] as string;
    if (ch === "\\" && i + 1 < text.length) {
      i = skipCssEscape(text, i);
      continue;
    }
    if (ch === '"' || ch === "'") {
      i = skipCssQuote(text, i);
      continue;
    }
    if (ch === "/" && text[i + 1] === "*") {
      i = skipCssComment(text, i);
      continue;
    }
    if (ch === openChar) {
      depth += 1;
    } else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) {
        return i + 1;
      }
    }
    i += 1;
  }
  return text.length;
};

const isIdentChar = (ch: string): boolean => {
  const code = ch.codePointAt(0);
  if (code === undefined) {
    return false;
  }
  return (
    code >= 128 ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) ||
    ch === "-" ||
    ch === "_"
  );
};

const isHexDigit = (ch: string): boolean => {
  const code = ch.codePointAt(0);
  if (code === undefined) {
    return false;
  }
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 70) ||
    (code >= 97 && code <= 102)
  );
};

const skipCssEscape = (text: string, start: number): number => {
  let i = start + 1;
  if (i >= text.length) {
    return i;
  }
  if (!isHexDigit(text[i] as string)) {
    return i + 1;
  }
  const maxHex = Math.min(text.length, i + 6);
  while (i < maxHex && isHexDigit(text[i] as string)) {
    i += 1;
  }
  if (i < text.length && isSpace(text[i] as string)) {
    i += 1;
  }
  return i;
};

const readCssIdent = (text: string, start: number): number => {
  let i = start;
  while (i < text.length) {
    const ch = text[i] as string;
    if (ch === "\\" && i + 1 < text.length) {
      i = skipCssEscape(text, i);
      continue;
    }
    if (!isIdentChar(ch)) {
      break;
    }
    i += 1;
  }
  return i;
};

const splitSelectorList = (selectorText: string): string[] => {
  const parts: string[] = [];
  let start = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let i = 0;

  while (i < selectorText.length) {
    const ch = selectorText[i] as string;
    if (ch === "\\" && i + 1 < selectorText.length) {
      i = skipCssEscape(selectorText, i);
      continue;
    }
    if (ch === '"' || ch === "'") {
      i = skipCssQuote(selectorText, i);
      continue;
    }
    if (ch === "/" && selectorText[i + 1] === "*") {
      i = skipCssComment(selectorText, i);
      continue;
    }
    if (ch === "(") {
      parenDepth += 1;
    } else if (ch === ")" && parenDepth > 0) {
      parenDepth -= 1;
    } else if (ch === "[") {
      bracketDepth += 1;
    } else if (ch === "]" && bracketDepth > 0) {
      bracketDepth -= 1;
    } else if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      const part = selectorText.slice(start, i).trim();
      if (part) {
        parts.push(part);
      }
      start = i + 1;
    }
    i += 1;
  }

  const tail = selectorText.slice(start).trim();
  if (tail) {
    parts.push(tail);
  }
  return parts;
};

const maxSpecificityOfSelectorList = (selectorList: string): Specificity => {
  let best: Specificity = [0, 0, 0];
  for (const part of splitSelectorList(selectorList)) {
    best = maxSpecificity(best, specificityOfSelector(part));
  }
  return best;
};

const findTopLevelOfKeyword = (args: string): number => {
  let parenDepth = 0;
  let bracketDepth = 0;
  let i = 0;
  while (i < args.length) {
    const ch = args[i] as string;
    if (ch === "\\" && i + 1 < args.length) {
      i = skipCssEscape(args, i);
      continue;
    }
    if (ch === "/" && args[i + 1] === "*") {
      i = skipCssComment(args, i);
      continue;
    }
    if (ch === '"' || ch === "'") {
      i = skipCssQuote(args, i);
      continue;
    }
    if (ch === "(") {
      parenDepth += 1;
    } else if (ch === ")" && parenDepth > 0) {
      parenDepth -= 1;
    } else if (ch === "[") {
      bracketDepth += 1;
    } else if (ch === "]" && bracketDepth > 0) {
      bracketDepth -= 1;
    } else if (
      parenDepth === 0 &&
      bracketDepth === 0 &&
      asciiLowerCase(args.slice(i, i + 2)) === "of" &&
      (i === 0 || isSpace(args.charAt(i - 1))) &&
      isSpace(args.charAt(i + 2))
    ) {
      return i + 2;
    }
    i += 1;
  }
  return -1;
};

const pseudoSpecificityFrom = (
  lowerName: string,
  isDoubleColon: boolean,
  args: string | undefined
): Specificity => {
  if (isDoubleColon) {
    return [0, 0, 1];
  }
  if (args !== undefined) {
    if (lowerName === ":where") {
      return [0, 0, 0];
    }
    if (lowerName === ":is" || lowerName === ":not" || lowerName === ":has") {
      return maxSpecificityOfSelectorList(args);
    }
    if (lowerName === ":nth-child" || lowerName === ":nth-last-child") {
      const ofEnd = findTopLevelOfKeyword(args);
      if (ofEnd === -1) {
        return [0, 1, 0];
      }
      const [ids, attrs, tags] = maxSpecificityOfSelectorList(
        args.slice(ofEnd)
      );
      return [ids, attrs + 1, tags];
    }
    return [0, 1, 0];
  }
  return PSEUDO_ELEMENTS.has(lowerName) ? [0, 0, 1] : [0, 1, 0];
};

const readPseudoToken = (
  selector: string,
  start: number
): { end: number; specificity: Specificity } => {
  const isDoubleColon = selector[start + 1] === ":";
  const nameStart = isDoubleColon ? start + 2 : start + 1;
  const nameEnd = readCssIdent(selector, nameStart);
  const lowerName = `:${asciiLowerCase(selector.slice(nameStart, nameEnd))}`;
  let end = nameEnd;
  let args: string | undefined;
  if (selector[end] === "(") {
    const closeEnd = readBalancedEnd(selector, end, "(", ")");
    const contentEnd =
      closeEnd > end + 1 && selector[closeEnd - 1] === ")"
        ? closeEnd - 1
        : closeEnd;
    args = selector.slice(end + 1, contentEnd);
    end = closeEnd;
  }
  return {
    end,
    specificity: pseudoSpecificityFrom(lowerName, isDoubleColon, args),
  };
};

const specificityOfSelector = (selector: string): Specificity => {
  let ids = 0;
  let attrs = 0;
  let tags = 0;
  let i = 0;

  while (i < selector.length) {
    const ch = selector[i] as string;
    if (isSpace(ch) || ch === ">" || ch === "+" || ch === "~" || ch === "|") {
      i += 1;
      continue;
    }
    if (ch === "/" && selector[i + 1] === "*") {
      i = skipCssComment(selector, i);
      continue;
    }
    if (ch === "#") {
      ids += 1;
      i = readCssIdent(selector, i + 1);
      continue;
    }
    if (ch === ".") {
      attrs += 1;
      i = readCssIdent(selector, i + 1);
      continue;
    }
    if (ch === "[") {
      attrs += 1;
      i = readBalancedEnd(selector, i, "[", "]");
      continue;
    }
    if (ch === ":") {
      const pseudo = readPseudoToken(selector, i);
      ids += pseudo.specificity[0];
      attrs += pseudo.specificity[1];
      tags += pseudo.specificity[2];
      i = pseudo.end;
      continue;
    }
    if (ch === "*") {
      i += 1;
      continue;
    }
    const identEnd = readCssIdent(selector, i);
    if (identEnd > i) {
      if (selector[identEnd] === "|") {
        i = identEnd + 1;
      } else {
        tags += 1;
        i = identEnd;
      }
      continue;
    }
    i += 1;
  }

  return [ids, attrs, tags];
};

const winsOver = (
  candidate: CascadedDeclaration,
  current: CascadedDeclaration | undefined
) => {
  if (!current) {
    return true;
  }
  const diff =
    candidate.important - current.important ||
    candidate.inline - current.inline ||
    candidate.specificity[0] - current.specificity[0] ||
    candidate.specificity[1] - current.specificity[1] ||
    candidate.specificity[2] - current.specificity[2] ||
    candidate.order - current.order;
  return diff >= 0;
};

export const selectorEntriesOf = (selectorText: string) =>
  splitSelectorList(selectorText).map((selector) => ({
    selector,
    specificity: specificityOfSelector(selector),
  }));

/**
 * Gives `withoutStyles`' styles back via the CSSOM, honoring `!important`,
 * inline-vs-sheet origin precedence, selector specificity, and source order,
 * while skipping selectors the DOM cannot query.
 */
const restoreStyles = (dom: Node) => {
  if (!(dom instanceof Element)) {
    return;
  }
  const winners = new Map<HTMLElement, Map<string, CascadedDeclaration>>();
  const recordStyle = (
    element: HTMLElement,
    declaration: CSSStyleDeclaration,
    inline: number,
    specificity: Specificity,
    order: number
  ) => {
    let props = winners.get(element);
    if (!props) {
      props = new Map();
      winners.set(element, props);
    }
    for (const property of declaration) {
      const value = declaration.getPropertyValue(property);
      const important =
        declaration.getPropertyPriority(property) === "important" ? 1 : 0;
      const candidate: CascadedDeclaration = {
        important,
        inline,
        order,
        specificity,
        value,
      };
      if (winsOver(candidate, props.get(property))) {
        props.set(property, candidate);
      }
    }
  };

  for (const element of dom.querySelectorAll<HTMLElement>(`[${STYLE}]`)) {
    element.style.cssText = element.getAttribute(STYLE) ?? "";
    element.removeAttribute(STYLE);
    recordStyle(element, element.style, 1, [0, 0, 0], 0);
  }

  let order = 0;
  for (const holder of dom.querySelectorAll(`[${STYLE_SHEET}]`)) {
    const sheet = new CSSStyleSheet();
    try {
      sheet.replaceSync(holder.getAttribute(STYLE_SHEET) ?? "");
    } catch {
      holder.remove();
      continue;
    }
    holder.remove();
    for (const rule of sheet.cssRules) {
      if (!(rule instanceof CSSStyleRule)) {
        continue;
      }
      for (const { selector, specificity } of selectorEntriesOf(
        rule.selectorText
      )) {
        let matched: NodeListOf<HTMLElement>;
        try {
          matched = dom.querySelectorAll<HTMLElement>(selector);
        } catch {
          continue;
        }
        order += 1;
        for (const element of matched) {
          recordStyle(element, rule.style, 0, specificity, order);
        }
      }
    }
  }

  for (const [element, declarations] of winners) {
    element.style.cssText = "";
    for (const [property, { important, value }] of declarations) {
      element.style.setProperty(property, value, important ? "important" : "");
    }
  }
};

/** The schema's parser, reading what `withoutStyles` took out as styles again. */
class PastedHtmlParser extends DOMParser {
  override parse(dom: Node, options?: ParseOptions) {
    restoreStyles(dom);
    return super.parse(dom, options);
  }

  override parseSlice(dom: Node, options?: ParseOptions) {
    restoreStyles(dom);
    return super.parseSlice(dom, options);
  }
}

/** For ProseMirror's `clipboardParser`, with `withoutStyles`. */
export const pastedHtmlParser = (schema: Schema): DOMParser =>
  new PastedHtmlParser(schema, DOMParser.fromSchema(schema).rules);
