import type { Block, BlocksDocument } from "@mailquilt/core";
import { isHiddenOn, menuLinks, MERGE_TAG } from "@mailquilt/core/internal";

import type { ExtractedLinkLocation } from "./check-brand.js";
import type { Problem } from "./check-email.js";
import { parseHttpUrl, stripNonRenderedHtmlElements } from "./check-links.js";
import {
  asciiLowerCase,
  extractBodyInnerHtml,
  hasStyleDisplayNone,
  htmlToPlainText,
  isHtmlWhitespace,
  readHtmlAttributeValue,
  skipHtmlWhitespace,
  stripHiddenPreheaderHtml,
} from "./render-text.js";

/** Options controlling opt-in deliverability advisories in `checkEmail()`. */
export interface DeliverabilityCheckOptions {
  /** Optional email subject line checked for ALL CAPS and excessive punctuation. */
  readonly subject?: string | undefined;
  /** Maximum recommended link count before emitting an advisory. Defaults to `25`. */
  readonly maxLinks?: number | undefined;
  /**
   * Maximum recommended ratio of images to body words (for example `0.2` means
   * 1 image per 5 words). When omitted, triggers when images are present with
   * fewer than 20 body words total, or more than 3 images with fewer than 15
   * words per image.
   */
  readonly maxImageRatio?: number | undefined;
  /** Optional extra URL shortener hostnames checked alongside the built-in list. */
  readonly urlShortenerHosts?: readonly string[] | undefined;
}

const DEFAULT_MAX_LINKS = 25;
const DEFAULT_MIN_WORDS_WITH_IMAGES = 20;
const DEFAULT_MANY_IMAGES_THRESHOLD = 3;
const DEFAULT_MIN_WORDS_PER_IMAGE = 15;
const OPENER_SLICE_LENGTH = 160;
const MIN_ALL_CAPS_LETTERS = 6;

const DEFAULT_URL_SHORTENER_HOSTS: readonly string[] = [
  "bit.ly",
  "bl.ink",
  "buff.ly",
  "cutt.ly",
  "goo.gl",
  "is.gd",
  "lnkd.in",
  "ow.ly",
  "rb.gy",
  "rebrand.ly",
  "shorturl.at",
  "t.co",
  "tiny.cc",
  "tinyurl.com",
];

const LOCAL_HOSTNAMES = new Set(["0.0.0.0", "127.0.0.1", "[::1]", "localhost"]);

const MERGE_TAG_GLOBAL = new RegExp(MERGE_TAG.source, "gu");

const VIEW_IN_BROWSER_OPENER =
  /^(?:having trouble viewing (?:this|the) (?:email|message)|can['’]t (?:see|view|read) this (?:email|message)|(?:email |message )?not displaying correctly|view (?:this (?:email|message|newsletter) )?in (?:your |a )?browser|open in (?:your |a )?browser)\b/iu;

const EXCESSIVE_PUNCTUATION_SEQUENCE = /!{3,}|\?{3,}|\?!|!\?/u;

const normalizeHostname = (host: string): string =>
  host
    .trim()
    .toLowerCase()
    .replaceAll(/^\.+|\.+$/gu, "");

const buildShortenerList = (extra: readonly string[] | undefined): string[] => {
  if (!extra || extra.length === 0) {
    return [...DEFAULT_URL_SHORTENER_HOSTS];
  }
  const combined = new Set<string>(DEFAULT_URL_SHORTENER_HOSTS);
  for (const host of extra) {
    const normalized = normalizeHostname(host);
    if (normalized !== "") {
      combined.add(normalized);
    }
  }
  return [...combined];
};

const matchShortenerHost = (
  hostname: string,
  shorteners: readonly string[]
): string | undefined => {
  const normalized = normalizeHostname(hostname);
  for (const shortener of shorteners) {
    if (normalized === shortener || normalized.endsWith(`.${shortener}`)) {
      return shortener;
    }
  }
  return undefined;
};

const isLocalHost = (hostname: string): boolean => {
  const normalized = normalizeHostname(hostname);
  return LOCAL_HOSTNAMES.has(normalized) || normalized.endsWith(".localhost");
};

const countWords = (text: string): number => {
  let count = 0;
  for (const token of text.split(/\s+/u)) {
    if (token !== "" && /[\p{L}\p{N}]/u.test(token)) {
      count += 1;
    }
  }
  return count;
};

const richTextWords = (value: unknown): string => {
  if (typeof value !== "object" || value === null) {
    return "";
  }
  if (Array.isArray(value)) {
    return value.map(richTextWords).join(" ");
  }
  if ("type" in value && value.type === "text" && "text" in value) {
    return typeof value.text === "string" ? value.text : "";
  }
  if ("content" in value) {
    return richTextWords(value.content);
  }
  return "";
};

const blockVisibleCopy = (block: Block): string => {
  switch (block.type) {
    case "heading":
    case "text": {
      return richTextWords(block.props.content);
    }
    case "button": {
      return block.props.label;
    }
    case "menu": {
      return menuLinks(block.props)
        .shown.map(({ label }) => label)
        .join(" ");
    }
    case "table": {
      return block.props.rows
        .flatMap((row) => row.map((cell) => cell.text))
        .join(" ");
    }
    case "html": {
      const withoutImages = block.props.html.replaceAll(/<img\b[^>]*>/giu, " ");
      return htmlToPlainText(withoutImages, { includeLinks: false });
    }
    default: {
      return "";
    }
  }
};

const readAttrNameEnd = (lower: string, start: number): number => {
  let index = start;
  while (
    index < lower.length &&
    !isHtmlWhitespace(lower[index]) &&
    lower[index] !== "=" &&
    lower[index] !== ">" &&
    lower[index] !== "/"
  ) {
    index += 1;
  }
  return index;
};

const isHiddenImgAttrs = (attrs: string): boolean => {
  const lower = asciiLowerCase(attrs);
  let index = 0;

  while (index < lower.length) {
    index = skipHtmlWhitespace(lower, index);
    if (index >= lower.length) {
      return false;
    }
    const nameEnd = readAttrNameEnd(lower, index);
    if (nameEnd === index) {
      index += 1;
      continue;
    }
    const attrName = lower.slice(index, nameEnd);
    index = skipHtmlWhitespace(lower, nameEnd);
    if (lower[index] !== "=") {
      continue;
    }
    const parsed = readHtmlAttributeValue(
      lower,
      skipHtmlWhitespace(lower, index + 1)
    );
    if (!parsed) {
      return false;
    }
    if (attrName === "style" && hasStyleDisplayNone(parsed.value)) {
      return true;
    }
    index = parsed.nextIndex;
  }
  return false;
};

const stripNonVisibleHtml = (rawHtml: string): string =>
  stripHiddenPreheaderHtml(stripNonRenderedHtmlElements(rawHtml));

const countVisibleHtmlImages = (cleanedHtml: string): number => {
  let images = 0;
  for (const match of cleanedHtml.matchAll(/<img\b(?<attrs>[^>]*)>/giu)) {
    if (!isHiddenImgAttrs(match.groups?.attrs ?? "")) {
      images += 1;
    }
  }
  return images;
};

const countDocumentImagesAndWords = (
  document: BlocksDocument
): { readonly images: number; readonly words: number } => {
  let images = 0;
  const copyParts: string[] = [];
  for (const row of document.rows) {
    if (isHiddenOn(row, "desktop")) {
      continue;
    }
    for (const column of row.columns) {
      for (const block of column.blocks) {
        if (isHiddenOn(block, "desktop")) {
          continue;
        }
        if (block.type === "image" && block.props.src !== undefined) {
          images += 1;
        } else if (block.type === "html") {
          const cleaned = stripNonVisibleHtml(block.props.html);
          images += countVisibleHtmlImages(cleaned);
          copyParts.push(blockVisibleCopy(block));
        } else {
          const copy = blockVisibleCopy(block);
          if (copy !== "") {
            copyParts.push(copy);
          }
        }
      }
    }
  }
  return { images, words: countWords(copyParts.join(" ")) };
};

const countHtmlImagesAndWords = (
  renderedHtml: string
): { readonly images: number; readonly words: number } => {
  const cleaned = stripNonVisibleHtml(renderedHtml);
  const images = countVisibleHtmlImages(cleaned);
  const withoutImages = cleaned.replaceAll(/<img\b[^>]*>/giu, " ");
  const text = htmlToPlainText(withoutImages, { includeLinks: false });
  return { images, words: countWords(text) };
};

const isImageHeavy = (
  images: number,
  words: number,
  maxImageRatio: number | undefined
): boolean => {
  if (images === 0) {
    return false;
  }
  if (
    maxImageRatio !== undefined &&
    Number.isFinite(maxImageRatio) &&
    maxImageRatio > 0
  ) {
    return words === 0 || images / words > maxImageRatio;
  }
  return (
    words < DEFAULT_MIN_WORDS_WITH_IMAGES ||
    (images > DEFAULT_MANY_IMAGES_THRESHOLD &&
      words / images < DEFAULT_MIN_WORDS_PER_IMAGE)
  );
};

const advisory = (
  customCode: string,
  title: string,
  message: string,
  location: Pick<Problem, "blockId" | "columnId" | "field" | "rowId"> = {}
): Problem => ({
  ...location,
  code: "custom-rule",
  customCode,
  message,
  severity: "advisory",
  title,
});

const collectLinkAdvisories = (
  links: readonly ExtractedLinkLocation[],
  options: DeliverabilityCheckOptions,
  reportedShorteners?: ReadonlySet<string>
): Problem[] => {
  const problems: Problem[] = [];
  const shorteners = buildShortenerList(options.urlShortenerHosts);
  const seenShorteners = new Set<string>();
  const seenInsecure = new Set<string>();

  for (const entry of links) {
    const parsed = parseHttpUrl(entry.url);
    if (!parsed) {
      continue;
    }
    const location = {
      ...(entry.blockId === undefined ? {} : { blockId: entry.blockId }),
      ...(entry.columnId === undefined ? {} : { columnId: entry.columnId }),
      field: entry.field,
      ...(entry.rowId === undefined ? {} : { rowId: entry.rowId }),
    };

    const shortener = matchShortenerHost(parsed.hostname, shorteners);
    if (shortener !== undefined) {
      const key = `${entry.blockId ?? ""}:${entry.field}:${shortener}`;
      if (!seenShorteners.has(key) && !reportedShorteners?.has(key)) {
        seenShorteners.add(key);
        problems.push(
          advisory(
            "deliverability-url-shortener",
            "URL shortener link",
            `Link uses URL shortener “${shortener}”, which spam filters and enterprise link scanners often flag. Use the full destination URL instead.`,
            location
          )
        );
      }
    }

    if (parsed.protocol === "http:" && !isLocalHost(parsed.hostname)) {
      const key = `${entry.blockId ?? ""}:${entry.field}:${entry.url}`;
      if (!seenInsecure.has(key)) {
        seenInsecure.add(key);
        problems.push(
          advisory(
            "deliverability-insecure-link",
            "Insecure http:// link",
            `Link “${entry.url}” uses unencrypted http:// instead of https://, which can trigger security warnings or hurt deliverability.`,
            location
          )
        );
      }
    }
  }

  const maxLinks =
    options.maxLinks !== undefined &&
    Number.isFinite(options.maxLinks) &&
    options.maxLinks >= 0
      ? Math.floor(options.maxLinks)
      : DEFAULT_MAX_LINKS;
  if (links.length > maxLinks) {
    problems.push(
      advisory(
        "deliverability-too-many-links",
        "High link count",
        `Email contains ${links.length} links (recommended maximum: ${maxLinks}), which can reduce deliverability or overwhelm readers.`
      )
    );
  }

  return problems;
};

const hasViewInBrowserOpener = (plainText: string): boolean => {
  const opener = plainText
    .trimStart()
    .slice(0, OPENER_SLICE_LENGTH)
    .replaceAll(/\s+/gu, " ")
    .trim();
  return opener !== "" && VIEW_IN_BROWSER_OPENER.test(opener);
};

interface RowOpenerSummary {
  firstImage:
    | { readonly blockId: string; readonly columnId: string }
    | undefined;
  hasOtherRendered: boolean;
  hasTextOrHeading: boolean;
}

const summarizeRowOpener = (
  row: BlocksDocument["rows"][number]
): RowOpenerSummary => {
  const summary: RowOpenerSummary = {
    firstImage: undefined,
    hasOtherRendered: false,
    hasTextOrHeading: false,
  };
  for (const column of row.columns) {
    for (const block of column.blocks) {
      if (
        isHiddenOn(block, "desktop") ||
        block.type === "spacer" ||
        block.type === "divider"
      ) {
        continue;
      }
      if (block.type === "image") {
        if (block.props.src !== undefined) {
          summary.firstImage ??= { blockId: block.id, columnId: column.id };
        }
      } else if (block.type === "heading" || block.type === "text") {
        if (countWords(richTextWords(block.props.content)) > 0) {
          summary.hasTextOrHeading = true;
        }
      } else if (block.type === "html") {
        const cleaned = stripNonVisibleHtml(block.props.html);
        if (hasHtmlImageOnlyOpener(cleaned)) {
          summary.firstImage ??= { blockId: block.id, columnId: column.id };
        } else if (
          countWords(htmlToPlainText(cleaned, { includeLinks: false })) > 0
        ) {
          summary.hasTextOrHeading = true;
        }
      } else {
        summary.hasOtherRendered = true;
      }
    }
  }
  return summary;
};

const findDocumentImageOnlyOpener = (
  document: BlocksDocument
): Problem | undefined => {
  for (const row of document.rows) {
    if (isHiddenOn(row, "desktop")) {
      continue;
    }
    const { firstImage, hasOtherRendered, hasTextOrHeading } =
      summarizeRowOpener(row);
    if (firstImage === undefined && !hasTextOrHeading && !hasOtherRendered) {
      continue;
    }
    if (firstImage !== undefined && !hasTextOrHeading && !hasOtherRendered) {
      return advisory(
        "deliverability-apple-intelligence-opener",
        "Image-only opening block",
        "The first visible content block is an image with no heading or copy alongside it, so Apple Intelligence and inbox previews have little text to summarize.",
        {
          blockId: firstImage.blockId,
          columnId: firstImage.columnId,
          field: "src",
          rowId: row.id,
        }
      );
    }
    return undefined;
  }
  return undefined;
};

const hasHtmlImageOnlyOpener = (cleanedHtml: string): boolean => {
  const body = extractBodyInnerHtml(cleanedHtml) ?? cleanedHtml;
  for (const match of body.matchAll(/<img\b(?<attrs>[^>]*)>/giu)) {
    if (isHiddenImgAttrs(match.groups?.attrs ?? "")) {
      continue;
    }
    const beforeImg = body.slice(0, match.index);
    const textBefore = htmlToPlainText(beforeImg, { includeLinks: false });
    return textBefore.trim() === "";
  }
  return false;
};

const collectSubjectAdvisories = (subject: string | undefined): Problem[] => {
  if (subject === undefined) {
    return [];
  }
  const withoutTags = subject.replaceAll(MERGE_TAG_GLOBAL, " ").trim();
  if (withoutTags === "") {
    return [];
  }
  const problems: Problem[] = [];
  const casedLetters = Array.from(
    withoutTags.matchAll(/\p{L}/gu),
    ([ch]) => ch
  ).filter((ch) => ch.toUpperCase() !== ch.toLowerCase());
  if (
    casedLetters.length >= MIN_ALL_CAPS_LETTERS &&
    casedLetters.every((ch) => ch === ch.toUpperCase())
  ) {
    problems.push(
      advisory(
        "deliverability-subject-all-caps",
        "ALL CAPS subject line",
        "Subject line is written entirely in capital letters, which can trigger spam filters and reduce open rates.",
        { field: "subject" }
      )
    );
  }

  const punctCount = [...withoutTags.matchAll(/[!?]/gu)].length;
  if (EXCESSIVE_PUNCTUATION_SEQUENCE.test(withoutTags) || punctCount >= 3) {
    problems.push(
      advisory(
        "deliverability-subject-punctuation",
        "Excessive subject punctuation",
        "Subject line uses excessive exclamation or question marks, which spam filters commonly penalize.",
        { field: "subject" }
      )
    );
  }
  return problems;
};

/**
 * Evaluates opt-in deliverability advisories for a `BlocksDocument`. All
 * returned findings carry `code: "custom-rule"` and `severity: "advisory"` so
 * blocking `ProblemCode` consumers remain unaffected.
 */
export const collectDeliverabilityProblems = (
  document: BlocksDocument,
  options: DeliverabilityCheckOptions,
  context: {
    readonly links: readonly ExtractedLinkLocation[];
    readonly plainText: string;
    readonly reportedShorteners?: ReadonlySet<string> | undefined;
    readonly subject?: string | undefined;
  }
): Problem[] => {
  const problems = collectLinkAdvisories(
    context.links,
    options,
    context.reportedShorteners
  );

  if (hasViewInBrowserOpener(context.plainText)) {
    problems.push(
      advisory(
        "deliverability-apple-intelligence-opener",
        "View-in-browser opening text",
        "Email opens with “view in browser” boilerplate, which Apple Intelligence and inbox previews often summarize ahead of your real message."
      )
    );
  } else {
    const imageOpener = findDocumentImageOnlyOpener(document);
    if (imageOpener !== undefined) {
      problems.push(imageOpener);
    }
  }

  const { images, words } = countDocumentImagesAndWords(document);
  if (isImageHeavy(images, words, options.maxImageRatio)) {
    problems.push(
      advisory(
        "deliverability-image-heavy",
        "Image-heavy email",
        `Email has ${images} ${images === 1 ? "image" : "images"} and ${words} body ${words === 1 ? "word" : "words"}. Add readable text so spam filters and image-blocked inboxes still convey your message.`
      )
    );
  }

  problems.push(
    ...collectSubjectAdvisories(options.subject ?? context.subject)
  );
  return problems;
};

/**
 * Evaluates opt-in deliverability advisories for an `HtmlDocument`. All
 * returned findings carry `code: "custom-rule"` and `severity: "advisory"`.
 */
export const collectHtmlDeliverabilityProblems = (
  renderedHtml: string,
  options: DeliverabilityCheckOptions,
  context: {
    readonly links: readonly ExtractedLinkLocation[];
    readonly reportedShorteners?: ReadonlySet<string> | undefined;
    readonly subject?: string | undefined;
  }
): Problem[] => {
  const problems = collectLinkAdvisories(
    context.links,
    options,
    context.reportedShorteners
  );
  const plainText = htmlToPlainText(renderedHtml, { includeLinks: false });

  if (hasViewInBrowserOpener(plainText)) {
    problems.push(
      advisory(
        "deliverability-apple-intelligence-opener",
        "View-in-browser opening text",
        "Email opens with “view in browser” boilerplate, which Apple Intelligence and inbox previews often summarize ahead of your real message.",
        { field: "html" }
      )
    );
  } else if (hasHtmlImageOnlyOpener(stripNonVisibleHtml(renderedHtml))) {
    problems.push(
      advisory(
        "deliverability-apple-intelligence-opener",
        "Image-only opening block",
        "The first visible content in the HTML body is an image with no preceding text, so Apple Intelligence and inbox previews have little copy to summarize.",
        { field: "html" }
      )
    );
  }

  const { images, words } = countHtmlImagesAndWords(renderedHtml);
  if (isImageHeavy(images, words, options.maxImageRatio)) {
    problems.push(
      advisory(
        "deliverability-image-heavy",
        "Image-heavy email",
        `Email has ${images} ${images === 1 ? "image" : "images"} and ${words} body ${words === 1 ? "word" : "words"}. Add readable text so spam filters and image-blocked inboxes still convey your message.`,
        { field: "html" }
      )
    );
  }

  problems.push(
    ...collectSubjectAdvisories(options.subject ?? context.subject)
  );
  return problems;
};
