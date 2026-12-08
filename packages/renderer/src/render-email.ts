import type { BlocksDocument } from "@mailquilt/core";

import { finishHtml } from "./finish-html.js";
import { documentToMjml, toMjml } from "./to-mjml.js";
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

/** Renders a document already accepted by `loadDocument`. */
export const renderLoadedDocument = (
  document: BlocksDocument,
  options: RenderEmailOptions = {}
) => compileMjml(documentToMjml(document, options));

/**
 * Renders a saved email as HTML for email clients. `document` can be any value,
 * such as JSON read from a database, because it's checked first: the promise
 * rejects with the reason if it isn't an email Mail Quilt accepts. MJML loads the
 * first time it's called. The Social Block's icons load from jsDelivr, unless
 * `socialIconsUrl` gives a folder of the Host app's own.
 */
export const renderEmail = async (
  document: unknown,
  options: RenderEmailOptions = {}
) => {
  // First, so that a refused document never loads MJML.
  const built = toMjml(document, options);
  const html = await compileMjml(built);
  return html;
};
