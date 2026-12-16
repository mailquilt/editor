import { textBlock } from "./blocks.js";
import { createId, DOCUMENT_VERSION } from "./document.js";
import type {
  BlocksDocument,
  EmailSettings,
  HtmlDocument,
  HtmlEmailSettings,
} from "./document.js";

/**
 * How wide a new email is, in pixels.
 * For Mailquilt's own packages: not documented, and not yet a promise to hosts.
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

/** Options for `createEmail()`. */
export interface CreateEmailOptions {
  /**
   * When `true`, creates an email with zero Rows (`rows: []`) so `<mailquilt-editor>`
   * displays the Starter email start screen when `starterEmails` are provided.
   * Defaults to `false` (starts with one Row containing an empty Text Block).
   */
  empty?: boolean;
  /** Optional overrides merged into the default `EmailSettings` (such as `language`, `preheader`, or `width`). */
  settings?: Partial<EmailSettings>;
}

/**
 * Creates a new Format `v7` `BlocksDocument`.
 *
 * By default, creates one Row, one Column, and one empty Text Block. Pass
 * `{ empty: true }` for an empty email with zero Rows (for example to trigger
 * the Starter email picker in `<mailquilt-editor>`).
 *
 * @param options - Optional initial layout and settings overrides.
 * @returns A fresh Format `v7` `BlocksDocument`.
 * @example
 * ```ts
 * const email = createEmail({
 *   settings: { language: "en", preheader: "Welcome to Acme" },
 * });
 * const starterScreen = createEmail({ empty: true });
 * ```
 */
export const createEmail = (
  options: CreateEmailOptions = {}
): BlocksDocument => {
  const overrides = options.settings
    ? Object.fromEntries(
        Object.entries(structuredClone(options.settings)).filter(
          ([, value]) => value !== undefined
        )
      )
    : {};
  const settings: EmailSettings = {
    backgroundColor: "#ffffff",
    fontFamily: "Arial, Helvetica, sans-serif",
    width: NEW_EMAIL_WIDTH,
    ...overrides,
  };
  return {
    kind: "blocks",
    rows: options.empty
      ? []
      : [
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
    settings,
    version: DOCUMENT_VERSION,
  };
};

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
  settings: options.settings
    ? (Object.fromEntries(
        Object.entries(structuredClone(options.settings)).filter(
          ([, value]) => value !== undefined
        )
      ) as HtmlEmailSettings)
    : {},
  version: DOCUMENT_VERSION,
});
