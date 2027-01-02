# @mailquilt/renderer

Turns a Mailquilt Editor Format `v7` email (`BlocksDocument` or `HtmlDocument`) into email-client HTML and plain text, and runs pre-flight checks (`checkEmail()`). Runs without a DOM in Node and browsers.

Part of the standalone MIT [Mailquilt Editor](https://editor.mailquilt.com/docs/packages) suite: a Web Component email editor, direct email HTML compiler (no MJML), and WCAG 2.2 AA tested ([accessibility statement](https://editor.mailquilt.com/docs/accessibility)) for any web app.

## Prerequisites

- **Node.js `>=22`** (or Chrome/Edge 110+, Firefox 115+, Safari 16.4+ in the browser).
- **ES modules only** (`"type": "module"`). No CommonJS `require()` build.
- **Zero DOM & zero MJML or HTML-parser dependencies:** depends only on `@mailquilt/core` (which uses `valibot`), without pulling in any editor UI code or DOM library.

## Install

```bash
npm install @mailquilt/renderer
```

## Quick start

```ts
import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";

try {
  // 1. Render email-client HTML (the block HTML compiler loads lazily on first call)
  const html = await renderEmail(savedEmail, {
    locale: "en",
    mergeTagSyntax: "handlebars",
    socialIconsUrl: "https://cdn.example.com/mail-icons/",
  });

  // 2. Render plain text synchronously (never loads the HTML compiler)
  const text = renderText(savedEmail, { locale: "en" });

  // 3. Run pre-flight checks (pass `html` to avoid rendering twice)
  const findings = await checkEmail(savedEmail, {
    compatibility: true,
    html,
    mergeTags: [
      { name: "first_name" },
      { name: "unsubscribe_url", unsubscribe: true },
    ],
  });

  // Filter out non-blocking Can I email advisories before gating a send
  const blocking = findings.filter((p) => p.severity !== "advisory");
  if (blocking.length > 0) {
    console.error("Blocked send:", blocking.map((p) => `${p.code}: ${p.message}`));
  }
} catch (error) {
  // renderEmail, renderText, and checkEmail fail with MailquiltError if the document is invalid
  console.error("Invalid email document:", error);
}
```

## Key exports

- **`renderEmail(document, options?)`:** Async. Compiles `BlocksDocument` directly into client-tested email HTML (table layout, Outlook MSO/VML, responsive CSS), or passes `HtmlDocument` through without loading the block compiler. Supports `customBlocks`, `locale`, `mergeTagSyntax`, `persona`, `sampleValues`, and `socialIconsUrl`.
- **`renderPreview(document, options?)` & `createRenderer()`:** Canvas-ready preview HTML with `data-mq-row-id`/`data-mq-column-id`/`data-mq-block-id` anchors, clickable empty placeholders, and `renderCanvas()` support (`createRenderer()` warms the compiler once for synchronous `renderEmail`/`renderPreview`/`renderText`).
- **`renderText(document, options?)` & `htmlToPlainText(rawHtml, options?)`:** Synchronous. `renderText()` returns `settings.plainText` when set, or converts Blocks/HTML into clean plain text while keeping link URLs and Merge Tags intact (`customBlocks`, `locale`, `mergeTagSyntax`, `persona`, `sampleValues`). `htmlToPlainText()` sanitizes and converts arbitrary email HTML strings directly to readable plain text without a DOM.
- **`checkEmail(document, options?)`:** Async. Returns `Problem[]` covering Gmail 102 KB clipping, accessibility (alt text, contrast, language, RTL direction, vague link text), Merge Tags (unknown or missing fallback), Brand Check guardrails (`brand`), offline Can I email advisories (`compatibility`), async broken-link checks (`checkLinks` with `signal`), `customBlocks`, and custom host `rules`.
- **Rich text, size & icon helpers:** `richTextToHtml()`, `headingToHtml()`, `socialIconUrl()`, `GMAIL_CLIP_BYTES`, and `gmailKilobytes()`.

## Important defaults and gotchas

- **Sync throw vs async rejection:** `renderText()` **throws synchronously** with a typed `MailquiltError` (also re-exported from `@mailquilt/renderer`) if `document` fails `loadDocument()`, whereas `renderEmail()` and `checkEmail()` reject with `MailquiltError`.
- **Advisory vs blocking findings:** When `compatibility: true` is passed to `checkEmail()`, Can I email advisories carry `severity: "advisory"`. Filter on `problem.severity !== "advisory"` if you use `checkEmail()` as a send or CI gate.
- **`HtmlDocument` skips the block HTML compiler:** Calling `renderEmail()` on a Full HTML mode document (`kind: "html"`) never loads the block compiler; it returns `document.html` with optional `mergeTagSyntax` rewriting, `persona` evaluation, or HTML-escaped `sampleValues` substitution.
- **Social Block icons default to jsDelivr:** Icons are PNGs in this package's `icons/` folder (`icons/NOTICE.md` credits trademarks) and load from jsDelivr at this package's exact version unless you host a copy and pass `socialIconsUrl`.

## Related packages

- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core): Document schemas, Commands, Operations, and Custom Blocks.
- [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor): `<mailquilt-editor>` and `<mailquilt-shell>` Web Components.
- [`@mailquilt/editor-cli`](https://www.npmjs.com/package/@mailquilt/editor-cli): Terminal `render`, `check`, `import`, and `dev` commands.
- [`@mailquilt/importers`](https://www.npmjs.com/package/@mailquilt/importers): Convert Unlayer, Beefree, MJML, and raw HTML into Mailquilt JSON.

[Docs](https://editor.mailquilt.com/docs/render-on-a-server) · [Tested email clients](https://editor.mailquilt.com/docs/email-clients) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
