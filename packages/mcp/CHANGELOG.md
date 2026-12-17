# @mailquilt/mcp

## 1.0.0

### Major Changes

- 3204973: Pre-1.0 ecosystem hardening across importers, templates, AI, MCP, CLI, install checks, and docs:
  
  - `@mailquilt/importers`: strip HTML comments before format detection, guard `NAMED_COLORS`/`SOCIAL_ALIASES`/`BEEFREE_MODULE_HANDLERS` with `Object.hasOwn`, enforce an iterative `MAX_IMPORT_DEPTH` (`256`) and iterative DOM/text helpers across HTML and MJML importers, unwrap nested wrapper divs around tables in O(N) time, make `normalizeColumnWidths()` always sum to `100`, filter and prune unused web fonts, and align optional option properties with `exactOptionalPropertyTypes`.
  - `@mailquilt/templates`: keep zero runtime dependencies while supporting `rgb(r, g, b)` contrast calculations, sanitizing brand color/font/URL inputs, fixing dark-paper contrast switching for default white rows, deep-freezing `STARTER_EMAILS` and `SAVED_ROWS`, making `applyBrandToDocument<T extends BrandableDocument>()` directly accept `@mailquilt/core`'s `BlocksDocument`, cloning `verticals`, fixing `headers.ts` merge-tag link construction, and aligning optional fields with `exactOptionalPropertyTypes`.
  - `@mailquilt/ai`: align `buttonBorderRadius` (`0-100`) and `translateEmail` schemas (`href`, removing unsupported `links` and deprecated `title`), stop emitting buffered/synthetic events on aborted SSE streams and always cancel readers in `finally`, scan past non-JSON `{...}`/`{{tag}}` tokens when parsing LLM output, include row/column `backgroundImage.url`, `video.props.playThumbnail`, and quote-aware HTML Block `<img src>` in URL safety and image allowlists, guard `PROBLEM_CODE_MAP`/`BLOCK_TYPE_LABELS` with `Object.hasOwn`, and align all client/prompt optional properties with `exactOptionalPropertyTypes`.
  - `@mailquilt/mcp`: **Breaking (types):** make `BlocksDocumentSummary.kind: "blocks"` required (and always emit it in `summarizeDocument()`) and replace Node `Readable`/`Writable` parameter types on `McpServer.startStdio()` / `startMcpStdioServer()` with structural `McpInputStream`/`McpOutputStream` (so consumers pass `skipLibCheck: false` without `@types/node`); also emit `ok: true` consistently across all 9 tools, validate and normalize custom blocks inside raw `create_email` rows, skip unchanged commands and avoid rewriting disk when `apply_commands` makes zero changes, enforce atomic `overwrite: false` via hard-link/`wx` fallback, and populate `inputPath` on all `WorkspacePathError` throws.
  - `@mailquilt/cli`: harden `mailquilt dev` SSE writes/cleanup and close active connections promptly on `close()`, flush pending edits and cancel stale fetches via `openSeq`/`AbortController` in the dev client, emit `ok: true` in `mailquilt import --json`, and forward injected `io.stdin`/`io.stdout` from `mailquilt mcp` to `@mailquilt/mcp`.
  - `@mailquilt/editor`: update README exports, host properties, methods, renderer note, and `mq-error` microtask timing.

### Minor Changes

- a7e9325: Breaking: pre-1.0.0 developer-experience overhaul across all 8 packages.
  
  - **`@mailquilt/editor` (Breaking):** rename the 6 `on*` host callback properties (`onSaveRow` → `saveRow`, `onSyncedRowChange` → `updateSyncedRow`, `onCreateComment` → `createComment`, `onDeleteComment` → `deleteComment`, `onReplyComment` → `replyToComment`, `onResolveComment` → `resolveComment`) so React 19, Vue 3, and Svelte 5 bind every callback directly in JSX/templates without `useRef`; add SSR guards and lazy `#editor` initialization on `MailquiltShell`; forward `customBlocks` on `<mailquilt-shell>`; align Svelte/Vue `HTMLAttributes` types; ship Custom Elements Manifest (`custom-elements.json`) and VS Code `html-custom-data.json` / `css-custom-data.json`.
  - **`@mailquilt/core` (Breaking):** narrow `Command`, `NewBlock`, `NewColumn`, and `HtmlCommand` into discriminated unions and replace Valibot inference in `.d.ts` with explicit Block prop interfaces (`BlockProps`, `BlockOf<T>`, `DOCUMENT_VERSION`); add `MailquiltError` and `LoadErrorCode` on `loadDocument()`/`loadBlocksDocument()`/`loadHtmlDocument()` failures and `createEditor()`/`createHtmlEditor()`/`toHtmlDocument()` throws; expose `applyAll()` on public `Editor`; add `createEmail({ empty, settings })`, `richText()`, and `headingText()`.
  - **`@mailquilt/renderer`:** add HTML-escaped, URL-validated `sampleValues` to `renderEmail()`, throw/re-export `MailquiltError` and `LoadErrorCode`, fix `AbortError` naming in `checkEmail()`, and export `CheckMergeTag`, `GMAIL_CLIP_BYTES`, and `gmailKilobytes`.
  - **`@mailquilt/templates` (Breaking):** rebuild the catalog natively in Format `v7` with 24 Starter emails across 6 categories (`wireframes`, `auth`, `billing`, `lifecycle`, `editorial`, `campaigns`) and 20 composable Saved Rows across 6 categories (`headers`, `heroes`, `content`, `data`, `conversion`, `footers`), replacing the previous `0.5.0`–`0.11.0` exports and category unions; add pure brand hydration (`applyBrand`, `applyBrandToDocument`, `applyBrandToRow`, `contrastTextColor`), stream-aware Merge Tag catalogs (`TRANSACTIONAL_MERGE_TAGS`, `SUBSCRIPTION_MERGE_TAGS`, `mergeTagsForStream`), lightweight metadata catalog/filtering (`STARTER_EMAIL_CATALOG`, `SAVED_ROW_CATALOG`, `filterStarters`, `filterSavedRows`), and subpath exports (`./starters`, `./rows`, `./merge-tags`, `./brand`, `./catalog`).
  - **`@mailquilt/importers`:** add typed `ImportError`, non-throwing `safeImportEmail()`, `stripped-script` fallback warnings, expanded HTML/MJML format detection, and subpath exports (`./html`, `./mjml`, `./unlayer`, `./beefree`).
  - **`@mailquilt/ai`:** add `AiAdapterError` (HTTP `status` + smart `retryable` retries), `timeoutMs` with Chrome 110+/Firefox 115+/Safari 16+ `AbortController` fallback, streaming `onDelta` across all client methods, `model`/`usage` telemetry, Merge Tag preservation in `translateEmail()`, and `normalizeProblemCode()`.
  - **`@mailquilt/mcp`:** bump default MCP protocol to `2025-11-25`, add MCP tool `annotations`, wire `customBlocks` into `getToolDefinitions()` and `list_block_types` filtering, add string/plain-object shorthands for `mergeTags` and `persona`, add `WorkspacePathError("already_exists")`, and deduplicate `dist/bin.js`.
  - **`@mailquilt/cli`:** add `help [command]`, `version`, typo suggestions, stdin (`-`), `-o` on `render`, `--social-icons-url` on `check`, JSON error envelopes, lazy subcommand loading, `HtmlDocument` support in `mailquilt dev`, and move `@mailquilt/editor` to `optionalDependencies`.
- fad32cd: Add 1.0.0 editor extensibility, Custom Blocks v2, and headless custom-editor primitives across `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/importers`, `@mailquilt/editor`, and `@mailquilt/mcp`.
  
  - **`@mailquilt/core`:** add `@mailquilt/core/controller` (`createEditorController()` — zero-DOM, `useSyncExternalStore`-compatible controller managing `BlocksDocument`/`HtmlDocument`, selection reconciliation, high-level actions, Phone-override routing across Blocks/Columns/Rows/`"email"`/`"emailStyle"`, and settings drafts); promote document traversal, layout, device, clipboard (`serializeClipboard`/`parseClipboard`), `getBlockDefaults()`, `richTextToPlainText()`, color, and validator helpers; add `group`, conditional `when`, and block-level async `actions` to `defineCustomBlock()`.
  - **`@mailquilt/renderer`:** add synchronous `createRenderer()` and `renderPreview()` (with `data-mq-*` anchors, clickable empty placeholders, and Custom Block `renderCanvas()` output without altering `renderEmail()` export HTML); export `richTextToHtml()`, `headingToHtml()`, and `socialIconUrl()`.
  - **`@mailquilt/importers`:** export zero-DOM `htmlToRichText()` and `htmlToHeadingText()` helpers.
  - **`@mailquilt/editor`:** add `hideTopBar` (`hide-top-bar`), `presets`, `readOnly` (`read-only`), `"custom:<type>"` Left Rail promotion in `blocks`, imperative methods (`applyAll`, `applyHtml`, `canUndo`, `canRedo`, `undo`, `redo`, `getMode`/`setMode`, `getDevice`/`setDevice`, `getLocale`/`setLocale`, `getPreset`/`setPreset`, `openRows`, `closeRows`, `openInspector`, `exitTextEditing`, `subscribeHtmlOperations`), `mq-selection-change` & `mq-view-change` events, 4 new slots (`inspector-start`, `inspector-end`, `left-rail-end`, `canvas-empty`), 13 CSS `::part(...)` targets (forwarded via `<mailquilt-shell>` `exportparts`), Custom Blocks v2 Inspector support, SSR-safe early property capture on `<mailquilt-shell>`, core helper re-exports (`createEmail`, `richText`, `headingText`, `loadDocument`), and the `@mailquilt/editor/prosemirror` subpath export.
  - **`@mailquilt/mcp`:** strip non-serializable `when` predicates when serializing Custom Block field catalogs.
- b0ad522: Final pre-1.0 API cleanup and polish across all 8 packages:
  
  - `@mailquilt/core`: **Breaking (types/schema):** remove unused `BlockTranslationOverride.title` from TypeScript types, Format `v7` Valibot schema, and `@mailquilt/core/schema.json` (while `fromVersion6` strips valid `v6` `title` strings on load so Format `v6` documents still migrate losslessly); update `countdownBlock` default `targetDate` to `2030-12-31T23:59:59Z`; validate BCP 47 locale keys in `createEditorController()` and `controller.setLocale()`; expose `align` on Image blocks in `getBlockFieldSpecs()` and `direction`/`mergeTagSyntax`/`plainText` in `getEmailFieldSpecs()`.
  - `@mailquilt/renderer`: **Breaking (types):** remove orphan `PersonaEvaluationSummary` export from the main entrypoint (still available on `@mailquilt/renderer/internal`); tighten `renderText()` TSDoc and remove stale MJML comments and keyword.
  - `@mailquilt/editor`: **Breaking (types):** remove orphan `PersonaEvaluationSummary` re-export; delete dead Style Mode helpers (`reachOf`, `ownValuesOf`, `sameValue`) and stale comments; validate typed color syntax on Custom Block color fields; apply dark simulation on Full HTML Mode `renderEmail` error fallback; update class JSDoc method lists; and harden CSS selector parsing edge cases in `pasted-html.ts`.
  - `@mailquilt/importers`: preserve inline styles on unwrapped anchors and parent alignment on unwrapped single-child images/buttons in `importHtml()`, and emit `stripped-script` warnings consistently for `<script>` elements inside rich text.
  - `@mailquilt/templates`: add missing `phone.fontSize` to `TemplateVideoBlockProps` and avoid double-cloning rows in `applyBrandToDocument()`.
  - `@mailquilt/ai`: enforce per-block Merge Tag preservation in `translateEmail()` and include `translations` in email-level `computeDiffPlan()` `before`/`after` snapshots.
  - `@mailquilt/cli`: trim object-form `--merge-tags` names in `mailquilt check`, avoid premature socket resets on HTTP 413 in `mailquilt dev`, and return `404` on `ENOENT` in `handleCdnAsset`.
  - `@mailquilt/mcp`: support `subject` and `compatibility.features` in `check_email` and trim `mergeTags` names consistently.
- c19945d: Breaking: reduce published package sizes by 6.5× unpacked (5.4× tarball) across all 8 `@mailquilt/*` packages, replace `mjml-browser`, `cheerio`, `postcss-selector-parser`, and CodeMirror 6 with zero-dependency implementations, and remove the multi-format Shell import dialog.
  
  - **`@mailquilt/editor` (Breaking):** remove the multi-format Shell import dialog (`importEmail` property on `<mailquilt-shell>` and `ImportEmailFormat` / `ImportEmailHandler` / `ImportEmailResult` types — import with `@mailquilt/importers` and pass the resulting document as `value`, while keeping `Import JSON…` and Full HTML mode's `importHtml`); replace CodeMirror 6 with a zero-dependency CSP-safe HTML code editor (`html-code-editor.ts`, 4.06 KB gz); replace `postcss-selector-parser` with a zero-dependency CSS Selectors L4 parser; lazy-load optional Check, Full HTML mode, Media Library, AI, and collaboration UI subsystems (with `getUpdateComplete()` waiting for newly triggered lazy chunks); deduplicate `dist/index.js` and `dist/cdn/index.js` via a shared `__boot(deps)` runtime; compact Lit CSS/HTML templates, locale tables, manifests, and third-party license notices.
  - **`@mailquilt/renderer`:** replace `mjml-browser` and `cheerio` with a zero-dependency direct email HTML compiler (`compile-html.ts`, 8.93 KB gz), lazy-load `checkEmail()`, and re-encode the 20 Social PNG icons to 8-bit indexed palettes.
  - **`@mailquilt/core`:** deduplicate repeated sub-schemas in `@mailquilt/core/schema.json` using JSON Schema `$defs` (591.5 KB → 23.8 KB).
  - **`@mailquilt/mcp`:** resolve `#/$defs/*` references in `buildBlockCatalog()` so `list_block_types` returns self-contained schemas with zero dangling `$ref` pointers.
  - **`@mailquilt/cli`:** minify the embedded `mailquilt dev` HTML/CSS/JS shell at build time.
  - **`@mailquilt/templates`:** compact starter and saved-row padding definitions via `pad()` / `padX()`.
  - **All 8 packages:** enable JS minification and omit raw `src/` and `.map` sourcemaps from npm tarballs while keeping full JSDoc in `.d.ts`.

### Patch Changes

- 258b974: Refresh package READMEs, package descriptions, and public TSDoc comments across all packages.
- daf1c4d: Pre-1.0 hardening across the ecosystem packages:
  
  - `@mailquilt/templates`: Fix dark-paper WCAG AA contrast in `applyBrand*()` across hex and `rgba()` backgrounds (auto-adjusting default text color, compositing translucent `rgba()` over parent surfaces, resolving column/row/box/table-header surfaces, and disabling light zebra stripes on dark surfaces), and deep-freeze static catalog, category, and merge-tag exports.
  - `@mailquilt/importers`: Replace O(N²) comment-stripping regex in `detectImportFormat()` with a linear scanner, preserve `<img>` and styled button `<a>` inside inline wrappers (`<span>`, `<p><span>`), stop misclassifying plain white/transparent table cells as Button Blocks, separate consecutive block/nested list items with `hardBreak`, and re-export `ImportError` and public types from format subpaths.
  - `@mailquilt/ai`: Scan raw and sanitized HTML Blocks tag-by-tag for `<img src>`, `background`, MSO conditionals, and CSS `url(...)`, validate and apply normalized Custom Block data and all `type: "image"`/`"url"` fields in `generateEmail()` and Command validation, preserve original command ordering and atomic `applyAll()` execution in `applyAcceptedDiffs()`, and restrict `extractEmailStyle()` settings to `backgroundColor` and `fontFamily`.
  - `@mailquilt/cli`: Keep `mailquilt dev` from overwriting refused files on click, serialize overlapping `PUT` saves while preserving failed edits and preventing SSE/switch races, reject unknown `--brand` keys, and add `--subject`, `--compatibility-clients`, and `--compatibility-features` flags to `mailquilt check`.
  - `@mailquilt/mcp`: Map `ENOTDIR` and `ELOOP` filesystem errors to structured `WorkspacePathError`s without leaking host paths, and reject unknown tool arguments in `dispatchTool()`.
- a98bbae: Add npm discovery keywords, author, funding, and package-specific documentation homepage links across all published packages.
- b3fd28e: Breaking: unify branding to single-word **Mailquilt** across all packages, Web Components, TypeScript APIs, schemas, UI strings/locales, CLI, MCP, and agent skill.
  
  - **`@mailquilt/editor` (Breaking):** rename custom elements `<mail-quilt>` → `<mailquilt-editor>` and `<mail-quilt-shell>` → `<mailquilt-shell>`, rename shipped classes and types (`MailQuilt` → `MailquiltEditor`, `MailQuiltShell` → `MailquiltShell`, `MailQuiltChangeEvent` → `MailquiltChangeEvent`, `MailQuiltErrorEvent` → `MailquiltErrorEvent`, `MailQuiltPresenceEvent` → `MailquiltPresenceEvent`, `MailQuiltStrings` → `MailquiltStrings`, `MailQuiltLocale` → `MailquiltLocale`, `MailQuiltTheme` → `MailquiltTheme`, `MailQuiltChrome` → `MailquiltChrome`, `MailQuiltPreset` → `MailquiltPreset`), update clipboard attribute `data-mail-quilt` → `data-mailquilt` and storage key `mail-quilt:not-on-device` → `mailquilt:not-on-device`, and update `"shell.exportJsonHelp"` across all 8 UI locales.
  - **`@mailquilt/ai` (Breaking):** rename `MailQuiltAiClient` → `MailquiltAiClient`, update structured-output `schemaName` values (`MailQuilt*` → `Mailquilt*`), and update system prompts.
  - **`@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/cli`, `@mailquilt/mcp`, `@mailquilt/importers`, `@mailquilt/templates`:** update Format `v7` JSON Schema metadata, CLI help and dev shell (`<mailquilt-shell>`), MCP server/tool descriptions, importer messages, package descriptions, and READMEs to `Mailquilt`.
- Updated dependencies [54cd765]
- Updated dependencies [311dccf]
- Updated dependencies [e4432d5]
- Updated dependencies [258b974]
- Updated dependencies [a7e9325]
- Updated dependencies [daf1c4d]
- Updated dependencies [3204973]
- Updated dependencies [fad32cd]
- Updated dependencies [ef9f71f]
- Updated dependencies [b0ad522]
- Updated dependencies [a98bbae]
- Updated dependencies [b3fd28e]
- Updated dependencies [c19945d]
- Updated dependencies [8d4686c]
- Updated dependencies [c5c07e6]
- Updated dependencies [b91e0d7]
- Updated dependencies [2b371d8]
  - @mailquilt/core@1.0.0
  - @mailquilt/renderer@1.0.0
  - @mailquilt/importers@1.0.0

## 0.11.0

### Patch Changes

- Updated dependencies [fe4058f]
  - @mailquilt/core@0.11.0
  - @mailquilt/importers@0.11.0
  - @mailquilt/renderer@0.11.0

## 0.10.0

### Minor Changes

- f893f66: Ship `@mailquilt/importers` (HTML, MJML, Unlayer, and Beefree importers to Format v7 `BlocksDocument`) and add Full HTML (`HtmlDocument`) support across `@mailquilt/renderer`, `@mailquilt/cli` (`mailquilt import`, `render`, `check`), and `@mailquilt/mcp` (`import_email`, `read_email`, `render_html`, `render_text`, `check_email`).

### Patch Changes

- Updated dependencies [ba23347]
- Updated dependencies [f893f66]
  - @mailquilt/core@0.10.0
  - @mailquilt/importers@0.10.0
  - @mailquilt/renderer@0.10.0

## 0.9.0

### Minor Changes

- 3ce3b4c: Add Format `v6` rendering, governance checks, CLI flags, MCP parameters, and AI localization support:
  
  - **Multi-ESP rendering & Persona evaluation (`@mailquilt/renderer`):** `renderEmail()`, `renderText()`, and `checkEmail()` accept optional `locale`, `mergeTagSyntax` (`handlebars`, `liquid`, `jinja`, `mailchimp`, or custom `{ open, close }`), and `persona` (`TestPersona`) to either emit native ESP template wrappers (`{% if %}`, `{% for %}`, `{{#if}}`, `{{#each}}`, `*|IF|*|`) or evaluate Conditions, Loops, and Merge Tag fallbacks for a Persona.
  - **RTL & Translations (`@mailquilt/renderer`):** Automatic `<html dir="rtl">`, `<body dir="rtl">`, right-aligned default copy, flipped list indentation, and Outlook MSO RTL table attributes, plus `checkEmail()` rules `rtl-direction-mismatch` (with 1-click fix), `missing-translation`, and opt-in `missing-merge-tag-fallback`.
  - **CLI & MCP (`@mailquilt/cli`, `@mailquilt/mcp`):** Add `--locale`, `--syntax`, `--persona`, and `--require-fallbacks` flags to `mailquilt render` and `mailquilt check`, and matching parameters to MCP `render_html`, `render_text`, and `check_email`.
  - **AI (`@mailquilt/ai`):** Add lock-aware prompt rules and `translateEmail()` returning validated `setTranslation` commands.

### Patch Changes

- Updated dependencies [92414f8]
- Updated dependencies [3ce3b4c]
- Updated dependencies [6ed306b]
  - @mailquilt/core@0.9.0
  - @mailquilt/renderer@0.9.0

## 0.8.0

### Minor Changes

- 169a517: Expand `checkEmail()`, `mailquilt check`, and MCP `check_email` with Brand Check guardrails (approved colors with nearest-color 1-click fixes, approved fonts, disallowed words, allowed link domains, and optional HTML size cap), offline Can I email HTML/CSS compatibility advisories, opt-in async broken-link validation (`checkLinks`), and sync/async custom host rules (`rules`).

### Patch Changes

- Updated dependencies [169a517]
  - @mailquilt/renderer@0.8.0
  - @mailquilt/core@0.8.0

## 0.7.0

### Minor Changes

- cbc97a4: Add 1-file declarative Custom Blocks API (`defineCustomBlock`), built-in `countdownBlock`, HTML Block (`html`), Table Block (`table`), and Custom Block (`custom`) across Format v5, `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/mcp`, `@mailquilt/ai`, and compile-safe `@mailquilt/editor` support.

### Patch Changes

- Updated dependencies [5ca3fd2]
- Updated dependencies [fc20cf5]
- Updated dependencies [cbc97a4]
  - @mailquilt/renderer@0.7.0
  - @mailquilt/core@0.7.0

## 0.6.0

### Patch Changes

- @mailquilt/core@0.6.0
  - @mailquilt/renderer@0.6.0

## 0.5.0

### Minor Changes

- Initial release of three new MIT-licensed packages for Mail Quilt 0.5.0:
  
  - `@mailquilt/templates`: 16 production-ready Starter emails and 16 Saved Rows in format v4 with zero runtime dependencies and tree-shakeable individual exports.
  - `@mailquilt/mcp`: standalone stdio JSON-RPC 2.0 MCP server (`mailquilt-mcp`) backed by `@mailquilt/core` and `@mailquilt/renderer` with 8 tools (`list_block_types`, `create_email`, `read_email`, `apply_commands`, `render_html`, `render_text`, `check_email`, `get_preview_url`).
  - `@mailquilt/cli`: command-line interface (`mailquilt`) with `render`, `check`, `mcp`, and localhost-only `mailquilt dev` live editing mode.

### Patch Changes

- @mailquilt/core@0.5.0
  - @mailquilt/renderer@0.5.0
