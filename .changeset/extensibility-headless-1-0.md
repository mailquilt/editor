---
"@mailquilt/core": minor
"@mailquilt/editor": minor
"@mailquilt/importers": minor
"@mailquilt/mcp": minor
"@mailquilt/renderer": minor
---

Add 1.0.0 editor extensibility, Custom Blocks v2, and headless custom-editor primitives across `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/importers`, `@mailquilt/editor`, and `@mailquilt/mcp`.

- **`@mailquilt/core`:** add `@mailquilt/core/controller` (`createEditorController()` — zero-DOM, `useSyncExternalStore`-compatible controller managing `BlocksDocument`/`HtmlDocument`, selection reconciliation, high-level actions, Phone-override routing across Blocks/Columns/Rows/`"email"`/`"emailStyle"`, and settings drafts); promote document traversal, layout, device, clipboard (`serializeClipboard`/`parseClipboard`), `getBlockDefaults()`, `richTextToPlainText()`, color, and validator helpers; add `group`, conditional `when`, and block-level async `actions` to `defineCustomBlock()`.
- **`@mailquilt/renderer`:** add synchronous `createRenderer()` and `renderPreview()` (with `data-mq-*` anchors, clickable empty placeholders, and Custom Block `renderCanvas()` output without altering `renderEmail()` export HTML); export `richTextToHtml()`, `headingToHtml()`, and `socialIconUrl()`.
- **`@mailquilt/importers`:** export zero-DOM `htmlToRichText()` and `htmlToHeadingText()` helpers.
- **`@mailquilt/editor`:** add `hideTopBar` (`hide-top-bar`), `presets`, `readOnly` (`read-only`), `"custom:<type>"` Left Rail promotion in `blocks`, imperative methods (`applyAll`, `applyHtml`, `canUndo`, `canRedo`, `undo`, `redo`, `getMode`/`setMode`, `getDevice`/`setDevice`, `getLocale`/`setLocale`, `getPreset`/`setPreset`, `openRows`, `closeRows`, `openInspector`, `exitTextEditing`, `subscribeHtmlOperations`), `mq-selection-change` & `mq-view-change` events, 4 new slots (`inspector-start`, `inspector-end`, `left-rail-end`, `canvas-empty`), 13 CSS `::part(...)` targets (forwarded via `<mailquilt-shell>` `exportparts`), Custom Blocks v2 Inspector support, SSR-safe early property capture on `<mailquilt-shell>`, core helper re-exports (`createEmail`, `richText`, `headingText`, `loadDocument`), and the `@mailquilt/editor/prosemirror` subpath export.
- **`@mailquilt/mcp`:** strip non-serializable `when` predicates when serializing Custom Block field catalogs.
