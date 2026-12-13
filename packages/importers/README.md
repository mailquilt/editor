# @mailquilt/importers

Import **Unlayer JSON**, **Beefree JSON**, **MJML**, and **raw HTML** emails into validated Mail Quilt Format `v7` `BlocksDocument`s, with plain-English warnings for anything that cannot map 1:1. Runs without a DOM in Node 22+ and modern browsers.

```bash
npm install @mailquilt/importers
```

## Auto-detect and import

Every returned `document` is guaranteed to pass `loadBlocksDocument()` from `@mailquilt/core`:

```ts
import { detectImportFormat, importEmail } from "@mailquilt/importers";

const format = detectImportFormat(rawInput); // "unlayer" | "beefree" | "mjml" | "html" | null

const { document, warnings } = importEmail(rawInput, {
  allowHtmlFallback: true,
  defaultLanguage: "en",
  from: "auto",
});
```

## Format-specific entrypoints

Import a single format parser directly so bundlers tree-shake the parsers you do not need:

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

## Use with `<mail-quilt-shell>` and React

Pass `importEmail` to upgrade the Shell's **Import** action into a multi-format File/Paste dialog, and enable **Convert HTML to Blocks** when leaving Full HTML Mode:

```tsx
import { importEmail } from "@mailquilt/importers";
import { MailQuiltShell } from "@mailquilt/react";

export const EmailStudio = () => (
  <MailQuiltShell
    allowHtmlMode
    importEmail={importEmail}
    saveKey="my-app:email"
  />
);
```

[Docs](https://editor.mailquilt.com/docs/importers) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
