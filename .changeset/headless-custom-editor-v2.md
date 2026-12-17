---
"@mailquilt/core": minor
"@mailquilt/renderer": minor
---

Add public Inspector field specs, cascading style resolvers, controller locale/custom-data helpers, and fragment/empty-canvas preview support:

- `@mailquilt/core`: export `getBlockFieldSpecs()`, `getRowFieldSpecs()`, `getColumnFieldSpecs()`, `getEmailFieldSpecs()`, `getEmailStyleFieldSpecs()`, `resolveBlockStyle()`, `resolveRowStyle()`, `resolveColumnStyle()`, and `rewriteCommandsForLocale()`.
- `@mailquilt/core/controller`: add `locale` state (`getLocale()`, `setLocale()`, `getResolvedDocument()` with automatic translation command routing) and Custom Block data helpers (`getCustomFieldValue()`, `setCustomFieldValue()`, `updateCustomData()`).
- `@mailquilt/renderer`: add empty-canvas placeholder (`data-mq-empty-canvas="true"`) and `fragment: true` mode on `renderPreview()` for direct Shadow DOM mounting.
