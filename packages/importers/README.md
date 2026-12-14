# @mailquilt/importers

Import **Unlayer JSON**, **Beefree JSON**, **MJML**, and **raw HTML** emails into validated Mail Quilt Format `v7` `BlocksDocument`s, with structured plain-English warnings for anything that cannot map 1:1. Runs without a DOM in Node and browsers.

Part of the [Mail Quilt](https://editor.mailquilt.com/docs/packages) suite — free, MIT-licensed packages for adding a drag-and-drop email editor to any web app.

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

Every returned `document` is guaranteed to pass `loadBlocksDocument()` from `@mailquilt/core`:

```ts
import { detectImportFormat, importEmail } from "@mailquilt/importers";

const detected = detectImportFormat(rawInput); // "unlayer" | "beefree" | "mjml" | "html" | null
if (!detected) {
  throw new Error("Unsupported or empty email input");
}

try {
  const { document, format, warnings } = importEmail(rawInput, {
    allowHtmlFallback: true,
    defaultLanguage: "en",
    from: "auto",
  });

  console.log(`Imported ${format} (${document.rows.length} rows, ${warnings.length} warnings)`);
  for (const warning of warnings) {
    console.warn(`[${warning.code}] ${warning.message}`);
  }
} catch (error) {
  // Throws synchronously on empty input, malformed JSON, or unrecognized root structure
  console.error("Import failed:", error);
}
```

### Use format-specific entrypoints (tree-shakable)

Import a single parser so bundlers omit the formats you don't need:

```ts
import {
  importBeefree,
  importHtml,
  importMjml,
  importUnlayer,
} from "@mailquilt/importers";

const fromUnlayer = importUnlayer(unlayerJson);
const fromBeefree = importBeefree(beefreeJson);
const fromMjml = importMjml(mjmlSource);
const fromHtml = importHtml(htmlSource, { allowHtmlFallback: true });
```

### Wire into `<mail-quilt-shell>` and React

Pass `importEmail` to upgrade the Shell's **Import** action into a multi-format File/Paste dialog and enable **Convert HTML to Blocks** when leaving Full HTML Mode:

```tsx
"use client";

import { importEmail } from "@mailquilt/importers";
import { MailQuiltShell } from "@mailquilt/react";

export function EmailStudio() {
  return (
    <div style={{ height: "100dvh" }}>
      <MailQuiltShell
        allowHtmlMode
        importEmail={importEmail}
        saveKey="my-app:email"
      />
    </div>
  );
}
```

## Return shape & warning codes

Every importer returns `ImportResult`: `{ document: BlocksDocument, format: ImportFormat, warnings: ImportWarning[] }`. Each warning has a plain-English `message`, optional `source`, and a `code` (`ImportWarningCode`):

- `dropped-attribute` — Unsupported CSS or HTML attribute omitted.
- `dropped-element` — Unsupported markup tag omitted.
- `html-fallback` — Unmappable fragment preserved inside a sanitized HTML Block (when `allowHtmlFallback` is `true`).
- `lossy-layout` — Nested or non-preset table geometry approximated onto Mail Quilt's 1–4 Column grid.
- `stripped-script` — `<script>` or unsafe executable markup removed.
- `unknown-block` — Unrecognized Unlayer/Beefree block type skipped or converted.
- `unsupported-feature` — Feature outside Mail Quilt's Format `v7` model (such as AMP or forms).

## Important defaults and gotchas

- **Synchronous throws on bad input:** `importEmail()`, `importHtml()`, `importMjml()`, `importUnlayer()`, and `importBeefree()` all throw `Error` / `TypeError` synchronously if input is empty, invalid JSON, or missing expected root fields. Wrap untrusted user uploads in `try/catch`.
- **Sanitized HTML fallbacks:** When `allowHtmlFallback` is `true` (default), unrecognized fragments are wrapped in a sanitized HTML Block via `sanitizeEmailHtml()`. Set `allowHtmlFallback: false` to drop unrecognized fragments instead.

## Related packages

- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core) — Format `v7` document schemas and validation.
- [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer) — Render imported documents to HTML and plain text.
- [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor) — `<mail-quilt>` and `<mail-quilt-shell>` (Full HTML mode & Import dialog).
- [`@mailquilt/cli`](https://www.npmjs.com/package/@mailquilt/cli) — `mailquilt import` terminal command.
- [`@mailquilt/mcp`](https://www.npmjs.com/package/@mailquilt/mcp) — `import_email` MCP tool for coding agents.

[Docs](https://editor.mailquilt.com/docs/importers) · [Full HTML mode](https://editor.mailquilt.com/docs/html-mode) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
