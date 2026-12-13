import { textBlock } from "./blocks.js";
import { createId, DOCUMENT_VERSION } from "./document.js";
import type {
  BlocksDocument,
  HtmlDocument,
  HtmlEmailSettings,
} from "./document.js";

/**
 * How wide a new email is, in pixels.
 * For Mail Quilt's own packages: not documented, and not yet a promise to hosts.
 */
export const NEW_EMAIL_WIDTH = 600;

const DEFAULT_HTML_EMAIL = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title></title>
  </head>
  <body style="margin:0;padding:24px;background-color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#111827;">
    <p style="margin:0;">Start writing your HTML email.</p>
  </body>
</html>
`;

/** Creates a new email with one Row, one Column and one empty Text Block. */
export const createEmail = (): BlocksDocument => ({
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: createId(),
              props: structuredClone(textBlock.defaults),
              type: "text",
            },
          ],
          id: createId(),
          props: {},
          width: 100,
        },
      ],
      id: createId(),
      props: {},
    },
  ],
  settings: {
    backgroundColor: "#ffffff",
    fontFamily: "Arial, Helvetica, sans-serif",
    width: NEW_EMAIL_WIDTH,
  },
  version: DOCUMENT_VERSION,
});

/** Options for `createHtmlEmail`. */
export interface CreateHtmlEmailOptions {
  /** Initial raw email HTML. Defaults to a minimal valid HTML5 email skeleton. */
  html?: string;
  /** Optional HTML email settings (`language`, `preheader`, `direction`, etc.). */
  settings?: HtmlEmailSettings;
  /** Optional saved Blocks snapshot for lossless revert back to Blocks Mode. */
  previousBlocks?: BlocksDocument;
}

/** Creates a new Full HTML Mode email (`kind: "html"`, Format `v7`). */
export const createHtmlEmail = (
  options: CreateHtmlEmailOptions = {}
): HtmlDocument => ({
  html: options.html ?? DEFAULT_HTML_EMAIL,
  kind: "html",
  ...(options.previousBlocks
    ? { previousBlocks: structuredClone(options.previousBlocks) }
    : {}),
  settings: options.settings ? structuredClone(options.settings) : {},
  version: DOCUMENT_VERSION,
});
