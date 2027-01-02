---
"@mailquilt/editor": minor
---

Accept `{ locale: null }` on `exportHtml()` and `exportText()` for `<mailquilt-editor>` and `<mailquilt-shell>` to export the primary document while a translation locale is active. Add a declarative `locale` property and attribute on both elements and their framework template types, synced with `getLocale()` and `setLocale()`.
