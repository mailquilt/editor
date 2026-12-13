---
"@mailquilt/editor": minor
"@mailquilt/react": minor
---

Add opt-in Full HTML Mode and multi-format Import UI to `@mailquilt/editor` and `@mailquilt/react`:

- **Breaking (types):** `value`, `mq-change` (`MailQuiltChangeEvent`), and React `onChange` now accept and emit `EmailDocument` (`BlocksDocument | HtmlDocument`) instead of `BlocksDocument` alone. Narrow with `isBlocksDocument(doc)` or `isHtmlDocument(doc)` when reading Blocks-only fields like `doc.rows`.
- **Opt-in Full HTML Mode (`allowHtmlMode`):** Default `false` (zero extra UI and zero CodeMirror bundle loaded when unset). When enabled, adds a lazy-loaded CodeMirror 6 HTML editor alongside a live sandboxed preview (`Desktop` / `Phone`, `Light` / `Darken` / `Invert`), resizable split seam, Gmail 102 KB byte gauge, anchored `HTML settings` popover/sheet, Check Studio support, and safe `Blocks ↔ HTML` switching with lossless `previousBlocks` revert or `importHtml` conversion.
- **Opt-in Multi-Format Import (`importEmail`):** When passed to `<mail-quilt-shell>` or `<MailQuiltShell>`, replaces the JSON-only picker with a File/Paste import dialog supporting Mail Quilt JSON plus any format handled by `@mailquilt/importers` (`unlayer`, `beefree`, `mjml`, `html`), with auto-detection, format override, conversion warnings, and an `allowHtmlFallback` switch.
- Localize all new HTML Mode and Import UI strings across all 8 built-in locales (`en`, `ar`, `de`, `es`, `fr`, `he`, `ja`, `pt-br`).
