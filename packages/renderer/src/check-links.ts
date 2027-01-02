import {
  isHtmlDocument,
  loadDocument,
  sanitizeEmailHtml,
} from "@mailquilt/core";
import type {
  Block,
  BlocksDocument,
  RichTextParagraph,
  TestPersona,
} from "@mailquilt/core";
import { menuLinks, MERGE_TAG, videoShown } from "@mailquilt/core/internal";

import type { ExtractedLinkLocation } from "./check-brand.js";
import type { Problem } from "./check-email.js";
import {
  prepareDynamicDocument,
  substituteHtmlTemplate,
} from "./dynamic-render.js";
import { decodeHtmlAttributeEntities } from "./escape.js";
import { drawnPieces } from "./text-to-html.js";

/** Result returned by a host-supplied `checkLinks` callback for a single URL. */
export interface LinkCheckResult {
  readonly url: string;
  readonly ok: boolean;
  readonly status?: number | undefined;
  readonly reason?: string | undefined;
}

/**
 * Standard `AbortSignal` when available in the consumer's TypeScript libs
 * (DOM, Node, Workers, Deno, Bun), falling back to a minimal structural subset
 * in pure ES2023 runtimes without DOM or Node types.
 */
export type CheckAbortSignal = typeof globalThis extends {
  readonly AbortSignal: { readonly prototype: infer TSignal };
}
  ? TSignal
  : {
      readonly aborted: boolean;
      readonly reason?: unknown;
    };

/**
 * Host-supplied async broken-link validator. Mailquilt never makes network
 * requests on its own; hosts provide this callback (e.g. via a backend proxy)
 * to check external `http:`/`https:` URLs.
 */
export type LinkChecker = (
  urls: readonly string[],
  context: { readonly signal?: CheckAbortSignal | undefined }
) => Promise<readonly LinkCheckResult[]> | readonly LinkCheckResult[];

/** Structured metadata attached to `broken-link` Problems. */
export interface BrokenLinkDetail {
  readonly url: string;
  readonly status?: number | undefined;
  readonly reason?: string | undefined;
}

const HAS_MERGE_TAG = new RegExp(MERGE_TAG.source, "u");

interface ParsedHttpUrl {
  readonly hostname: string;
  readonly protocol: "http:" | "https:";
}

type RuntimeUrlCtor = new (url: string) => {
  readonly hostname: string;
  readonly protocol: string;
};

/** Parses an `http:` or `https:` URL using the runtime's standard `URL` class. */
export const parseHttpUrl = (value: string): ParsedHttpUrl | undefined => {
  const UrlCtor = (globalThis as { readonly URL?: RuntimeUrlCtor }).URL;
  if (typeof UrlCtor !== "function") {
    return undefined;
  }
  try {
    const parsed = new UrlCtor(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined;
    }
    return {
      hostname: parsed.hostname.toLowerCase(),
      protocol: parsed.protocol,
    };
  } catch {
    return undefined;
  }
};

const isCheckableHttpUrl = (value: string): boolean => {
  const trimmed = value.trim();
  if (trimmed === "" || HAS_MERGE_TAG.test(trimmed)) {
    return false;
  }
  return parseHttpUrl(trimmed) !== undefined;
};

const extractHtmlHrefs = (rawHtml: string): string[] => {
  const sanitized = sanitizeEmailHtml(rawHtml);
  const urls: string[] = [];
  for (const match of sanitized.matchAll(
    /(?<=[\s/])href="(?<href>[^"]+)"/giu
  )) {
    const href = match.groups?.href;
    if (href) {
      urls.push(decodeHtmlAttributeEntities(href));
    }
  }
  return urls;
};

const extractCustomUrls = (
  value: unknown,
  prefix = ""
): { field: string; url: string }[] => {
  if (typeof value !== "object" || value === null) {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => extractCustomUrls(item, prefix));
  }
  const found: { field: string; url: string }[] = [];
  for (const [key, inner] of Object.entries(value)) {
    const field = prefix === "" ? key : prefix;
    if ((key === "href" || key === "url") && typeof inner === "string") {
      found.push({ field, url: inner });
    } else if (typeof inner === "object" && inner !== null) {
      found.push(...extractCustomUrls(inner, field));
    }
  }
  return found;
};

const extractBlockLinkEntries = (
  block: Block,
  writtenLinksOf: (block: Block) => string[],
  richTextLinksOf: (value: unknown) => string[]
): { field: string; url: string }[] => {
  switch (block.type) {
    case "button": {
      return block.props.href === undefined
        ? []
        : [{ field: "href", url: block.props.href }];
    }
    case "image": {
      if (block.props.src === undefined || block.props.href === undefined) {
        return [];
      }
      return [{ field: "href", url: block.props.href }];
    }
    case "text":
    case "heading": {
      return [
        ...richTextLinksOf(block.props.content),
        ...writtenLinksOf(block),
      ].map((url) => ({ field: "content", url }));
    }
    case "menu": {
      return menuLinks(block.props).shown.map(({ url }) => ({
        field: "links",
        url,
      }));
    }
    case "social": {
      return (block.props.links ?? []).flatMap((item) =>
        item.url ? [{ field: "links", url: item.url }] : []
      );
    }
    case "video": {
      const shown = videoShown(block.props);
      return shown?.url ? [{ field: "url", url: shown.url }] : [];
    }
    case "html": {
      return extractHtmlHrefs(block.props.html).map((url) => ({
        field: "html",
        url,
      }));
    }
    case "custom": {
      return extractCustomUrls(block.props.data);
    }
    default: {
      return [];
    }
  }
};

/**
 * Extracts all checkable external `http:`/`https:` links from visible Blocks,
 * skipping unresolved Merge Tag URLs and non-HTTP schemes (`mailto:`, `tel:`).
 */
export const collectCheckableLinks = (
  document: BlocksDocument,
  writtenLinksOf: (block: Block) => string[],
  richTextLinksOf: (value: unknown) => string[]
): ExtractedLinkLocation[] => {
  const results: ExtractedLinkLocation[] = [];
  for (const row of document.rows) {
    for (const column of row.columns) {
      for (const block of column.blocks) {
        for (const { field, url } of extractBlockLinkEntries(
          block,
          writtenLinksOf,
          richTextLinksOf
        )) {
          if (isCheckableHttpUrl(url)) {
            results.push({
              blockId: block.id,
              columnId: column.id,
              field,
              rowId: row.id,
              url: url.trim(),
            });
          }
        }
      }
    }
  }
  return results;
};

/**
 * Strips standard HTML comments (`<!-- ... -->`) while keeping Outlook MSO
 * conditional comments (`<!--[if ...]>...<![endif]-->` and `<!--[if !mso]><!-->...<!--<![endif]-->`)
 * intact so scanners ignore commented-out markup without blinding MSO blocks.
 */
export const stripHtmlComments = (rawHtml: string): string =>
  rawHtml.replaceAll(/<!--[\s\S]*?-->/gu, (comment) => {
    if (
      /^<!--\[if\b/iu.test(comment) ||
      /^<!--<!\[endif\]-->$/iu.test(comment) ||
      /^<!-->$/u.test(comment)
    ) {
      return comment;
    }
    return "";
  });

/**
 * Strips standard HTML comments plus non-rendered `<script>`, `<style>`,
 * `<template>`, and `<noscript>` blocks so scanners ignore inert markup.
 */
export const stripNonRenderedHtmlElements = (rawHtml: string): string =>
  stripHtmlComments(rawHtml)
    .replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/giu, "")
    .replaceAll(/<style\b[^>]*>[\s\S]*?<\/style>/giu, "")
    .replaceAll(/<template\b[^>]*>[\s\S]*?<\/template>/giu, "")
    .replaceAll(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/giu, "");

/** Extracts all checkable external `http:`/`https:` href links from raw HTML. */
export const collectHtmlCheckableLinks = (
  rawHtml: string
): ExtractedLinkLocation[] => {
  const cleaned = stripNonRenderedHtmlElements(rawHtml);
  const locations: ExtractedLinkLocation[] = [];
  for (const match of cleaned.matchAll(
    /<a\b[^>]*?(?<=[\s/])href\s*=\s*(?:"(?<dq>[^"]*)"|'(?<sq>[^']*)'|(?<uq>[^\s"'=<>\u0060]+))/giu
  )) {
    const href = decodeHtmlAttributeEntities(
      (match.groups?.dq ?? match.groups?.sq ?? match.groups?.uq ?? "").trim()
    );
    if (isCheckableHttpUrl(href)) {
      locations.push({ field: "html", url: href });
    }
  }
  return locations;
};

const abortError = (signal: CheckAbortSignal): Error => {
  if (signal.reason instanceof Error) {
    return signal.reason;
  }
  const error = new Error(
    typeof signal.reason === "string" ? signal.reason : "Link check aborted"
  );
  error.name = "AbortError";
  return error;
};

const buildBrokenLinkProblem = (
  location: ExtractedLinkLocation,
  failed: LinkCheckResult
): Problem => {
  const detail: BrokenLinkDetail = {
    ...(failed.reason === undefined ? {} : { reason: failed.reason }),
    ...(failed.status === undefined ? {} : { status: failed.status }),
    url: location.url,
  };
  let detailSuffix = "couldn't be reached";
  if (failed.status !== undefined && failed.reason) {
    detailSuffix = `returned ${failed.status} (${failed.reason})`;
  } else if (failed.status !== undefined) {
    detailSuffix = `returned HTTP ${failed.status}`;
  } else if (failed.reason) {
    detailSuffix = failed.reason;
  }
  return {
    ...(location.blockId === undefined ? {} : { blockId: location.blockId }),
    code: "broken-link",
    ...(location.columnId === undefined ? {} : { columnId: location.columnId }),
    field: location.field,
    link: detail,
    message: `Link ${location.url} ${detailSuffix}.`,
    ...(location.rowId === undefined ? {} : { rowId: location.rowId }),
  };
};

/**
 * Runs the host-provided `checkLinks` callback once on the deduplicated list of
 * external HTTP(S) URLs and maps failed results back to `broken-link` Problems.
 */
export const collectBrokenLinkProblems = async (
  locations: readonly ExtractedLinkLocation[],
  checkLinks: LinkChecker,
  signal?: CheckAbortSignal
): Promise<Problem[]> => {
  if (signal?.aborted) {
    throw abortError(signal);
  }
  const uniqueUrls = [...new Set(locations.map(({ url }) => url))];
  if (uniqueUrls.length === 0) {
    return [];
  }
  const results = await checkLinks(
    uniqueUrls,
    signal === undefined ? {} : { signal }
  );
  if (signal?.aborted) {
    throw abortError(signal);
  }
  const brokenByUrl = new Map<string, LinkCheckResult>();
  for (const result of results) {
    if (!result.ok) {
      brokenByUrl.set(result.url.trim(), result);
    }
  }
  if (brokenByUrl.size === 0) {
    return [];
  }
  const problems: Problem[] = [];
  const seen = new Set<string>();
  for (const location of locations) {
    const failed = brokenByUrl.get(location.url);
    if (!failed) {
      continue;
    }
    const dedupeKey = `${location.blockId ?? ""}:${location.field}:${location.url}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    problems.push(buildBrokenLinkProblem(location, failed));
  }
  return problems;
};

type RichInline = NonNullable<RichTextParagraph["content"]>[number];

const isRichParagraph = (value: object): value is RichTextParagraph =>
  "type" in value && value.type === "paragraph";

const paragraphsInValue = (value: unknown): RichTextParagraph[] => {
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return isRichParagraph(value)
    ? [value]
    : Object.values(value).flatMap(paragraphsInValue);
};

const linkHrefOf = (inline: RichInline) =>
  inline.marks?.find((mark) => mark.type === "link")?.attrs.href;

/** Each link's URL in a value, such as a Block's prop. */
export const linksIn = (value: unknown): string[] => {
  if (
    typeof value !== "object" ||
    value === null ||
    ("type" in value && value.type === "hardBreak")
  ) {
    return [];
  }
  return Object.entries(value).flatMap(([key, inner]) =>
    (key === "href" || key === "url") && typeof inner === "string"
      ? [inner]
      : linksIn(inner)
  );
};

/** The URL of each address a Text Block or Heading writes, as the renderer links it. */
export const writtenLinksIn = (block: Block): string[] =>
  block.type === "text" || block.type === "heading"
    ? paragraphsInValue(block.props.content).flatMap(({ content }) =>
        drawnPieces(content).flatMap((piece) =>
          piece.type === "text" ? (linkHrefOf(piece) ?? []) : []
        )
      )
    : [];

/**
 * Returns the deduplicated external `http:`/`https:` URLs in a loaded document
 * that `checkLinks` would inspect.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
 */
export const checkableLinkUrls = (
  document: unknown,
  options?: {
    locale?: string | undefined;
    persona?: TestPersona | undefined;
  }
): readonly string[] => {
  const loaded = loadDocument(document);
  if (!loaded.ok) {
    return [];
  }
  if (isHtmlDocument(loaded.document)) {
    const targetHtml =
      options?.persona === undefined
        ? loaded.document.html
        : substituteHtmlTemplate(loaded.document.html, {
            personaValues: options.persona.values,
          });
    return [
      ...new Set(collectHtmlCheckableLinks(targetHtml).map(({ url }) => url)),
    ];
  }
  const { document: targetDocument } = prepareDynamicDocument(
    loaded.document,
    options
  );
  const locations = collectCheckableLinks(
    targetDocument,
    writtenLinksIn,
    linksIn
  );
  return [...new Set(locations.map(({ url }) => url))];
};
