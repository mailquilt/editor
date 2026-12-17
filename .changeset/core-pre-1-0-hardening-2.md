---
"@mailquilt/core": patch
"@mailquilt/editor": patch
---

Harden CSS `url()` sanitization, governance lock enforcement, Merge Tag fallbacks, circular collaboration inputs, and locale editing:

- Parse CSS `url(...)` calls with a linear quote-aware scanner in `sanitizeEmailHtml()` so parenthesized or disallowed URLs cannot bypass the allowlist.
- Prevent `updateBlockProps({ lock: null })` from clearing locks without `bypassLocks: true`, and block `removeRow`, `setRowLayout` (for removed columns), and `syncRowFromInstance` when child Blocks are locked.
- Guard `copyData()`, `loadDocument()`, `validateOperation()`, `loadOperations()`, and `loadHtmlOperations()` against circular references instead of throwing `RangeError`.
- Harden `formatMergeTag()` fallback values against ESP delimiter, quote-split, control-character, and boundary breakouts across Liquid, Jinja, Handlebars, and Mailchimp.
- Reset `direction` to `"ltr"` when resolving LTR translations on an RTL base email, allow toggling linked/alt Images to `decorative: true` in non-default locales, align `resolveBlockStyle("image").align` with `"center"`, and suppress no-op notifications in `EditorController.applyAll([])`.
- Remove the unreleased single-command `rewriteCommandForLocale()` wrapper in favor of `rewriteCommandsForLocale()` and route `<mailquilt-editor>`'s `#apply()` through `rewriteCommandsForLocale()` so mixed copy+style edits never overwrite base-locale text.
