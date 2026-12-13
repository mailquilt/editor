import { isHtmlDocument, loadDocument } from "@mailquilt/core";
import type { EmailDocument, HtmlDocument } from "@mailquilt/core";

import {
  rewriteMergeTagsInString,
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
  if (effectiveSyntax !== "handlebars") {
    return rewriteMergeTagsInString(document.html, effectiveSyntax);
  }
  return document.html;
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
 * Renders a saved email as HTML for email clients. `document` can be any value,
 * such as JSON read from a database, because it's checked first: the promise
 * rejects with the reason if it isn't an email Mail Quilt accepts. Supports both
 * Blocks documents (compiled via MJML) and Full HTML documents (returned intact
 * with optional persona/syntax processing, without loading MJML).
 */
export const renderEmail = async (
  document: unknown,
  options: RenderEmailOptions = {}
) => {
  // First, so that a refused document never loads MJML.
  const loaded = loadDocument(document);
  if (!loaded.ok) {
    throw new Error(loaded.reason);
  }
  return await renderLoadedDocument(loaded.document, options);
};
