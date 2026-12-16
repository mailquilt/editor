---
"@mailquilt/core": minor
---

Harden HTML sanitization, schema validation, translations, undo coalescing, and headless controller state consistency:

- Guard named HTML entity lookups against `Object.prototype` keys, enforce CSS Syntax Level 3 string termination on decoded newlines and unbalanced quotes, strip raw text inside self-closing raw-text tags, and scan HTML comments and MSO conditionals in linear time.
- Reject prototype-polluting keys in translation maps and non-JSON/prototype-polluting payloads in Custom Block `data`, and deep-clone loaded and applied props to eliminate caller aliasing.
- Harden `countdownBlock` against unvalidated JSON inputs and unsafe image URLs.
- Enforce `lock.content` and per-block schema invariants on new/modified `setTranslation` overrides and `removeTranslation`, defensively keep `resolveDocumentLocale()` output schema-valid (including linked images with blank `alt`), deprecate unused `BlockTranslationOverride.title` while retaining v6/v7 load compatibility, and export `rewriteCommandsForLocale()` for splitting mixed copy/style patches and batching locale edits.
- Strip explicit `undefined` keys in `createHtmlEmail()` and `updateHtmlSettings()`, and allow editing settings on `HtmlDocument`s with legacy language codes unless `language` changes.
- Reject non-finite condition values, block prototype keys before own-key lookup in `resolvePathValue()`, stop `equals`/`notEquals` from string-coercing missing/object values, and include Video thumbnails and Image `decorative` in `CONTENT_PROP_KEYS`.
- Prevent `mergeKey` `setProps` coalescing across intervening structural operations on the same target and coalesce sequential `setTranslations` edits.
- Update `EditorController` selection and snapshot before firing `subscribeOperations` / `subscribeHtmlOperations` (preserving FIFO delivery order on re-entrant edits and surviving throwing op listeners), avoid double-notifying in `commitDraft`, return `unchanged` on no-op mixed locale patches, guard prototype keys, align `updateCustomData` `null`/`undefined` semantics with `NullablePatch`, and clone selection targets.
- Make `getBlockFieldSpecs()` and `resolveBlockStyle()` distributive over `BlockType`, deduplicate `table`'s `borderColor` spec, widen `isWebFont(unknown)` to a type guard, and remove internal-only JSDoc disclaimers from public exports.
