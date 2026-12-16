---
"@mailquilt/core": minor
"@mailquilt/renderer": minor
"@mailquilt/editor": minor
"@mailquilt/importers": patch
"@mailquilt/templates": patch
"@mailquilt/ai": patch
"@mailquilt/cli": patch
"@mailquilt/mcp": minor
---

Final pre-1.0 API cleanup and polish across all 8 packages:

- `@mailquilt/core`: **Breaking (types/schema):** remove unused `BlockTranslationOverride.title` from TypeScript types, Format `v7` Valibot schema, and `@mailquilt/core/schema.json` (while `fromVersion6` strips valid `v6` `title` strings on load so Format `v6` documents still migrate losslessly); update `countdownBlock` default `targetDate` to `2030-12-31T23:59:59Z`; validate BCP 47 locale keys in `createEditorController()` and `controller.setLocale()`; expose `align` on Image blocks in `getBlockFieldSpecs()` and `direction`/`mergeTagSyntax`/`plainText` in `getEmailFieldSpecs()`.
- `@mailquilt/renderer`: **Breaking (types):** remove orphan `PersonaEvaluationSummary` export from the main entrypoint (still available on `@mailquilt/renderer/internal`); tighten `renderText()` TSDoc and remove stale MJML comments and keyword.
- `@mailquilt/editor`: **Breaking (types):** remove orphan `PersonaEvaluationSummary` re-export; delete dead Style Mode helpers (`reachOf`, `ownValuesOf`, `sameValue`) and stale comments; validate typed color syntax on Custom Block color fields; apply dark simulation on Full HTML Mode `renderEmail` error fallback; update class JSDoc method lists; and harden CSS selector parsing edge cases in `pasted-html.ts`.
- `@mailquilt/importers`: preserve inline styles on unwrapped anchors and parent alignment on unwrapped single-child images/buttons in `importHtml()`, and emit `stripped-script` warnings consistently for `<script>` elements inside rich text.
- `@mailquilt/templates`: add missing `phone.fontSize` to `TemplateVideoBlockProps` and avoid double-cloning rows in `applyBrandToDocument()`.
- `@mailquilt/ai`: enforce per-block Merge Tag preservation in `translateEmail()` and include `translations` in email-level `computeDiffPlan()` `before`/`after` snapshots.
- `@mailquilt/cli`: trim object-form `--merge-tags` names in `mailquilt check`, avoid premature socket resets on HTTP 413 in `mailquilt dev`, and return `404` on `ENOENT` in `handleCdnAsset`.
- `@mailquilt/mcp`: support `subject` and `compatibility.features` in `check_email` and trim `mergeTags` names consistently.
