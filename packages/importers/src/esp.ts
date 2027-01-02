import type {
  Block,
  RichTextDocument,
  RichTextHardBreak,
  RichTextHeadingDocument,
  RichTextMark,
  RichTextMergeTag,
  RichTextParagraph,
  RichTextText,
  Row,
} from "@mailquilt/core";
import { isMergeTagName, MERGE_TAG } from "@mailquilt/core/internal";
import { isTag } from "domhandler";
import type { ChildNode } from "domhandler";
import { parseDocument } from "htmlparser2";

import type { ImportOptions, ImportWarning } from "./types.js";

const MAILCHIMP_TAG_PATTERN = /\*\|(?<tag>[^*|]+)\|\*/gu;
const KLAVIYO_UNSUB_PATTERN = /\{%\s*unsubscribe_link\s*%\}/giu;
const MERGE_TAG_GLOBAL = new RegExp(MERGE_TAG.source, "gu");
const KLAVIYO_LOOKUP_INNER =
  /^person\s*\|\s*lookup\s*:\s*(?<quote>['"])(?<key>[^'"]+)\k<quote>(?:\s*\|.*)?$/iu;
const ESP_MEMBER_INNER =
  /^(?:person|contact)\.(?<field>[A-Za-z\d_]+)(?:\s*\|.*)?$/iu;
const UNSUBSCRIBE_LINK_INNER = /^unsubscribe_link$/iu;

const ESP_TAG_ALIASES: Readonly<Record<string, string>> = {
  email: "email",
  email_address: "email",
  first_name: "first_name",
  firstname: "first_name",
  fname: "first_name",
  last_name: "last_name",
  lastname: "last_name",
  lname: "last_name",
  unsub: "unsubscribe_url",
  unsubscribe: "unsubscribe_url",
  unsubscribe_link: "unsubscribe_url",
  unsubscribe_url: "unsubscribe_url",
};

const canonicalizeTagKey = (raw: string): string | undefined => {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replaceAll(/\s+/gu, "_")
    .replaceAll(/[{}]/gu, "");
  if (cleaned === "") {
    return undefined;
  }
  const canonical = Object.hasOwn(ESP_TAG_ALIASES, cleaned)
    ? ESP_TAG_ALIASES[cleaned]
    : cleaned;
  return canonical !== undefined && isMergeTagName(canonical)
    ? canonical
    : undefined;
};

/**
 * Normalizes a Klaviyo or HubSpot expression found inside `{{ ... }}` into a
 * canonical Mailquilt Merge Tag name, or returns `undefined` to leave custom
 * tags untouched.
 */
export const normalizeEspMergeTagName = (
  rawInner: string
): string | undefined => {
  const trimmed = rawInner.trim();
  if (trimmed === "") {
    return undefined;
  }
  if (UNSUBSCRIBE_LINK_INNER.test(trimmed)) {
    return "unsubscribe_url";
  }
  const lookupMatch = KLAVIYO_LOOKUP_INNER.exec(trimmed);
  if (lookupMatch?.groups?.key) {
    return canonicalizeTagKey(lookupMatch.groups.key);
  }
  const memberMatch = ESP_MEMBER_INNER.exec(trimmed);
  if (memberMatch?.groups?.field) {
    return canonicalizeTagKey(memberMatch.groups.field);
  }
  return undefined;
};

/**
 * Normalizes Mailchimp (`*|TAG|*`), Klaviyo (`{{ person.* }}`,
 * `{{ person|lookup:'...' }}`, `{% unsubscribe_link %}`), and HubSpot
 * (`{{ contact.* }}`, `{{ unsubscribe_link }}`) merge-tag tokens inside a
 * string into canonical `{{tag}}` Mailquilt Merge Tags.
 */
export const normalizeEspMergeTagsInText = (text: string): string => {
  if (!text.includes("*|") && !text.includes("{%") && !text.includes("{{")) {
    return text;
  }
  let out = text.replaceAll(MAILCHIMP_TAG_PATTERN, (full, tag: string) => {
    const canonical = canonicalizeTagKey(tag);
    return canonical === undefined ? full : `{{${canonical}}}`;
  });
  out = out.replaceAll(KLAVIYO_UNSUB_PATTERN, "{{unsubscribe_url}}");
  out = out.replaceAll(MERGE_TAG_GLOBAL, (full) => {
    const inner = full.slice(2, -2);
    const canonical = normalizeEspMergeTagName(inner);
    return canonical === undefined ? full : `{{${canonical}}}`;
  });
  return out;
};

const normalizeMarks = (
  marks: readonly RichTextMark[] | undefined
): RichTextMark[] | undefined => {
  if (!marks) {
    return undefined;
  }
  return marks.map((mark) =>
    mark.type === "link"
      ? {
          attrs: { href: normalizeEspMergeTagsInText(mark.attrs.href) },
          type: "link",
        }
      : mark
  );
};

type RichInline = RichTextText | RichTextHardBreak | RichTextMergeTag;

const normalizeInlineNode = (node: RichInline): RichInline[] => {
  const marks = normalizeMarks(node.marks);
  if (node.type === "hardBreak") {
    return [{ ...(marks ? { marks } : {}), type: "hardBreak" }];
  }
  if (node.type === "mergeTag") {
    const canonical = normalizeEspMergeTagName(node.attrs.name);
    const attrs =
      canonical === undefined ? node.attrs : { ...node.attrs, name: canonical };
    return [{ attrs, ...(marks ? { marks } : {}), type: "mergeTag" }];
  }
  const normalized = normalizeEspMergeTagsInText(node.text);
  if (normalized === node.text) {
    return [{ ...(marks ? { marks } : {}), text: node.text, type: "text" }];
  }
  const out: RichInline[] = [];
  let cursor = 0;
  for (const match of normalized.matchAll(MERGE_TAG_GLOBAL)) {
    const start = match.index;
    if (start > cursor) {
      out.push({
        ...(marks ? { marks } : {}),
        text: normalized.slice(cursor, start),
        type: "text",
      });
    }
    const name = match[0].slice(2, -2);
    if (isMergeTagName(name)) {
      out.push({
        attrs: { name },
        ...(marks ? { marks } : {}),
        type: "mergeTag",
      });
    } else {
      out.push({
        ...(marks ? { marks } : {}),
        text: match[0],
        type: "text",
      });
    }
    cursor = start + match[0].length;
  }
  if (cursor < normalized.length) {
    out.push({
      ...(marks ? { marks } : {}),
      text: normalized.slice(cursor),
      type: "text",
    });
  }
  return out;
};

const normalizeParagraph = (
  paragraph: RichTextParagraph
): RichTextParagraph => {
  if (!paragraph.content) {
    return paragraph;
  }
  return {
    content: paragraph.content.flatMap(normalizeInlineNode),
    type: "paragraph",
  };
};

const normalizeRichTextDoc = (doc: RichTextDocument): RichTextDocument => ({
  content: doc.content.map((node) => {
    if (node.type === "paragraph") {
      return normalizeParagraph(node);
    }
    return {
      content: node.content.map((item) => ({
        content: [normalizeParagraph(item.content[0])],
        type: "listItem",
      })),
      type: node.type,
    };
  }),
  type: "doc",
});

const normalizeHeadingDoc = (
  doc: RichTextHeadingDocument
): RichTextHeadingDocument => ({
  content: doc.content.map(normalizeParagraph),
  type: "doc",
});

const normalizeVideoBlockMergeTags = (
  block: Extract<Block, { type: "video" }>
): Block => {
  if (block.props.url === undefined && block.props.alt === undefined) {
    return block;
  }
  return {
    ...block,
    props: {
      ...block.props,
      ...(block.props.alt === undefined
        ? {}
        : { alt: normalizeEspMergeTagsInText(block.props.alt) }),
      ...(block.props.url === undefined
        ? {}
        : { url: normalizeEspMergeTagsInText(block.props.url) }),
    },
  };
};

const normalizeBlockMergeTags = (block: Block): Block => {
  switch (block.type) {
    case "heading": {
      return {
        ...block,
        props: {
          ...block.props,
          content: normalizeHeadingDoc(block.props.content),
        },
      };
    }
    case "text": {
      return {
        ...block,
        props: {
          ...block.props,
          content: normalizeRichTextDoc(block.props.content),
        },
      };
    }
    case "button": {
      return {
        ...block,
        props: {
          ...block.props,
          ...(block.props.href === undefined
            ? {}
            : { href: normalizeEspMergeTagsInText(block.props.href) }),
          label: normalizeEspMergeTagsInText(block.props.label),
        },
      };
    }
    case "image": {
      const nextAlt =
        block.props.alt === undefined
          ? undefined
          : normalizeEspMergeTagsInText(block.props.alt);
      const nextHref =
        block.props.href === undefined
          ? undefined
          : normalizeEspMergeTagsInText(block.props.href);
      const nextSrc =
        block.props.src === undefined
          ? undefined
          : normalizeEspMergeTagsInText(block.props.src);
      if (
        nextAlt === block.props.alt &&
        nextHref === block.props.href &&
        nextSrc === block.props.src
      ) {
        return block;
      }
      return {
        ...block,
        props: {
          ...block.props,
          ...(nextAlt === undefined ? {} : { alt: nextAlt }),
          ...(nextHref === undefined ? {} : { href: nextHref }),
          ...(nextSrc === undefined ? {} : { src: nextSrc }),
        },
      };
    }
    case "menu": {
      return {
        ...block,
        props: {
          ...block.props,
          links: block.props.links.map((link) => ({
            ...link,
            ...(link.label === undefined
              ? {}
              : { label: normalizeEspMergeTagsInText(link.label) }),
            ...(link.url === undefined
              ? {}
              : { url: normalizeEspMergeTagsInText(link.url) }),
          })),
        },
      };
    }
    case "table": {
      return {
        ...block,
        props: {
          ...block.props,
          rows: block.props.rows.map((row) =>
            row.map((cell) => {
              const nextText = normalizeEspMergeTagsInText(cell.text);
              return nextText === cell.text
                ? cell
                : { ...cell, text: nextText };
            })
          ),
        },
      };
    }
    case "social": {
      return {
        ...block,
        props: {
          ...block.props,
          links: block.props.links.map((link) =>
            link.url === undefined
              ? link
              : { ...link, url: normalizeEspMergeTagsInText(link.url) }
          ),
        },
      };
    }
    case "video": {
      return normalizeVideoBlockMergeTags(block);
    }
    default: {
      return block;
    }
  }
};

const ESP_CDN_HOSTS = new Set([
  "cdn-images.mailchimp.com",
  "d3k81ch9hvuctc.cloudfront.net",
  "gallery.mailchimp.com",
  "images.klaviyo.com",
  "mcusercontent.com",
  "static.klaviyo.com",
]);

const HUBSPOT_CDN_PATTERN =
  /(?:^|\.)(?:hs-fs\.)?hubspotusercontent(?:-[a-z\d]+|\d+)?\.net$/u;

const CSS_URL_PATTERN = /url\(\s*['"]?(?<url>[^'")\s]+)['"]?\s*\)/giu;

const HTTP_AUTHORITY_PATTERN = /^https?:\/\/(?<authority>[^/?#\\]+)/iu;

/**
 * Returns the matched ESP CDN hostname when `rawUrl` points to a known
 * Mailchimp, Klaviyo, or HubSpot asset CDN host, or `undefined` otherwise.
 */
export const matchEspCdnHost = (rawUrl: string): string | undefined => {
  const match = HTTP_AUTHORITY_PATTERN.exec(rawUrl.trim());
  const authority = match?.groups?.authority;
  if (!authority) {
    return undefined;
  }
  const atIndex = authority.lastIndexOf("@");
  const hostPort = atIndex === -1 ? authority : authority.slice(atIndex + 1);
  const hostname = hostPort
    .replace(/:\d+$/u, "")
    .toLowerCase()
    .replace(/\.$/u, "");
  if (hostname === "") {
    return undefined;
  }
  if (ESP_CDN_HOSTS.has(hostname) || hostname.endsWith(".mcusercontent.com")) {
    return hostname;
  }
  if (HUBSPOT_CDN_PATTERN.test(hostname)) {
    return hostname;
  }
  return undefined;
};

const warnedEspUrls = new WeakMap<ImportWarning[], Set<string>>();

const normalizeAssetUrlKey = (rawUrl: string): string => {
  const trimmed = rawUrl.trim();
  const hashIndex = trimmed.indexOf("#");
  const withoutHash = hashIndex === -1 ? trimmed : trimmed.slice(0, hashIndex);
  const match = HTTP_AUTHORITY_PATTERN.exec(withoutHash);
  if (!match) {
    return withoutHash;
  }
  const authorityEnd = match[0].length;
  return `${withoutHash.slice(0, authorityEnd).toLowerCase()}${withoutHash.slice(authorityEnd)}`;
};

export const warnIfEspAsset = (
  rawUrl: string | undefined,
  warnings: ImportWarning[],
  path: string
): void => {
  if (rawUrl === undefined) {
    return;
  }
  const host = matchEspCdnHost(rawUrl);
  if (host === undefined) {
    return;
  }
  let seen = warnedEspUrls.get(warnings);
  if (!seen) {
    seen = new Set<string>();
    warnedEspUrls.set(warnings, seen);
  }
  const key = normalizeAssetUrlKey(rawUrl);
  if (seen.has(key)) {
    return;
  }
  seen.add(key);
  warnings.push({
    code: "external-esp-asset",
    message: `Asset URL is hosted on an external ESP CDN (${host}). Re-host it on your own CDN before sending.`,
    path,
  });
};

export const warnIfEspCssUrls = (
  cssValue: string | undefined,
  warnings: ImportWarning[],
  path: string
): void => {
  if (cssValue === undefined) {
    return;
  }
  for (const match of cssValue.matchAll(CSS_URL_PATTERN)) {
    warnIfEspAsset(match.groups?.url, warnings, path);
  }
};

const scanHtmlBlockEspAssets = (
  html: string,
  warnings: ImportWarning[],
  path: string
): void => {
  const dom = parseDocument(html);
  const stack: ChildNode[] = [...dom.children];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || !isTag(node)) {
      continue;
    }
    const tag = node.name.toLowerCase();
    if (tag === "img") {
      warnIfEspAsset(node.attribs.src, warnings, `${path}.img.src`);
    }
    if (node.attribs.background) {
      warnIfEspAsset(
        node.attribs.background,
        warnings,
        `${path}.${tag}.background`
      );
    }
    if (node.attribs.style) {
      for (const match of node.attribs.style.matchAll(CSS_URL_PATTERN)) {
        warnIfEspAsset(match.groups?.url, warnings, `${path}.${tag}.style`);
      }
    }
    for (let i = node.children.length - 1; i >= 0; i -= 1) {
      const child = node.children[i];
      if (child) {
        stack.push(child);
      }
    }
  }
};

const scanBlockEspAssets = (
  block: Block,
  warnings: ImportWarning[],
  path: string
): void => {
  switch (block.type) {
    case "image": {
      warnIfEspAsset(block.props.src, warnings, `${path}.src`);
      break;
    }
    case "video": {
      warnIfEspAsset(block.props.thumbnail, warnings, `${path}.thumbnail`);
      warnIfEspAsset(
        block.props.playThumbnail,
        warnings,
        `${path}.playThumbnail`
      );
      break;
    }
    case "html": {
      scanHtmlBlockEspAssets(block.props.html, warnings, path);
      break;
    }
    default: {
      break;
    }
  }
};

/**
 * Applies optional ESP migration passes (`normalizeMergeTags` and
 * `flagExternalEspAssets`) to imported rows before document validation.
 */
export const applyEspPostPasses = (
  rows: Row[],
  warnings: ImportWarning[],
  options: ImportOptions
): Row[] => {
  const shouldNormalize = options.normalizeMergeTags === true;
  const shouldFlagAssets = options.flagExternalEspAssets === true;
  if (!shouldNormalize && !shouldFlagAssets) {
    return rows;
  }
  return rows.map((row, rowIndex) => {
    const rowPath = `rows[${rowIndex}]`;
    if (shouldFlagAssets) {
      warnIfEspAsset(
        row.props.backgroundImage?.url,
        warnings,
        `${rowPath}.backgroundImage.url`
      );
    }
    return {
      ...row,
      columns: row.columns.map((column, colIndex) => {
        const colPath = `${rowPath}.columns[${colIndex}]`;
        if (shouldFlagAssets) {
          warnIfEspAsset(
            column.props.backgroundImage?.url,
            warnings,
            `${colPath}.backgroundImage.url`
          );
        }
        return {
          ...column,
          blocks: column.blocks.map((block, blockIndex) => {
            const nextBlock = shouldNormalize
              ? normalizeBlockMergeTags(block)
              : block;
            if (shouldFlagAssets) {
              scanBlockEspAssets(
                nextBlock,
                warnings,
                `${colPath}.blocks[${blockIndex}]`
              );
            }
            return nextBlock;
          }),
        };
      }),
    };
  });
};
