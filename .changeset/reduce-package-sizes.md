---
"@mailquilt/ai": minor
"@mailquilt/cli": minor
"@mailquilt/core": minor
"@mailquilt/editor": minor
"@mailquilt/importers": minor
"@mailquilt/mcp": minor
"@mailquilt/renderer": minor
"@mailquilt/templates": minor
---

Breaking: reduce published package sizes by 6.5× unpacked (5.4× tarball) across all 8 `@mailquilt/*` packages, replace `mjml-browser`, `cheerio`, `postcss-selector-parser`, and CodeMirror 6 with zero-dependency implementations, and remove the multi-format Shell import dialog.

- **`@mailquilt/editor` (Breaking):** remove the multi-format Shell import dialog (`importEmail` property on `<mail-quilt-shell>` and `ImportEmailFormat` / `ImportEmailHandler` / `ImportEmailResult` types — import with `@mailquilt/importers` and pass the resulting document as `value`, while keeping `Import JSON…` and Full HTML mode's `importHtml`); replace CodeMirror 6 with a zero-dependency CSP-safe HTML code editor (`html-code-editor.ts`, 4.06 KB gz); replace `postcss-selector-parser` with a zero-dependency CSS Selectors L4 parser; lazy-load optional Check, Full HTML mode, Media Library, AI, and collaboration UI subsystems (with `getUpdateComplete()` waiting for newly triggered lazy chunks); deduplicate `dist/index.js` and `dist/cdn/index.js` via a shared `__boot(deps)` runtime; compact Lit CSS/HTML templates, locale tables, manifests, and third-party license notices.
- **`@mailquilt/renderer`:** replace `mjml-browser` and `cheerio` with a zero-dependency direct email HTML compiler (`compile-html.ts`, 8.93 KB gz), lazy-load `checkEmail()`, and re-encode the 20 Social PNG icons to 8-bit indexed palettes.
- **`@mailquilt/core`:** deduplicate repeated sub-schemas in `@mailquilt/core/schema.json` using JSON Schema `$defs` (591.5 KB → 23.8 KB).
- **`@mailquilt/mcp`:** resolve `#/$defs/*` references in `buildBlockCatalog()` so `list_block_types` returns self-contained schemas with zero dangling `$ref` pointers.
- **`@mailquilt/cli`:** minify the embedded `mailquilt dev` HTML/CSS/JS shell at build time.
- **`@mailquilt/templates`:** compact starter and saved-row padding definitions via `pad()` / `padX()`.
- **All 8 packages:** enable JS minification and omit raw `src/` and `.map` sourcemaps from npm tarballs while keeping full JSDoc in `.d.ts`.
