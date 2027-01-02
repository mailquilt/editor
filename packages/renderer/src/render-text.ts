import {
  BUILTIN_CUSTOM_BLOCKS,
  formatMergeTag,
  isHtmlDocument,
  loadDocument,
  MailquiltError,
  sanitizeEmailHtml,
} from "@mailquilt/core";
import type {
  Block,
  CustomBlockDefinition,
  CustomBlockRenderContext,
  MergeTagSyntax,
  RichTextParagraph,
  TableCell,
  TestPersona,
} from "@mailquilt/core";
import {
  isHiddenOn,
  menuLinks,
  MERGE_TAG,
  resolveCustomBlockMap,
  SOCIAL_NETWORKS,
  TABLE_LOOK,
  videoLabel,
  videoShown,
} from "@mailquilt/core/internal";

import {
  prepareDynamicDocument,
  rewriteMergeTagsInString,
  substituteString,
} from "./dynamic-render.js";
import { KEEP_CASE_IN_TEXT } from "./text-patterns.js";

// An email as plain text, for email apps that show only text: its words, each
// link's URL, and each Merge Tag as written, so a sending service still fills
// it in.

type Inline = NonNullable<RichTextParagraph["content"]>[number];

const hrefOf = ({ marks }: Inline) =>
  marks?.find((mark) => mark.type === "link")?.attrs.href;

interface Span {
  end: number;
  start: number;
}

/** Writes a Heading's words in capitals, in the email's language. */
type Capitals = (text: string, preserved?: readonly Span[]) => string;

/**
 * Capitals in `language`, or in no language in particular when it isn't a
 * code a browser knows, such as a Merge Tag. Each URL, email address and Merge
 * Tag stays as written, as one could stop working.
 */
const capitalsIn = (language: string | undefined): Capitals => {
  let locale: string | undefined;
  if (language) {
    try {
      [locale] = Intl.getCanonicalLocales(language);
    } catch {
      locale = undefined;
    }
  }
  const upper = (piece: string) =>
    locale === undefined
      ? piece.toUpperCase()
      : piece.toLocaleUpperCase(locale);
  return (text, preserved = []) => {
    const spans = [
      ...preserved,
      ...Array.from(text.matchAll(KEEP_CASE_IN_TEXT), ({ 0: kept, index }) => ({
        end: index + kept.length,
        start: index,
      })),
    ].toSorted((a, b) => a.start - b.start || a.end - b.end);
    let capitals = "";
    let from = 0;
    for (const { end, start } of spans) {
      if (start > from) {
        capitals += upper(text.slice(from, start));
      }
      if (end > from) {
        const keepFrom = Math.max(start, from);
        capitals += text.slice(keepFrom, end);
        from = end;
      }
    }
    return capitals + upper(text.slice(from));
  };
};

/**
 * A run of text as written, in capitals for a Heading, then its link's URL,
 * unless the text already is the URL.
 */
const runToText = (
  run: string,
  href: string | undefined,
  capitals: Capitals | undefined,
  preserved: readonly Span[] = []
) => {
  const isUrl = href === run.trim() || href === `mailto:${run.trim()}`;
  const written = capitals && !isUrl ? capitals(run, preserved) : run;
  return href === undefined || isUrl ? written : `${written} (${href})`;
};

/**
 * A line of text, with a Heading's words in capitals. A link's URL follows its
 * text, read across any change of formatting or line break, so a partly bold
 * link is one.
 */
const lineToText = (
  inline: Inline[] = [],
  capitals?: Capitals,
  syntax?: MergeTagSyntax
) => {
  let line = "";
  // Text with the same link, or none.
  let run = "";
  let preserved: Span[] = [];
  let href: string | undefined;
  // Line breaks wait for the next text, to join its run if it has the same
  // link, or else to follow the URL of the run before.
  let breaks = "";
  for (const node of inline) {
    if (node.type === "hardBreak") {
      breaks += "\n";
      continue;
    }
    const nodeHrefRaw = hrefOf(node);
    const nodeHref =
      nodeHrefRaw === undefined
        ? undefined
        : rewriteMergeTagsInString(nodeHrefRaw, syntax);
    if (nodeHref === href) {
      run += breaks;
    } else {
      line += runToText(run, href, capitals, preserved) + breaks;
      run = "";
      preserved = [];
      href = nodeHref;
    }
    breaks = "";
    if (node.type === "mergeTag") {
      const tag =
        (syntax && syntax !== "handlebars") || node.attrs.fallback
          ? formatMergeTag(node.attrs.name, {
              fallback: node.attrs.fallback,
              syntax,
            })
          : `{{${node.attrs.name}}}`;
      preserved.push({ end: run.length + tag.length, start: run.length });
      run += tag;
    } else if (syntax && syntax !== "handlebars" && MERGE_TAG.test(node.text)) {
      let lastIndex = 0;
      MERGE_TAGS.lastIndex = 0;
      for (
        let match = MERGE_TAGS.exec(node.text);
        match !== null;
        match = MERGE_TAGS.exec(node.text)
      ) {
        if (match.index > lastIndex) {
          run += node.text.slice(lastIndex, match.index);
        }
        const formattedTag = formatMergeTag(match[0].slice(2, -2).trim(), {
          syntax,
        });
        preserved.push({
          end: run.length + formattedTag.length,
          start: run.length,
        });
        run += formattedTag;
        lastIndex = match.index + match[0].length;
      }
      if (lastIndex < node.text.length) {
        run += node.text.slice(lastIndex);
      }
    } else {
      run += node.text;
    }
  }
  return line + runToText(run, href, capitals, preserved) + breaks;
};

const BASIC_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

const decodePlainTextEntities = (text: string) =>
  text.replaceAll(
    /&(?:#(?<dec>\d+)|#[xX](?<hex>[\da-fA-F]+)|(?<named>amp|apos|gt|lt|nbsp|quot));/gu,
    (match, ...args) => {
      const groups = args.at(-1) as {
        dec?: string;
        hex?: string;
        named?: string;
      };
      if (groups.dec !== undefined) {
        const code = Math.trunc(Number(groups.dec));
        return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code) : "";
      }
      if (groups.hex !== undefined) {
        const code = Number.parseInt(groups.hex, 16);
        return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code) : "";
      }
      if (groups.named !== undefined) {
        return BASIC_HTML_ENTITIES[groups.named] ?? match;
      }
      return match;
    }
  );

const SANITIZED_ANCHOR = /<a\b(?<attrs>[^>]*)>(?<inner>[\s\S]*?)<\/a>/giu;
const SANITIZED_HREF = /(?:^|\s)href="(?<href>[^"]+)"/iu;

const formatSanitizedAnchors = (sanitizedHtml: string): string =>
  sanitizedHtml.replaceAll(SANITIZED_ANCHOR, (_match, ...args) => {
    const { attrs, inner } = args.at(-1) as { attrs: string; inner: string };
    const hrefMatch = SANITIZED_HREF.exec(attrs);
    const rawHref = hrefMatch?.groups?.href;
    if (!rawHref) {
      return inner;
    }
    const decodedHref = decodePlainTextEntities(rawHref).trim();
    if (!decodedHref) {
      return inner;
    }
    const visibleLabel = decodePlainTextEntities(
      inner.replaceAll(/<[^>]+>/gu, "")
    )
      .replaceAll(/\s+/gu, " ")
      .trim();
    if (visibleLabel === "") {
      return rawHref;
    }
    if (
      decodedHref === visibleLabel ||
      decodedHref === `mailto:${visibleLabel}`
    ) {
      return inner;
    }
    return `${inner} (${rawHref})`;
  });

/**
 * Sanitizes email HTML and converts it into readable plain text, preserving
 * link URLs (unless `includeLinks: false`) and Merge Tags.
 */
export const htmlToPlainText = (
  rawHtml: string,
  options: { readonly includeLinks?: boolean } = {}
): string => {
  const { includeLinks = true } = options;
  const withoutHead = rawHtml
    .replaceAll(/<head\b[^>]*>[\s\S]*?<\/head>/giu, "")
    .replaceAll(/<style\b[^>]*>[\s\S]*?<\/style>/giu, "")
    .replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/giu, "")
    .replaceAll(
      /<div\b[^>]*\sdata-mq-preheader\s*=\s*(?:"true"|'true'|true)(?=[\s/>])[^>]*>[\s\S]*?<\/div>/giu,
      ""
    );
  const sanitized = sanitizeEmailHtml(withoutHead, {
    allowMsoConditionals: false,
  });
  if (sanitized.trim() === "") {
    return "";
  }
  const withLinks = includeLinks
    ? formatSanitizedAnchors(sanitized)
    : sanitized;
  const withBreaks = withLinks
    .replaceAll(/<br\s*\/?>/giu, "\n")
    .replaceAll(
      /<\/(?:p|div|li|tr|h[1-6]|blockquote|caption|figcaption)>/giu,
      "\n"
    )
    .replaceAll(/<hr\s*\/?>/giu, "\n")
    .replaceAll(/<\/(?:td|th)>/giu, " ")
    .replaceAll(/<[^>]+>/gu, "");
  return decodePlainTextEntities(withBreaks)
    .split("\n")
    .map((line) => line.replaceAll(/[ \t\f\r]+/gu, " ").trim())
    .join("\n")
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim();
};

const formatTableRow = (row: readonly TableCell[]) =>
  row.map(({ text }) => text.replaceAll(/\s+/gu, " ").trim()).join(" | ");

const tableToText = ({
  headerRow = TABLE_LOOK.headerRow,
  rows,
}: Extract<Block, { type: "table" }>["props"]) => {
  if (headerRow && rows.length > 0) {
    const [head, ...body] = rows;
    const headLine = head ? formatTableRow(head) : "";
    if (body.length === 0) {
      return headLine;
    }
    const separator = "-".repeat(Math.max(3, headLine.length));
    return [headLine, separator, ...body.map(formatTableRow)].join("\n");
  }
  return rows.map(formatTableRow).join("\n");
};

const customBlockToText = (
  props: Extract<Block, { type: "custom" }>["props"],
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>,
  renderContext: CustomBlockRenderContext
) => {
  const definition = customBlocks.get(props.customType);
  if (!definition) {
    return "";
  }
  if (definition.renderText) {
    return definition.renderText(props.data, renderContext);
  }
  return htmlToPlainText(definition.renderHtml(props.data, renderContext));
};

const videoToText = (props: Extract<Block, { type: "video" }>["props"]) => {
  const shown = videoShown(props);
  // Until it has a link and a thumbnail, it's left out, as in the HTML.
  if (!shown) {
    return "";
  }
  const alt = props.alt?.trim() ? `[${props.alt}]` : "";
  if (shown.line) {
    return [alt, `${videoLabel(props)}: ${shown.url}`]
      .filter(Boolean)
      .join("\n");
  }
  return alt ? `${alt} (${shown.url})` : shown.url;
};

const imageToText = ({
  alt = "",
  href,
  src,
}: Extract<Block, { type: "image" }>["props"]) => {
  // Until it has a URL, there's no image, as in the HTML.
  if (src === undefined || alt.trim() === "") {
    return "";
  }
  return href === undefined ? `[${alt}]` : `[${alt}] (${href})`;
};

/** A Block as text, or nothing for one with no words. */
const blockToText = (
  block: Block,
  capitals: Capitals,
  customBlocks: ReadonlyMap<string, CustomBlockDefinition>,
  renderContext: CustomBlockRenderContext,
  syntax?: MergeTagSyntax
) => {
  switch (block.type) {
    case "heading": {
      return block.props.content.content
        .map((paragraph) => lineToText(paragraph.content, capitals, syntax))
        .join("\n");
    }
    case "text": {
      return block.props.content.content
        .map((node) =>
          node.type === "paragraph"
            ? lineToText(node.content, undefined, syntax)
            : node.content
                .map(
                  ({ content: [item] }, index) =>
                    `${node.type === "bulletList" ? "-" : `${index + 1}.`} ${lineToText(item.content, undefined, syntax)}`
                )
                .join("\n")
        )
        .join("\n");
    }
    case "button": {
      const { href, label } = block.props;
      const text = href === undefined ? label : `${label}: ${href}`;
      return rewriteMergeTagsInString(text, syntax);
    }
    case "image": {
      return rewriteMergeTagsInString(imageToText(block.props), syntax);
    }
    case "social": {
      return rewriteMergeTagsInString(
        block.props.links
          .flatMap(({ network, url }) =>
            url === undefined ? [] : [`${SOCIAL_NETWORKS[network]}: ${url}`]
          )
          .join("\n"),
        syntax
      );
    }
    case "menu": {
      return rewriteMergeTagsInString(
        menuLinks(block.props)
          .shown.map(({ label, url }) => `${label}: ${url}`)
          .join("\n"),
        syntax
      );
    }
    case "video": {
      return rewriteMergeTagsInString(videoToText(block.props), syntax);
    }
    case "divider":
    case "spacer": {
      return "";
    }
    case "html": {
      return rewriteMergeTagsInString(
        htmlToPlainText(block.props.html),
        syntax
      );
    }
    case "table": {
      return rewriteMergeTagsInString(tableToText(block.props), syntax);
    }
    case "custom": {
      return rewriteMergeTagsInString(
        customBlockToText(block.props, customBlocks, renderContext),
        syntax
      );
    }
    // Never reached, as core checked each Block's type. A type this doesn't
    // handle fails to compile here.
    default: {
      const unknown: never = block;
      throw new Error(`Can't write unknown Block ${JSON.stringify(unknown)}`);
    }
  }
};

const MERGE_TAGS = new RegExp(MERGE_TAG.source, "gu");

/** Options for `renderText`. */
export interface RenderTextOptions {
  /**
   * Sample values for Merge Tags, keyed by tag name. Any `{{name}}` whose
   * trimmed name has a string value in `sampleValues` is replaced with that
   * value; tags not listed stay as written.
   */
  sampleValues?: Readonly<Record<string, string>> | undefined;
  /**
   * Custom Block definitions used to render `custom` Blocks. Built-in Custom
   * Blocks (such as `countdown`) are included automatically unless overridden.
   */
  customBlocks?: readonly CustomBlockDefinition[] | undefined;
  /** Optional translation locale key resolved from `document.translations`. */
  locale?: string | undefined;
  /** Optional ESP syntax for Merge Tags. Overrides `settings.mergeTagSyntax`. */
  mergeTagSyntax?: MergeTagSyntax | undefined;
  /** Optional Test Persona used to evaluate Conditions, expand Loops, and fill Merge Tags. */
  persona?: TestPersona | undefined;
}

const applySampleValues = (
  text: string,
  sampleValues: Readonly<Record<string, string>>
) =>
  text.replaceAll(MERGE_TAGS, (tag) => {
    const name = tag.slice(2, -2).trim();
    if (!Object.hasOwn(sampleValues, name)) {
      return tag;
    }
    const sample = sampleValues[name];
    return typeof sample === "string" ? sample : tag;
  });

/**
 * Synchronously writes a saved email (`BlocksDocument` or `HtmlDocument`) as
 * plain text without loading the HTML email compiler. Uses `settings.plainText` when
 * set (applying `locale`, `persona`, `sampleValues`, and `mergeTagSyntax`); otherwise
 * converts desktop-visible Blocks (or HTML) into clean text.
 *
 * @param document - Mailquilt email document (`BlocksDocument`, `HtmlDocument`, or older `v1`–`v6` JSON).
 * @param options - Optional locale, Merge Tag syntax, persona, sample values, and Custom Blocks.
 * @returns Plain-text representation of the email.
 * @throws {MailquiltError} Synchronously if `document` fails `loadDocument()`.
 * @example
 * ```ts
 * const text = renderText(savedEmail, { sampleValues: { first_name: "Ada" } });
 * ```
 */
export const renderText = (
  document: unknown,
  options: RenderTextOptions = {}
): string => {
  const loaded = loadDocument(document);
  if (!loaded.ok) {
    throw new MailquiltError(loaded.code, loaded.reason);
  }
  if (isHtmlDocument(loaded.document)) {
    const { html, settings } = loaded.document;
    const effectiveSyntax =
      options.mergeTagSyntax ?? settings.mergeTagSyntax ?? "handlebars";
    const baseText =
      settings.plainText === undefined
        ? htmlToPlainText(html)
        : settings.plainText;
    let substituted = baseText;
    if (options.persona !== undefined) {
      substituted = substituteString(baseText, options.persona.values);
    } else if (options.sampleValues !== undefined) {
      substituted = applySampleValues(baseText, options.sampleValues);
    }
    return effectiveSyntax === "handlebars"
      ? substituted
      : rewriteMergeTagsInString(substituted, effectiveSyntax);
  }
  const { document: prepared } = prepareDynamicDocument(loaded.document, {
    locale: options.locale,
    persona: options.persona,
    sampleValues: options.sampleValues,
  });
  const { rows, settings } = prepared;
  const effectiveSyntax =
    options.mergeTagSyntax ?? settings.mergeTagSyntax ?? "handlebars";
  if (settings.plainText !== undefined) {
    return effectiveSyntax === "handlebars"
      ? settings.plainText
      : rewriteMergeTagsInString(settings.plainText, effectiveSyntax);
  }
  const capitals = capitalsIn(settings.language);
  const customBlocks = resolveCustomBlockMap(
    options.customBlocks,
    BUILTIN_CUSTOM_BLOCKS
  );
  const renderContext: CustomBlockRenderContext = {
    device: "desktop",
    sampleValues:
      options.persona === undefined ? options.sampleValues : undefined,
    settings,
    style: settings.style ?? {},
  };
  return rows
    .filter((row) => !isHiddenOn(row, "desktop"))
    .flatMap((row) => row.columns)
    .flatMap((column) => column.blocks)
    .filter((block) => !isHiddenOn(block, "desktop"))
    .map((block) =>
      blockToText(block, capitals, customBlocks, renderContext, effectiveSyntax)
    )
    .filter((block) => block.trim() !== "")
    .join("\n\n");
};
