---
"@mailquilt/core": minor
---

Add Document Format `v6` foundation with lossless `v1–v5 -> v6` migration and frozen `/schema/v5.json`:

- Multi-ESP Merge Tag syntax (`settings.mergeTagSyntax`, `formatMergeTag()` for Handlebars, Liquid, Mailchimp, Jinja, and custom delimiters) and optional Merge Tag `fallback` attributes.
- Structured Display Conditions (`condition` on Rows and Blocks) and Repeating Loops (`loop` on Rows) with pure `evaluateCondition()`, `evaluateLoopItems()`, and prototype-safe `resolvePathValue()`.
- Design & Content Governance Locks (`lock: { content?, design? }`) enforced in `createEditor().apply()` (refusal code `"locked"`) with `bypassLocks` option for privileged hosts.
- Synced Rows (`syncedRowId`, `syncedRowName`, `syncRowFromInstance` / `detachSyncedRow` Commands, and `applySyncedRowUpdate()` host helper).
- RTL reading direction (`settings.direction`, `isRtlLanguage()`) and Translated Emails (`document.translations`, `setTranslation` / `removeTranslation` Commands, `resolveDocumentLocale()`, and `countTranslationProgress()`).
