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

Breaking: pre-1.0.0 developer-experience overhaul across all 8 packages.

- **`@mailquilt/editor` (Breaking):** rename the 6 `on*` host callback properties (`onSaveRow` → `saveRow`, `onSyncedRowChange` → `updateSyncedRow`, `onCreateComment` → `createComment`, `onDeleteComment` → `deleteComment`, `onReplyComment` → `replyToComment`, `onResolveComment` → `resolveComment`) so React 19, Vue 3, and Svelte 5 bind every callback directly in JSX/templates without `useRef`; add SSR guards and lazy `#editor` initialization on `MailquiltShell`; forward `customBlocks` on `<mailquilt-shell>`; align Svelte/Vue `HTMLAttributes` types; ship Custom Elements Manifest (`custom-elements.json`) and VS Code `html-custom-data.json` / `css-custom-data.json`.
- **`@mailquilt/core` (Breaking):** narrow `Command`, `NewBlock`, `NewColumn`, and `HtmlCommand` into discriminated unions and replace Valibot inference in `.d.ts` with explicit Block prop interfaces (`BlockProps`, `BlockOf<T>`, `DOCUMENT_VERSION`); add `MailquiltError` and `LoadErrorCode` on `loadDocument()`/`loadBlocksDocument()`/`loadHtmlDocument()` failures and `createEditor()`/`createHtmlEditor()`/`toHtmlDocument()` throws; expose `applyAll()` on public `Editor`; add `createEmail({ empty, settings })`, `richText()`, and `headingText()`.
- **`@mailquilt/renderer`:** add HTML-escaped, URL-validated `sampleValues` to `renderEmail()`, throw/re-export `MailquiltError` and `LoadErrorCode`, fix `AbortError` naming in `checkEmail()`, and export `CheckMergeTag`, `GMAIL_CLIP_BYTES`, and `gmailKilobytes`.
- **`@mailquilt/templates` (Breaking):** rebuild the catalog natively in Format `v7` with 24 Starter emails across 6 categories (`wireframes`, `auth`, `billing`, `lifecycle`, `editorial`, `campaigns`) and 20 composable Saved Rows across 6 categories (`headers`, `heroes`, `content`, `data`, `conversion`, `footers`), replacing the previous `0.5.0`–`0.11.0` exports and category unions; add pure brand hydration (`applyBrand`, `applyBrandToDocument`, `applyBrandToRow`, `contrastTextColor`), stream-aware Merge Tag catalogs (`TRANSACTIONAL_MERGE_TAGS`, `SUBSCRIPTION_MERGE_TAGS`, `mergeTagsForStream`), lightweight metadata catalog/filtering (`STARTER_EMAIL_CATALOG`, `SAVED_ROW_CATALOG`, `filterStarters`, `filterSavedRows`), and subpath exports (`./starters`, `./rows`, `./merge-tags`, `./brand`, `./catalog`).
- **`@mailquilt/importers`:** add typed `ImportError`, non-throwing `safeImportEmail()`, `stripped-script` fallback warnings, expanded HTML/MJML format detection, and subpath exports (`./html`, `./mjml`, `./unlayer`, `./beefree`).
- **`@mailquilt/ai`:** add `AiAdapterError` (HTTP `status` + smart `retryable` retries), `timeoutMs` with Chrome 110+/Firefox 115+/Safari 16+ `AbortController` fallback, streaming `onDelta` across all client methods, `model`/`usage` telemetry, Merge Tag preservation in `translateEmail()`, and `normalizeProblemCode()`.
- **`@mailquilt/mcp`:** bump default MCP protocol to `2025-11-25`, add MCP tool `annotations`, wire `customBlocks` into `getToolDefinitions()` and `list_block_types` filtering, add string/plain-object shorthands for `mergeTags` and `persona`, add `WorkspacePathError("already_exists")`, and deduplicate `dist/bin.js`.
- **`@mailquilt/cli`:** add `help [command]`, `version`, typo suggestions, stdin (`-`), `-o` on `render`, `--social-icons-url` on `check`, JSON error envelopes, lazy subcommand loading, `HtmlDocument` support in `mailquilt dev`, and move `@mailquilt/editor` to `optionalDependencies`.
