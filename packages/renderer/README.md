# @mailquilt/renderer

Turns a Mail Quilt Format `v7` email (`BlocksDocument` or `HtmlDocument`) into email-client HTML and plain text, and runs pre-flight checks (`checkEmail()`). Runs without a DOM in Node and browsers.

Part of the [Mail Quilt](https://editor.mailquilt.com/docs/packages) suite — free, MIT-licensed packages for adding a drag-and-drop email editor to any web app.

## Prerequisites

- **Node.js `>=22`** (or Chrome/Edge 110+, Firefox 115+, Safari 16.4+ in the browser).
- **ES modules only** (`"type": "module"`). No CommonJS `require()` build.
- **Zero DOM required:** installs `@mailquilt/core`, `mjml-browser`, and `cheerio` without pulling in any editor UI code.

## Install

```bash
npm install @mailquilt/renderer
```

## Quick start

```ts
import { checkEmail, renderEmail, renderText } from "@mailquilt/renderer";

try {
  // 1. Render email-client HTML (MJML loads lazily on the first BlocksDocument render)
  const html = await renderEmail(savedEmail, {
    locale: "en",
    mergeTagSyntax: "handlebars",
    socialIconsUrl: "https://cdn.example.com/mail-icons/",
  });

  // 2. Render plain text synchronously (no MJML required)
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
  // renderEmail, renderText, and checkEmail fail with MailQuiltError if the document is invalid
  console.error("Invalid email document:", error);
}
```

## Key exports

- **`renderEmail(document, options?)`** — Async. Compiles `BlocksDocument` through MJML into client-tested HTML, or passes `HtmlDocument` through without loading MJML. Supports `customBlocks`, `locale`, `mergeTagSyntax`, `persona`, `sampleValues`, and `socialIconsUrl`.
- **`renderText(document, options?)`** — Synchronous. Returns `settings.plainText` when set, or converts Blocks/HTML into clean plain text while keeping link URLs and Merge Tags intact. Supports `customBlocks`, `locale`, `mergeTagSyntax`, `persona`, and `sampleValues`.
- **`checkEmail(document, options?)`** — Async. Returns `Problem[]` covering Gmail 102 KB clipping, accessibility (alt text, contrast, language, RTL direction, vague link text), Merge Tags (unknown or missing fallback), Brand Check guardrails (`brand`), offline Can I email advisories (`compatibility`), async broken-link checks (`checkLinks` with `signal`), `customBlocks`, and custom host `rules`.

## Important defaults and gotchas

- **Sync throw vs async rejection:** `renderText()` **throws synchronously** with a typed `MailQuiltError` (also re-exported from `@mailquilt/renderer`) if `document` fails `loadDocument()`, whereas `renderEmail()` and `checkEmail()` reject with `MailQuiltError`.
- **Advisory vs blocking findings:** When `compatibility: true` is passed to `checkEmail()`, Can I email advisories carry `severity: "advisory"`. Filter on `problem.severity !== "advisory"` if you use `checkEmail()` as a send or CI gate.
- **`HtmlDocument` skips MJML:** Calling `renderEmail()` on a Full HTML mode document (`kind: "html"`) never loads MJML; it returns `document.html` with optional `mergeTagSyntax` rewriting, `persona` evaluation, or HTML-escaped `sampleValues` substitution.
- **Social Block icons default to jsDelivr:** Icons are PNGs in this package's `icons/` folder (`icons/NOTICE.md` credits trademarks) and load from jsDelivr at this package's exact version unless you host a copy and pass `socialIconsUrl`.
- **Yarn Plug'n'Play and pnpm with `hoist=false`:** `mjml-browser` requires `cheerio` without declaring it. This package lists `cheerio` so npm and default pnpm hoist it; under Yarn PnP or `hoist=false`, add a package extension in `.yarnrc.yml` or `pnpm-workspace.yaml`:

```yaml
packageExtensions:
  mjml-browser@5:
    dependencies:
      cheerio: ^1.2.0
```

## Related packages

- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core) — Document schemas, Commands, Operations, and Custom Blocks.
- [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor) — `<mail-quilt>` and `<mail-quilt-shell>` Web Components.
- [`@mailquilt/cli`](https://www.npmjs.com/package/@mailquilt/cli) — Terminal `render`, `check`, `import`, `mcp`, and `dev` commands.
- [`@mailquilt/importers`](https://www.npmjs.com/package/@mailquilt/importers) — Convert Unlayer, Beefree, MJML, and raw HTML into Mail Quilt JSON.

[Docs](https://editor.mailquilt.com/docs/render-on-a-server) · [Tested email clients](https://editor.mailquilt.com/docs/email-clients) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
