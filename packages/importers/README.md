# @mailquilt/importers

Import **Unlayer JSON**, **Beefree JSON**, **MJML**, **raw HTML**, and **Markdown** emails into validated Mailquilt Editor Format `v7` `BlocksDocument`s, with structured plain-English warnings for anything that cannot map 1:1. Runs without a DOM in Node and browsers.

Part of the standalone MIT [Mailquilt Editor](https://editor.mailquilt.com/docs/packages) suite: a Web Component email editor, direct email HTML compiler (no MJML), and WCAG 2.2 AA tested ([accessibility statement](https://editor.mailquilt.com/docs/accessibility)) for any web app. [Test Unlayer, Beefree, MJML, or HTML locally in the browser converter](https://editor.mailquilt.com/convert).

## Prerequisites

- **Node.js `>=22`** (or Chrome/Edge 110+, Firefox 115+, Safari 16+ in the browser).
- **ES modules only** (`"type": "module"`). No CommonJS `require()` build.
- **Zero DOM required:** pure TypeScript powered by `htmlparser2` and `@mailquilt/core`.

## Install

```bash
npm install @mailquilt/importers
```

## Quick start

### Auto-detect and import with error handling

Every returned `document` is guaranteed to pass `loadBlocksDocument()` from `@mailquilt/core`. Use `safeImportEmail()` for a non-throwing discriminated result, or `importEmail()` (which throws a typed `ImportError` with `.code`):

```ts
import {
  detectImportFormat,
  ImportError,
  importEmail,
  safeImportEmail,
} from "@mailquilt/importers";

const result = safeImportEmail(rawInput, {
  allowHtmlFallback: true,
  defaultLanguage: "en",
  from: "auto",
});

if (!result.ok) {
  // result.code is ImportErrorCode ("unknown-format" | "invalid-json" | "invalid-structure" | ...)
  console.error(`Import failed (${result.code}): ${result.message}`);
} else {
  const { document, format, warnings } = result;
  console.log(`Imported ${format} (${document.rows.length} rows, ${warnings.length} warnings)`);
  for (const warning of warnings) {
    console.warn(`[${warning.code}] ${warning.message}`);
  }
}
```

### Use format-specific entrypoints (tree-shakeable & subpath exports)

Import a single parser directly from its subpath (`@mailquilt/importers/html`, `/mjml`, `/unlayer`, `/beefree`, `/markdown`) so bundlers and Node.js only load the format you need (`importMarkdown()` is explicit and not auto-detected by `importEmail()`):

```ts
import { importBeefree } from "@mailquilt/importers/beefree";
import { importHtml } from "@mailquilt/importers/html";
import { importMarkdown } from "@mailquilt/importers/markdown";
import { importMjml } from "@mailquilt/importers/mjml";
import { importUnlayer } from "@mailquilt/importers/unlayer";

const fromUnlayer = importUnlayer(unlayerJson);
const fromBeefree = importBeefree(beefreeJson);
const fromMjml = importMjml(mjmlSource);
const fromHtml = importHtml(htmlSource, { allowHtmlFallback: true });
const fromMarkdown = importMarkdown(markdownSource);
```

### Convert inline HTML to rich text (`htmlToRichText`, `htmlToHeadingText`)

Parse inline HTML fragments into validated Format `v7` `RichTextDocument` or `RichTextHeadingDocument` values (preserving links, marks, lists, and `{{merge_tag}}` tokens) when building custom editors:

```ts
import { htmlToHeadingText, htmlToRichText } from "@mailquilt/importers";

const body = htmlToRichText("<p>Hello <strong>{{first_name}}</strong>!</p>");
const heading = htmlToHeadingText("Spring <em>release</em>");
```

### Wire into `<mailquilt-editor>` / `<mailquilt-shell>`

Call `importEmail()` in your host app's template picker or migration flow and pass the returned `document` as `value`. Pass `importHtml` to enable **Convert HTML to Blocks** when leaving Full HTML mode:

```tsx
import "@mailquilt/editor";
import { importHtml } from "@mailquilt/importers";

export function EmailStudio() {
  return (
    <div style={{ height: "100dvh" }}>
      <mailquilt-shell
        allowHtmlMode
        importHtml={importHtml}
        save-key="my-app:email"
      />
    </div>
  );
}
```

## Return shape & warning codes

Every importer returns `ImportResult`: `{ document: BlocksDocument, format: ImportFormat, warnings: ImportWarning[] }`. Each warning has a plain-English `message`, optional `path`, and a `code` (`ImportWarningCode`):

- `dropped-attribute`: Unsupported CSS or HTML attribute omitted.
- `dropped-element`: Unsupported markup tag omitted.
- `html-fallback`: Unmappable fragment preserved inside a sanitized HTML Block (when `allowHtmlFallback` is `true`).
- `lossy-layout`: Nested or non-preset table geometry approximated onto Mailquilt's 1–4 Column grid.
- `stripped-script`: `<script>` or unsafe executable markup removed.
- `unknown-block`: Unrecognized Unlayer/Beefree block type skipped or converted.
- `unsupported-feature`: Feature outside Mailquilt's Format `v7` model (such as AMP or forms).

## Important defaults and gotchas

- **Typed `ImportError` vs `safeImportEmail()`:** `importEmail()`, `importHtml()`, `importMjml()`, `importUnlayer()`, and `importBeefree()` all throw `ImportError` (with `.code` and optional `.format`) synchronously on invalid input. Use `safeImportEmail()` for untrusted user uploads when you prefer `{ ok: true | false }` without `try/catch`.
- **Sanitized HTML fallbacks:** When `allowHtmlFallback` is `true` (default), unrecognized fragments are wrapped in a sanitized HTML Block via `sanitizeEmailHtml()`. Set `allowHtmlFallback: false` to downgrade unrecognized fragments to plain-text Text Blocks (dropping them only when no readable text remains).

## Related packages

- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core): Format `v7` document schemas and validation.
- [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer): Render imported documents to HTML and plain text.
- [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor): `<mailquilt-editor>` and `<mailquilt-shell>` (visual editor & Full HTML mode).
- [`@mailquilt/editor-cli`](https://www.npmjs.com/package/@mailquilt/editor-cli): `mailquilt-editor import` terminal command.

[Docs](https://editor.mailquilt.com/docs/importers) · [Full HTML mode](https://editor.mailquilt.com/docs/html-mode) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
