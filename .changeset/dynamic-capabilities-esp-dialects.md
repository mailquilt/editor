---
"@mailquilt/core": minor
"@mailquilt/renderer": minor
"@mailquilt/editor": minor
---

Add `dynamic` capability gates (`conditions` boolean or operator allowlist, and `loops` boolean) on `<mailquilt-editor>` and `<mailquilt-shell>`, and extend `CustomMergeTagSyntax` with optional `formatMergeTag`, `formatCondition`, and `formatLoop` dialect hooks.

- `@mailquilt/core`: `formatMergeTag()` delegates to `CustomMergeTagSyntax.formatMergeTag(name, fallback)` when provided while preserving `{ open, close }` and built-in syntax outputs.
- `@mailquilt/renderer`: `formatConditionWrapper()` and `formatLoopWrapper()` invoke custom dialect hooks across `renderEmail()`, `renderText()`, and `checkEmail()`, reporting `unsupported-dynamic-syntax` only when a hook is omitted or returns `undefined` (or an empty pair). Export `collectMissingTranslationProblems` from `@mailquilt/renderer/internal` so `@mailquilt/editor` shares the single helper.
- `@mailquilt/editor`: Add `DynamicCapabilities` and `dynamic` on `HostAppProperties`, `<mailquilt-editor>`, `<mailquilt-shell>`, framework template props, and Custom Elements Manifest. Disabled creation controls stay hidden while existing saved conditions and loops remain visible and removable; new conditions and rules default to the first allowed operator.
