---
"@mailquilt/templates": patch
"@mailquilt/importers": patch
"@mailquilt/ai": patch
"@mailquilt/cli": patch
"@mailquilt/mcp": patch
---

Pre-1.0 hardening across the ecosystem packages:

- `@mailquilt/templates`: Fix dark-paper WCAG AA contrast in `applyBrand*()` across hex and `rgba()` backgrounds (auto-adjusting default text color, compositing translucent `rgba()` over parent surfaces, resolving column/row/box/table-header surfaces, and disabling light zebra stripes on dark surfaces), and deep-freeze static catalog, category, and merge-tag exports.
- `@mailquilt/importers`: Replace O(N²) comment-stripping regex in `detectImportFormat()` with a linear scanner, preserve `<img>` and styled button `<a>` inside inline wrappers (`<span>`, `<p><span>`), stop misclassifying plain white/transparent table cells as Button Blocks, separate consecutive block/nested list items with `hardBreak`, and re-export `ImportError` and public types from format subpaths.
- `@mailquilt/ai`: Scan raw and sanitized HTML Blocks tag-by-tag for `<img src>`, `background`, MSO conditionals, and CSS `url(...)`, validate and apply normalized Custom Block data and all `type: "image"`/`"url"` fields in `generateEmail()` and Command validation, preserve original command ordering and atomic `applyAll()` execution in `applyAcceptedDiffs()`, and restrict `extractEmailStyle()` settings to `backgroundColor` and `fontFamily`.
- `@mailquilt/cli`: Keep `mailquilt dev` from overwriting refused files on click, serialize overlapping `PUT` saves while preserving failed edits and preventing SSE/switch races, reject unknown `--brand` keys, and add `--subject`, `--compatibility-clients`, and `--compatibility-features` flags to `mailquilt check`.
- `@mailquilt/mcp`: Map `ENOTDIR` and `ELOOP` filesystem errors to structured `WorkspacePathError`s without leaking host paths, and reject unknown tool arguments in `dispatchTool()`.
