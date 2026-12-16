import { isHtmlDocument, loadDocument, MailquiltError } from "@mailquilt/core";
import type { EmailDocument, HtmlDocument } from "@mailquilt/core";

import type {
  RenderEmailOptions,
  RenderPreviewOptions,
} from "./compile-html.js";
import {
  rewriteMergeTagsInString,
  substituteHtmlTemplate,
} from "./dynamic-render.js";
import { renderText } from "./render-text.js";
import type { RenderTextOptions } from "./render-text.js";

const loadCompiler = () => import("./compile-html.js");

const compileBlocksDocument = async (
  document: Extract<EmailDocument, { kind: "blocks" }>,
  options: RenderEmailOptions
) => {
  const { compileDocumentToHtml } = await loadCompiler();
  return compileDocumentToHtml(document, options);
};

const compileBlocksPreview = async (
  document: Extract<EmailDocument, { kind: "blocks" }>,
  options: RenderPreviewOptions
) => {
  const { compileDocumentToPreviewHtml } = await loadCompiler();
  return compileDocumentToPreviewHtml(document, options);
};

const renderHtmlDocument = (
  document: HtmlDocument,
  options: RenderEmailOptions
): string => {
  const effectiveSyntax =
    options.mergeTagSyntax ?? document.settings.mergeTagSyntax ?? "handlebars";
  let substituted = document.html;
  if (options.persona !== undefined) {
    substituted = substituteHtmlTemplate(document.html, {
      personaValues: options.persona.values,
    });
  } else if (options.sampleValues !== undefined) {
    substituted = substituteHtmlTemplate(document.html, {
      sampleValues: options.sampleValues,
    });
  }
  if (effectiveSyntax !== "handlebars") {
    return rewriteMergeTagsInString(substituted, effectiveSyntax);
  }
  return substituted;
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
 * Renders a saved Mailquilt email (`BlocksDocument` or `HtmlDocument`) into
 * client-tested HTML. Compiles `BlocksDocument` with the built-in email HTML
 * compiler (loaded lazily on first call) and passes `HtmlDocument` through
 * without loading the compiler.
 *
 * @param document - Mailquilt email document (`BlocksDocument`, `HtmlDocument`, or older `v1`–`v6` JSON).
 * @param options - Optional locale, Merge Tag syntax, persona, sample values, Custom Blocks, and Social icon URL.
 * @returns The compiled email-client HTML string.
 * @throws {MailquiltError} Rejects with a typed `MailquiltError` if `document` fails `loadDocument()`.
 */
export const renderEmail = async (
  document: unknown,
  options: RenderEmailOptions = {}
): Promise<string> => {
  // First, so that a refused document never loads the HTML compiler.
  const loaded = loadDocument(document);
  if (!loaded.ok) {
    throw new MailquiltError(loaded.code, loaded.reason);
  }
  return await renderLoadedDocument(loaded.document, options);
};

/**
 * Renders a Mailquilt email into interactive browser-preview HTML for custom
 * editors, with optional `data-mq-row-id`, `data-mq-column-id`,
 * `data-mq-block-id`, and `data-mq-block-type` attributes and clickable
 * placeholders for empty Columns and Blocks. Never mutates `renderEmail()`
 * export output.
 */
export const renderPreview = async (
  document: unknown,
  options: RenderPreviewOptions = {}
): Promise<string> => {
  const loaded = loadDocument(document);
  if (!loaded.ok) {
    throw new MailquiltError(loaded.code, loaded.reason);
  }
  if (isHtmlDocument(loaded.document)) {
    return renderHtmlDocument(loaded.document, options);
  }
  return await compileBlocksPreview(loaded.document, options);
};

/** Synchronous renderer handle returned by `createRenderer()` after preloading the compiler. */
export interface SyncRenderer {
  readonly renderEmail: (
    document: unknown,
    options?: RenderEmailOptions
  ) => string;
  readonly renderPreview: (
    document: unknown,
    options?: RenderPreviewOptions
  ) => string;
  readonly renderText: (
    document: unknown,
    options?: RenderTextOptions
  ) => string;
}

/**
 * Preloads the email HTML compiler once and returns a synchronous renderer
 * (`renderEmail`, `renderPreview`, `renderText`) for high-throughput servers
 * and flicker-free custom editor previews.
 */
export const createRenderer = async (): Promise<SyncRenderer> => {
  const { compileDocumentToHtml, compileDocumentToPreviewHtml } =
    await loadCompiler();
  return {
    renderEmail: (document, options = {}) => {
      const loaded = loadDocument(document);
      if (!loaded.ok) {
        throw new MailquiltError(loaded.code, loaded.reason);
      }
      if (isHtmlDocument(loaded.document)) {
        return renderHtmlDocument(loaded.document, options);
      }
      return compileDocumentToHtml(loaded.document, options);
    },
    renderPreview: (document, options = {}) => {
      const loaded = loadDocument(document);
      if (!loaded.ok) {
        throw new MailquiltError(loaded.code, loaded.reason);
      }
      if (isHtmlDocument(loaded.document)) {
        return renderHtmlDocument(loaded.document, options);
      }
      return compileDocumentToPreviewHtml(loaded.document, options);
    },
    renderText,
  };
};
