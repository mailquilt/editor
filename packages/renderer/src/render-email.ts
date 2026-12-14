import { isHtmlDocument, loadDocument, MailQuiltError } from "@mailquilt/core";
import type { EmailDocument, HtmlDocument } from "@mailquilt/core";

import {
  rewriteMergeTagsInString,
  substituteSampleString,
  substituteString,
} from "./dynamic-render.js";
import { finishHtml } from "./finish-html.js";
import { documentToMjml } from "./to-mjml.js";
import type { RenderEmailOptions } from "./to-mjml.js";

const compileMjml = async ({
  boxes,
  columnBackgrounds,
  direction,
  dynamicWrappers,
  mjml,
  sharedRowWidths,
  videoLines,
}: ReturnType<typeof documentToMjml>) => {
  // `mjml-browser` requires `cheerio` but doesn't list it, so this package does,
  // until https://github.com/mjmlio/mjml/issues/3158 is fixed.
  const { default: compile } = await import("mjml-browser");
  const { html } = await compile(mjml, {
    // MJML would otherwise load some fonts, such as Roboto, from Google.
    // `documentToMjml` writes the email's own web fonts inside `mj-raw`.
    fonts: {},
    validationLevel: "strict",
  });
  return finishHtml(
    html,
    sharedRowWidths,
    boxes,
    videoLines,
    columnBackgrounds,
    dynamicWrappers,
    direction
  );
};

const renderHtmlDocument = (
  document: HtmlDocument,
  options: RenderEmailOptions
): string => {
  const effectiveSyntax =
    options.mergeTagSyntax ?? document.settings.mergeTagSyntax ?? "handlebars";
  if (options.persona !== undefined) {
    return substituteString(document.html, options.persona.values);
  }
  const withSamples =
    options.sampleValues === undefined
      ? document.html
      : substituteSampleString(document.html, options.sampleValues, "html");
  if (effectiveSyntax !== "handlebars") {
    return rewriteMergeTagsInString(withSamples, effectiveSyntax);
  }
  return withSamples;
};

/** Renders a document already accepted by `loadDocument`. */
export const renderLoadedDocument = (
  document: EmailDocument,
  options: RenderEmailOptions = {}
): Promise<string> => {
  if (isHtmlDocument(document)) {
    return Promise.resolve(renderHtmlDocument(document, options));
  }
  return compileMjml(documentToMjml(document, options));
};

/**
 * Renders a saved Mail Quilt email (`BlocksDocument` or `HtmlDocument`) into
 * client-tested HTML. Compiles `BlocksDocument` through MJML (loaded lazily on
 * first call) and passes `HtmlDocument` through without loading MJML.
 *
 * @param document - Mail Quilt email document (`BlocksDocument`, `HtmlDocument`, or older `v1`–`v6` JSON).
 * @param options - Optional locale, Merge Tag syntax, persona, sample values, Custom Blocks, and Social icon URL.
 * @returns The compiled email-client HTML string.
 * @throws {MailQuiltError} Rejects with a typed `MailQuiltError` if `document` fails `loadDocument()`.
 * @example
 * ```ts
 * const html = await renderEmail(savedEmail, {
 *   locale: "en",
 *   mergeTagSyntax: "handlebars",
 * });
 * ```
 */
export const renderEmail = async (
  document: unknown,
  options: RenderEmailOptions = {}
): Promise<string> => {
  // First, so that a refused document never loads MJML.
  const loaded = loadDocument(document);
  if (!loaded.ok) {
    throw new MailQuiltError(loaded.code, loaded.reason);
  }
  return await renderLoadedDocument(loaded.document, options);
};
