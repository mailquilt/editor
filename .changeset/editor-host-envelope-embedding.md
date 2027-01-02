---
"@mailquilt/editor": minor
---

Add host-owned envelope and Shadow DOM embedding helpers: `preheader` fallback property (with Check Mode inbox preview and `empty-preheader` suppression), `hideEmailFields` (`"preheader" | "language" | "direction" | "width"`), `isEventInsideEditor(event)`, `focusFirst()` and `focusLast()` methods on `<mailquilt-editor>` and `<mailquilt-shell>`, and the `--mq-min-height` CSS custom property (default `600px`). Also keep brand size copy on `html-too-large` problems when `maxHtmlKilobytes` is stricter than Gmail's 102 KB clip limit even if the rendered HTML exceeds 102 KB.
