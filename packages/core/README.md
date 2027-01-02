# @mailquilt/core

The Mailquilt Editor email as data: Format `v7` document schemas (`BlocksDocument` and `HtmlDocument`), validated Commands, Operations, undo/redo, migrations, Custom Blocks, and collaboration primitives. Runs without a DOM in Node and browsers.

Part of the standalone MIT [Mailquilt Editor](https://editor.mailquilt.com/docs/packages) suite: a Web Component email editor, direct email HTML compiler (no MJML), and WCAG 2.2 AA tested ([accessibility statement](https://editor.mailquilt.com/docs/accessibility)) for any web app.

## Prerequisites

- **Node.js `>=22`** (or Chrome/Edge 110+, Firefox 115+, Safari 16+ in the browser).
- **ES modules only** (`"type": "module"`). No CommonJS `require()` build.
- **Zero DOM or UI framework dependencies.**

## Install

```bash
npm install @mailquilt/core
```

## Quick start

```ts
import {
  createEditor,
  createEmail,
  headingText,
  loadBlocksDocument,
  richText,
} from "@mailquilt/core";

// Validate untrusted JSON before opening it; never overwrite a refused document.
const loaded = savedJson
  ? loadBlocksDocument(JSON.parse(savedJson))
  : undefined;

if (loaded && !loaded.ok) {
  // loaded.code is LoadErrorCode ("unsupported-version" | "invalid-schema" | "wrong-document-kind" | ...)
  throw new Error(`Refused saved email (${loaded.code}): ${loaded.reason}`);
}

const editor = createEditor({
  document:
    loaded?.document ??
    createEmail({ settings: { language: "en", preheader: "Welcome to Loomis Labs" } }),
});

// Every change goes through a strongly typed, validated Command and records one undo step.
const result = editor.apply({
  blockType: "heading",
  props: {
    content: headingText("Welcome, {{first_name}}"),
    level: 1,
  },
  rowIndex: 0,
  type: "insertBlockInNewRow",
});

if (!result.ok) {
  // result.code is RefusalCode ("invalidProps" | "locked" | "noSuchRow" | ...)
  console.error(`Command refused (${result.code}): ${result.reason}`);
} else {
  // result.createdId holds the new Block's stable ID
  const document = editor.getDocument();
  editor.undo();
}
```

## Key exports

- **Documents, builders & validation:** `createEmail()` (pass `{ empty: true }` for the Starter email picker), `createHtmlEmail()`, `richText()`, `headingText()`, `loadDocument()`, `loadBlocksDocument()`, `loadHtmlDocument()`, `MailquiltError`, `DOCUMENT_VERSION`, `isBlocksDocument()`, `isHtmlDocument()`, `toHtmlDocument()`, `toBlocksDocument()`, `isSameDocument()`, plus the published JSON Schema at `@mailquilt/core/schema.json`.
- **Headless editors, controller & undo:** `createEditor()` (for `BlocksDocument`), `createHtmlEditor()` (for `HtmlDocument`), and `@mailquilt/core/controller` (`createEditorController()` — zero-DOM, `useSyncExternalStore`-compatible controller for building custom editor UIs).
- **Document, layout, Inspector specs & color helpers:** `findBlock`, `findBlockPosition`, `findColumn`, `findRow`, `findRowIndex`, `findRowByColumn`, `rowLayoutOf`, `getBlockDefaults`, `getBlockFieldSpecs`, `getRowFieldSpecs`, `getColumnFieldSpecs`, `getEmailFieldSpecs`, `getEmailStyleFieldSpecs`, `resolveBlockStyle`, `resolveRowStyle`, `resolveColumnStyle`, `isHiddenOn`, `onPhone`, `phoneValueKeys`, `serializeClipboard`, `parseClipboard`, `richTextToPlainText`, `isAllowedLinkHref`, `isAllowedImageSrc`, `isMergeTagName`, `isFontFamily`, `isWebFont`, `isSolidColor`, `parseColor`, `contrastRatio`, `relativeLuminance`, `sameColor`.
- **Strongly typed Blocks & Commands:** `Block`, `BlockOf<T>`, `BlockProps`, `NullablePatch<T>`, `Command`, `TextBlockProps`, `HeadingBlockProps`, `ButtonBlockProps`, `ImageBlockProps`, `DividerBlockProps`, `SpacerBlockProps`, `SocialBlockProps`, `MenuBlockProps`, `VideoBlockProps`, `TableBlockProps`, `HtmlBlockProps`, `CustomBlockProps`.
- **Custom Blocks & HTML safety:** `defineCustomBlock()` (with `group`, conditional `when`, and async block-level `actions`), `countdownBlock`, `BUILTIN_CUSTOM_BLOCKS`, `BLOCK_TYPES`, `ROW_LAYOUTS`, and zero-DOM `sanitizeEmailHtml()`.
- **Collaboration:** `loadOperations()`, `loadHtmlOperations()`, `validateOperation()`, and `applyRemote()` (applies peer batches without polluting local undo history; notifies `subscribe()` with `meta.origin === "remote"`).
- **Dynamic emails, governance & translations:** `BUILTIN_MERGE_TAG_SYNTAXES`, `CONDITION_OPERATORS`, `TEXT_DIRECTIONS`, `formatMergeTag()`, `evaluateCondition()`, `evaluateLoopItems()`, `resolvePathValue()`, `effectiveLock()`, `applySyncedRowUpdate()`, `resolveDocumentLocale()`, `rewriteCommandsForLocale()`, `countTranslationProgress()`, and `isRtlLanguage()`.

## Important defaults and gotchas

- **Narrow `loadDocument()` before `createEditor()`:** `loadDocument()` returns `EmailDocument` (`BlocksDocument | HtmlDocument`). `createEditor()` accepts only a `BlocksDocument` and **throws** on `HtmlDocument` (`kind: "html"`). Use `loadBlocksDocument()`, or narrow with `isBlocksDocument(loaded.document)` before calling `createEditor()`.
- **Refuse, never repair:** Malformed JSON, unknown Block types, or versions newer than `v7` are refused by `loadDocument()` so auto-save never overwrites a customer's original email. Older versions (`v1`–`v6`) migrate to `v7`.
- **Lock enforcement:** Commands targeting a `content`- or `design`-locked Row or Block fail with `{ ok: false, code: "locked" }` unless `{ bypassLocks: true }` is passed to `apply()` or `applyAll()`.
- **Remove optional fields with `null`:** In `updateBlockProps`, `updateRowProps`, `updateColumnProps`, `updateEmailSettings`, and `updateEmailStyle`, pass `null` to clear an optional field; omitting a key leaves it unchanged.

## Related packages

- [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer): Render a document to email-client HTML and plain text, and run `checkEmail()`.
- [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor): `<mailquilt-editor>` and `<mailquilt-shell>` Web Components for any framework.
- [`@mailquilt/importers`](https://www.npmjs.com/package/@mailquilt/importers): Import Unlayer, Beefree, MJML, and raw HTML into Format `v7`.

[Docs](https://editor.mailquilt.com/docs/change-emails-in-code) · [Document format](https://editor.mailquilt.com/docs/document-format) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
