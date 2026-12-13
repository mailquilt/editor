---
"@mailquilt/core": minor
---

Add Format `v7` with first-class `HtmlDocument` (`kind: "html"`) support alongside `BlocksDocument`:

- Bump `DOCUMENT_VERSION` to `7` with lossless `v6 -> v7` migration and published `/schema/v7.json` (`oneOf` covering both `kind: "blocks"` and `kind: "html"`), keeping `/schema/v6.json` frozen.
- Export `HtmlDocument`, `HtmlEmailSettings`, `EmailDocument` (`BlocksDocument | HtmlDocument`), `isHtmlDocument()`, `isBlocksDocument()`, `createHtmlEmail()`, `loadBlocksDocument()`, and `loadHtmlDocument()`, while `loadDocument()` validates and loads both document kinds.
- Add `createHtmlEditor()` (`setHtml` and `updateHtmlSettings` with `mergeKey`-coalesced undo/redo) and `toHtmlDocument()` / `toBlocksDocument()` transition helpers supporting lossless `previousBlocks` revert or converted Blocks replacement.
