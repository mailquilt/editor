---
"@mailquilt/renderer": patch
---

Harden HTML template substitution, Liquid compound conditions, plain-text link preservation, Outlook RTL column order, HTML Merge Tag checking, and public `.d.ts` exports:

- Replace regex tag scanning in `substituteHtmlTemplate()` with a linear HTML5-aware scanner that consumes MSO revealed comments (`<!--[if ...]><!-->`) and abrupt comments cleanly, leaves HTML comments untouched, treats quotes only after `=`, excludes self-closing `/` from unquoted values, and preserves spaced `{{ tag }}` tokens in unquoted attributes.
- Skip auto-linking URLs that include fallback Merge Tags so Liquid/Jinja `href` attributes never contain `&quot;`.
- Preserve `<a href>` link URLs in `renderText()` for `HtmlDocument`s and HTML Blocks (matching `runToText()` formatting), while keeping Brand Check `disallowedWords` scoped to visible copy.
- Emit valid standard Liquid (`{% unless %}` nesting for `match: "all"`, `{% assign %}` guard for compound `match: "any"`) when a `DisplayCondition` includes `notContains`.
- Emit `dir="ltr"` on the Outlook MSO table and `dir="rtl"` on MSO cells for RTL rows with `reverseOnPhone: true`.
- Ignore Handlebars control tags (`#if`, `#unless`, `#each`, `else`, `/if`, comments) and loop aliases, and strip Liquid/Jinja filter pipes (`| ...`) when checking `unknown-merge-tag` in raw HTML.
- Remove the leaked `@mailquilt/core/internal` import from `dist/index.d.ts`, type `socialIconUrl()` with `SocialNetwork`/`SocialIconStyle`, add full `checkEmail()` JSDoc on the root entry, and export `./icons/*` in `package.json`.
