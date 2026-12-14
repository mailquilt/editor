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

- **`@mailquilt/editor` (Breaking):** rename the 6 `on*` host callback properties (`onSaveRow` → `saveRow`, `onSyncedRowChange` → `updateSyncedRow`, `onCreateComment` → `createComment`, `onDeleteComment` → `deleteComment`, `onReplyComment` → `replyToComment`, `onResolveComment` → `resolveComment`) so React 19, Vue 3, and Svelte 5 bind every callback directly in JSX/templates without `useRef`; add SSR guards and lazy `#editor` initialization on `MailQuiltShell`; forward `customBlocks` on `<mail-quilt-shell>`; align Svelte/Vue `HTMLAttributes` types; ship Custom Elements Manifest (`custom-elements.json`) and VS Code `html-custom-data.json` / `css-custom-data.json`.
- **`@mailquilt/core` (Breaking):** narrow `Command`, `NewBlock`, `NewColumn`, and `HtmlCommand` into discriminated unions and replace Valibot inference in `.d.ts` with explicit Block prop interfaces (`BlockProps`, `BlockOf<T>`, `DOCUMENT_VERSION`); add `MailQuiltError` and `LoadErrorCode` on `loadDocument()`/`loadBlocksDocument()`/`loadHtmlDocument()` failures and `createEditor()`/`createHtmlEditor()`/`toHtmlDocument()` throws; expose `applyAll()` on public `Editor`; add `createEmail({ empty, settings })`, `richText()`, and `headingText()`.
- **`@mailquilt/renderer`:** add HTML-escaped, URL-validated `sampleValues` to `renderEmail()`, throw/re-export `MailQuiltError` and `LoadErrorCode`, fix `AbortError` naming in `checkEmail()`, and export `CheckMergeTag`, `GMAIL_CLIP_BYTES`, and `gmailKilobytes`.
- **`@mailquilt/templates`:** upgrade all 16 Starter emails and 16 Saved Rows to native Format `v7` and add subpath exports (`./starters`, `./rows`, `./merge-tags`).
- **`@mailquilt/importers`:** add typed `ImportError`, non-throwing `safeImportEmail()`, `stripped-script` fallback warnings, expanded HTML/MJML format detection, and subpath exports (`./html`, `./mjml`, `./unlayer`, `./beefree`).
- **`@mailquilt/ai`:** add `AiAdapterError` (HTTP `status` + smart `retryable` retries), `timeoutMs` with Chrome 110+/Firefox 115+/Safari 16+ `AbortController` fallback, streaming `onDelta` across all client methods, `model`/`usage` telemetry, Merge Tag preservation in `translateEmail()`, and `normalizeProblemCode()`.
- **`@mailquilt/mcp`:** bump default MCP protocol to `2025-11-25`, add MCP tool `annotations`, wire `customBlocks` into `getToolDefinitions()` and `list_block_types` filtering, add string/plain-object shorthands for `mergeTags` and `persona`, add `WorkspacePathError("already_exists")`, and deduplicate `dist/bin.js`.
- **`@mailquilt/cli`:** add `help [command]`, `version`, typo suggestions, stdin (`-`), `-o` on `render`, `--social-icons-url` on `check`, JSON error envelopes, lazy subcommand loading, `HtmlDocument` support in `mailquilt dev`, and move `@mailquilt/editor` to `optionalDependencies`.
