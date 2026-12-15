---
"@mailquilt/editor": minor
---

Expand `@mailquilt/editor/prosemirror` into a turnkey, zero-Lit custom rich-text kit:

- Export `createRichTextSession()` wrapping `createTextSchema()`, `mergeTagsFromText()`, optional `mergeTagPicker()`, typing-pause `mergeKey` coalescing, cursor-preserving external `setContent()`, and CSP-safe `viewProps()`.
- Export `reconcileTextContent()`, `FROM_SET_CONTENT`, `pastedContent()`, `asPasted()`, `pastedHtmlParser()`, `withoutStyles()`, `mergeTagPicker()`, `pickerOf()`, `moveInMergeTagPicker()`, `pickMergeTag()`, `closeMergeTagPicker()`, and `startMergeTag()`.
