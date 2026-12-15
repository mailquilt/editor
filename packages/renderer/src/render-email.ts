import { isHtmlDocument, loadDocument, MailQuiltError } from "@mailquilt/core";
import type { EmailDocument, HtmlDocument } from "@mailquilt/core";

import type { RenderEmailOptions } from "./compile-html.js";
import {
  rewriteMergeTagsInString,
  substituteSampleString,
  substituteString,
} from "./dynamic-render.js";

const compileBlocksDocument = async (
  document: Extract<EmailDocument, { kind: "blocks" }>,
  options: RenderEmailOptions
) => {
  const { compileDocumentToHtml } = await import("./compile-html.js");
  return compileDocumentToHtml(document, options);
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
  return compileBlocksDocument(document, options);
};

/**
 * Renders a saved Mail Quilt email (`BlocksDocument` or `HtmlDocument`) into
 * client-tested HTML. Compiles `BlocksDocument` with the built-in email HTML
 * compiler (loaded lazily on first call) and passes `HtmlDocument` through
 * without loading the compiler.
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
  // First, so that a refused document never loads the HTML compiler.
  const loaded = loadDocument(document);
  if (!loaded.ok) {
    throw new MailQuiltError(loaded.code, loaded.reason);
  }
  return await renderLoadedDocument(loaded.document, options);
};
