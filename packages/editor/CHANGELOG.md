# @mailquilt/editor

## 1.0.0

### Major Changes

- 1ace799: Breaking: drop the `@mailquilt/react` wrapper package and the internal-only `@mailquilt/editor/internal` subpath in favor of using `<mailquilt-editor>` and `<mailquilt-shell>` directly in React, and add the type-only `@mailquilt/editor/react` subpath (`MailquiltJsxProps`, `MailquiltShellJsxProps`, and React JSX `IntrinsicElements` augmentation) alongside `@mailquilt/editor/vue` and `@mailquilt/editor/svelte`.
- a7e9325: Breaking: pre-1.0.0 developer-experience overhaul across all 8 packages.
  
  - **`@mailquilt/editor` (Breaking):** rename the 6 `on*` host callback properties (`onSaveRow` → `saveRow`, `onSyncedRowChange` → `updateSyncedRow`, `onCreateComment` → `createComment`, `onDeleteComment` → `deleteComment`, `onReplyComment` → `replyToComment`, `onResolveComment` → `resolveComment`) so React 19, Vue 3, and Svelte 5 bind every callback directly in JSX/templates without `useRef`; add SSR guards and lazy `#editor` initialization on `MailquiltShell`; forward `customBlocks` on `<mailquilt-shell>`; align Svelte/Vue `HTMLAttributes` types; ship Custom Elements Manifest (`custom-elements.json`) and VS Code `html-custom-data.json` / `css-custom-data.json`.
  - **`@mailquilt/core` (Breaking):** narrow `Command`, `NewBlock`, `NewColumn`, and `HtmlCommand` into discriminated unions and replace Valibot inference in `.d.ts` with explicit Block prop interfaces (`BlockProps`, `BlockOf<T>`, `DOCUMENT_VERSION`); add `MailquiltError` and `LoadErrorCode` on `loadDocument()`/`loadBlocksDocument()`/`loadHtmlDocument()` failures and `createEditor()`/`createHtmlEditor()`/`toHtmlDocument()` throws; expose `applyAll()` on public `Editor`; add `createEmail({ empty, settings })`, `richText()`, and `headingText()`.
  - **`@mailquilt/renderer`:** add HTML-escaped, URL-validated `sampleValues` to `renderEmail()`, throw/re-export `MailquiltError` and `LoadErrorCode`, fix `AbortError` naming in `checkEmail()`, and export `CheckMergeTag`, `GMAIL_CLIP_BYTES`, and `gmailKilobytes`.
  - **`@mailquilt/templates` (Breaking):** rebuild the catalog natively in Format `v7` with 24 Starter emails across 6 categories (`wireframes`, `auth`, `billing`, `lifecycle`, `editorial`, `campaigns`) and 20 composable Saved Rows across 6 categories (`headers`, `heroes`, `content`, `data`, `conversion`, `footers`), replacing the previous `0.5.0`–`0.11.0` exports and category unions; add pure brand hydration (`applyBrand`, `applyBrandToDocument`, `applyBrandToRow`, `contrastTextColor`), stream-aware Merge Tag catalogs (`TRANSACTIONAL_MERGE_TAGS`, `SUBSCRIPTION_MERGE_TAGS`, `mergeTagsForStream`), lightweight metadata catalog/filtering (`STARTER_EMAIL_CATALOG`, `SAVED_ROW_CATALOG`, `filterStarters`, `filterSavedRows`), and subpath exports (`./starters`, `./rows`, `./merge-tags`, `./brand`, `./catalog`).
  - **`@mailquilt/importers`:** add typed `ImportError`, non-throwing `safeImportEmail()`, `stripped-script` fallback warnings, expanded HTML/MJML format detection, and subpath exports (`./html`, `./mjml`, `./unlayer`, `./beefree`).
  - **`@mailquilt/ai`:** add `AiAdapterError` (HTTP `status` + smart `retryable` retries), `timeoutMs` with Chrome 110+/Firefox 115+/Safari 16+ `AbortController` fallback, streaming `onDelta` across all client methods, `model`/`usage` telemetry, Merge Tag preservation in `translateEmail()`, and `normalizeProblemCode()`.
  - **`@mailquilt/mcp`:** bump default MCP protocol to `2025-11-25`, add MCP tool `annotations`, wire `customBlocks` into `getToolDefinitions()` and `list_block_types` filtering, add string/plain-object shorthands for `mergeTags` and `persona`, add `WorkspacePathError("already_exists")`, and deduplicate `dist/bin.js`.
  - **`@mailquilt/cli`:** add `help [command]`, `version`, typo suggestions, stdin (`-`), `-o` on `render`, `--social-icons-url` on `check`, JSON error envelopes, lazy subcommand loading, `HtmlDocument` support in `mailquilt dev`, and move `@mailquilt/editor` to `optionalDependencies`.
- a6cbf08: Harden `<mailquilt-editor>` and `<mailquilt-shell>` for 1.0.0: hydrate inline styles in `<mq-isolated-html>` via CSSOM under strict CSP and cache stylesheets per document, preserve active translations across Simple-mode `/` inserts and remote primary-locale updates, close `readOnly` editing/drag/keyboard/Check-undo leaks and keep the phone readOnly Selection Dock keyboard-reachable, prevent in-frame link navigation in Check Mode previews (including WebKit/Safari), make Custom Block Inspector `settingsDraft` Escape handling draft-only, fix RTL horizontal inversions, keep UI synced on subscriber exceptions and `value = null` resets, reset comment submission state on disconnect/doc switch, harden `getLocale()`, annotate `pastedHtmlParser` with `: DOMParser`, sync locale copy/plurals, and short-circuit `hasHostListChanged` and early `<mailquilt-shell>` method syncs.
  
  - **Breaking (types):** Removed three unused `StringId` keys (`"canvas.tapBlock"`, `"table.rowRemoved"`, and `"table.columnRemoved"`) from `STRINGS` and shipped locales before locking `StringId` in 1.0.0.
- be7d065: Harden `@mailquilt/editor`, `<mailquilt-shell>`, and `@mailquilt/editor/prosemirror` across CSP compliance, `readOnly` enforcement, `hideEmailStyle`, async cancellation, and headless ergonomics:
  
  - **Strict CSP compliance (zero `style-src 'unsafe-inline'` violations):** Switch `<mq-isolated-html>` to constructable `CSSStyleSheet` (`adoptedStyleSheets`) and replace remaining raw `style=` attributes in `ai-drawer`, `check-mode`, and `html-mode` with `styleProperties(...)` and CSS classes.
  - **Complete `readOnly` & `hideEmailStyle` enforcement:** Disable Inspector fieldsets, Dynamic/Governance/Synced Row controls, media pickers, asset uploads, color picker, table/HTML inline editors, and video play-button writes in `readOnly` mode; close open mutating overlays when `readOnly` becomes `true`; guard async lazy-load completions against `readOnly`; and hide AI "Match brand" (`extractStyle`) and hidden Email Style Check fixes when `hideEmailStyle` is enabled while keeping RTL `direction` fixable.
  - **Async safety & Shell lifecycle:** Abort in-flight `uploadAsset` requests on document switch, disconnect, or `readOnly`; guard Custom Block `runAction` against stale completions and read live documents in Color Picker commits; catch `updateSyncedRow` rejections; sync all `<mailquilt-shell>` host properties before early imperative calls and await the inner editor in `getUpdateComplete()`.
  - **Locale batches, HTML preview & interaction polish:** Rewrite `applyAll()` and batch commands via `rewriteCommandsForLocale` without spurious `mq-change` on no-ops; guard Full HTML Mode preview iframe against file drops, link navigation, and history keys; preserve textarea clicks in `presses.ts`; traverse `assignedSlot` in `placeOf()`; open Inspector on narrow desktop in `openInspector()`; respect IME `isComposing`; keep `.focal-grid` LTR; allow retrying collaboration UI lazy loads; reconcile stale Check personas; report `pickImage` errors and `onPicked` refusals in Media Library; and protect open overlay panels during drag-and-drop.
  - **Headless `@mailquilt/editor/prosemirror`:** Guard `toggleMark("bold")` on `canBold`, narrow `createRichTextSession({ lists: false }).onChange` to `RichTextHeadingDocument`, break typing sessions on `setContent()`, export `MERGE_TAG_PICKER_ID` / `mergeTagPickerOptionId` and `isInPicker` blur containment, and clear destroyed view references in `mergeTagsFromText`.
  - **Breaking (types):** Removed 47 unused legacy `StringId` keys across `STRINGS` and all locale packs (including removed Style Mode keys). Hosts overriding only active keys are unaffected; hosts typing exhaustive `Record<StringId, string>` maps or referencing the removed keys should drop those entries.
- b0ad522: Final pre-1.0 API cleanup and polish across all 8 packages:
  
  - `@mailquilt/core`: **Breaking (types/schema):** remove unused `BlockTranslationOverride.title` from TypeScript types, Format `v7` Valibot schema, and `@mailquilt/core/schema.json` (while `fromVersion6` strips valid `v6` `title` strings on load so Format `v6` documents still migrate losslessly); update `countdownBlock` default `targetDate` to `2030-12-31T23:59:59Z`; validate BCP 47 locale keys in `createEditorController()` and `controller.setLocale()`; expose `align` on Image blocks in `getBlockFieldSpecs()` and `direction`/`mergeTagSyntax`/`plainText` in `getEmailFieldSpecs()`.
  - `@mailquilt/renderer`: **Breaking (types):** remove orphan `PersonaEvaluationSummary` export from the main entrypoint (still available on `@mailquilt/renderer/internal`); tighten `renderText()` TSDoc and remove stale MJML comments and keyword.
  - `@mailquilt/editor`: **Breaking (types):** remove orphan `PersonaEvaluationSummary` re-export; delete dead Style Mode helpers (`reachOf`, `ownValuesOf`, `sameValue`) and stale comments; validate typed color syntax on Custom Block color fields; apply dark simulation on Full HTML Mode `renderEmail` error fallback; update class JSDoc method lists; and harden CSS selector parsing edge cases in `pasted-html.ts`.
  - `@mailquilt/importers`: preserve inline styles on unwrapped anchors and parent alignment on unwrapped single-child images/buttons in `importHtml()`, and emit `stripped-script` warnings consistently for `<script>` elements inside rich text.
  - `@mailquilt/templates`: add missing `phone.fontSize` to `TemplateVideoBlockProps` and avoid double-cloning rows in `applyBrandToDocument()`.
  - `@mailquilt/ai`: enforce per-block Merge Tag preservation in `translateEmail()` and include `translations` in email-level `computeDiffPlan()` `before`/`after` snapshots.
  - `@mailquilt/cli`: trim object-form `--merge-tags` names in `mailquilt check`, avoid premature socket resets on HTTP 413 in `mailquilt dev`, and return `404` on `ENOENT` in `handleCdnAsset`.
  - `@mailquilt/mcp`: support `subject` and `compatibility.features` in `check_email` and trim `mergeTags` names consistently.
- b3fd28e: Breaking: unify branding to single-word **Mailquilt** across all packages, Web Components, TypeScript APIs, schemas, UI strings/locales, CLI, MCP, and agent skill.
  
  - **`@mailquilt/editor` (Breaking):** rename custom elements `<mail-quilt>` → `<mailquilt-editor>` and `<mail-quilt-shell>` → `<mailquilt-shell>`, rename shipped classes and types (`MailQuilt` → `MailquiltEditor`, `MailQuiltShell` → `MailquiltShell`, `MailQuiltChangeEvent` → `MailquiltChangeEvent`, `MailQuiltErrorEvent` → `MailquiltErrorEvent`, `MailQuiltPresenceEvent` → `MailquiltPresenceEvent`, `MailQuiltStrings` → `MailquiltStrings`, `MailQuiltLocale` → `MailquiltLocale`, `MailQuiltTheme` → `MailquiltTheme`, `MailQuiltChrome` → `MailquiltChrome`, `MailQuiltPreset` → `MailquiltPreset`), update clipboard attribute `data-mail-quilt` → `data-mailquilt` and storage key `mail-quilt:not-on-device` → `mailquilt:not-on-device`, and update `"shell.exportJsonHelp"` across all 8 UI locales.
  - **`@mailquilt/ai` (Breaking):** rename `MailQuiltAiClient` → `MailquiltAiClient`, update structured-output `schemaName` values (`MailQuilt*` → `Mailquilt*`), and update system prompts.
  - **`@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/cli`, `@mailquilt/mcp`, `@mailquilt/importers`, `@mailquilt/templates`:** update Format `v7` JSON Schema metadata, CLI help and dev shell (`<mailquilt-shell>`), MCP server/tool descriptions, importer messages, package descriptions, and READMEs to `Mailquilt`.
- c19945d: Breaking: reduce published package sizes by 6.5× unpacked (5.4× tarball) across all 8 `@mailquilt/*` packages, replace `mjml-browser`, `cheerio`, `postcss-selector-parser`, and CodeMirror 6 with zero-dependency implementations, and remove the multi-format Shell import dialog.
  
  - **`@mailquilt/editor` (Breaking):** remove the multi-format Shell import dialog (`importEmail` property on `<mailquilt-shell>` and `ImportEmailFormat` / `ImportEmailHandler` / `ImportEmailResult` types — import with `@mailquilt/importers` and pass the resulting document as `value`, while keeping `Import JSON…` and Full HTML mode's `importHtml`); replace CodeMirror 6 with a zero-dependency CSP-safe HTML code editor (`html-code-editor.ts`, 4.06 KB gz); replace `postcss-selector-parser` with a zero-dependency CSS Selectors L4 parser; lazy-load optional Check, Full HTML mode, Media Library, AI, and collaboration UI subsystems (with `getUpdateComplete()` waiting for newly triggered lazy chunks); deduplicate `dist/index.js` and `dist/cdn/index.js` via a shared `__boot(deps)` runtime; compact Lit CSS/HTML templates, locale tables, manifests, and third-party license notices.
  - **`@mailquilt/renderer`:** replace `mjml-browser` and `cheerio` with a zero-dependency direct email HTML compiler (`compile-html.ts`, 8.93 KB gz), lazy-load `checkEmail()`, and re-encode the 20 Social PNG icons to 8-bit indexed palettes.
  - **`@mailquilt/core`:** deduplicate repeated sub-schemas in `@mailquilt/core/schema.json` using JSON Schema `$defs` (591.5 KB → 23.8 KB).
  - **`@mailquilt/mcp`:** resolve `#/$defs/*` references in `buildBlockCatalog()` so `list_block_types` returns self-contained schemas with zero dangling `$ref` pointers.
  - **`@mailquilt/cli`:** minify the embedded `mailquilt dev` HTML/CSS/JS shell at build time.
  - **`@mailquilt/templates`:** compact starter and saved-row padding definitions via `pad()` / `padX()`.
  - **All 8 packages:** enable JS minification and omit raw `src/` and `.map` sourcemaps from npm tarballs while keeping full JSDoc in `.d.ts`.
- 8d4686c: Breaking: remove Style Mode (`Edit | Style | Check` → `Edit | Check`) and unify Email style controls (`Colors`, `Text`, and `Button corners`) with `Layout & Inbox` (`Width`, `Preheader`, `Language`, `Direction`) inside Edit Mode's Email Inspector:
  
  - `@mailquilt/core`: narrow `CollaboratorPresence["mode"]` from `"edit" | "style" | "check"` to `"edit" | "check"`.
  - `@mailquilt/editor`: narrow `Mode` (and `modes`, `mode`, `setMode()`, `getMode()`) to `"edit" | "check"`, remove `::part(style-panel)`, add `hideEmailStyle` / `hide-email-style` on `<mailquilt-editor>` and `<mailquilt-shell>` for brand-locked hosts, open desktop Font popovers beside the Inspector (matching Color popovers), and track bounded enclosing scroll containers so docked rails and the Inspector scroll independently inside fixed-height embeds.

### Minor Changes

- 54cd765: Strengthen Check Mode and `checkEmail()` pre-flight email QA across accessibility, dynamic content, dark mode, deliverability, and editor wiring:
  
  - `@mailquilt/core`: fix Countdown Block contrast validation for `"pill"` (`4.5:1`), `"minimal"` digits, and `labelColor` (`4.5:1`).
  - `@mailquilt/renderer`: fix loop `itemAlias` scoping, persona pre-substitution tag/unsubscribe checks, localized `rtl-direction-mismatch`/`missing-translation` targeting, HTML Block accessibility & pre-sanitization CSS checks, `HtmlDocument` comment/unquoted-attribute/template inspection, `checkableLinkUrls(doc, { locale, persona })`, and digit-containing brand word boundaries; add `malformed-merge-tag`, `empty-plain-text`, custom plain-text unsubscribe check, `placeholder-link`, `style-too-large` (Gmail 16 KB & body `<style>`), `unsupported-dynamic-syntax`, multilingual `vague-link-text` across all 8 locales, `subject` validation, and new offline `compatibility` advisories (`image-format`, `insecure-image`, `gmail-size-warning`, `small-font-size`, `email-too-wide`, `url-shortener`, `html-tags`, `dark-mode-contrast`, `heading-hierarchy`).
  - `@mailquilt/editor`: fix Custom Plain Text persona data leak and enable Custom Plain Text editing on `HtmlDocument`, wire `requireMergeTagFallbacks` and `subject` into Check Mode, forward `locale`/`persona` into `runCheckLinks()` and abort stale link checks on persona/syntax switch, fix loop row ID resolution, HTML Block/Row/Column fix focus, Email Inspector `showSetting("direction")`, dark-mode simulator `url(...#hex)` preservation, and add translations for all new Check findings across all 8 locales.
- 6a74dad: Expand `@mailquilt/editor/prosemirror` into a turnkey, zero-Lit custom rich-text kit:
  
  - Export `createRichTextSession()` wrapping `createTextSchema()`, `mergeTagsFromText()`, optional `mergeTagPicker()`, typing-pause `mergeKey` coalescing, cursor-preserving external `setContent()`, and CSP-safe `viewProps()`.
  - Export `reconcileTextContent()`, `FROM_SET_CONTENT`, `pastedContent()`, `asPasted()`, `pastedHtmlParser()`, `withoutStyles()`, `mergeTagPicker()`, `pickerOf()`, `moveInMergeTagPicker()`, `pickMergeTag()`, `closeMergeTagPicker()`, and `startMergeTag()`.
- fad32cd: Add 1.0.0 editor extensibility, Custom Blocks v2, and headless custom-editor primitives across `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/importers`, `@mailquilt/editor`, and `@mailquilt/mcp`.
  
  - **`@mailquilt/core`:** add `@mailquilt/core/controller` (`createEditorController()` — zero-DOM, `useSyncExternalStore`-compatible controller managing `BlocksDocument`/`HtmlDocument`, selection reconciliation, high-level actions, Phone-override routing across Blocks/Columns/Rows/`"email"`/`"emailStyle"`, and settings drafts); promote document traversal, layout, device, clipboard (`serializeClipboard`/`parseClipboard`), `getBlockDefaults()`, `richTextToPlainText()`, color, and validator helpers; add `group`, conditional `when`, and block-level async `actions` to `defineCustomBlock()`.
  - **`@mailquilt/renderer`:** add synchronous `createRenderer()` and `renderPreview()` (with `data-mq-*` anchors, clickable empty placeholders, and Custom Block `renderCanvas()` output without altering `renderEmail()` export HTML); export `richTextToHtml()`, `headingToHtml()`, and `socialIconUrl()`.
  - **`@mailquilt/importers`:** export zero-DOM `htmlToRichText()` and `htmlToHeadingText()` helpers.
  - **`@mailquilt/editor`:** add `hideTopBar` (`hide-top-bar`), `presets`, `readOnly` (`read-only`), `"custom:<type>"` Left Rail promotion in `blocks`, imperative methods (`applyAll`, `applyHtml`, `canUndo`, `canRedo`, `undo`, `redo`, `getMode`/`setMode`, `getDevice`/`setDevice`, `getLocale`/`setLocale`, `getPreset`/`setPreset`, `openRows`, `closeRows`, `openInspector`, `exitTextEditing`, `subscribeHtmlOperations`), `mq-selection-change` & `mq-view-change` events, 4 new slots (`inspector-start`, `inspector-end`, `left-rail-end`, `canvas-empty`), 13 CSS `::part(...)` targets (forwarded via `<mailquilt-shell>` `exportparts`), Custom Blocks v2 Inspector support, SSR-safe early property capture on `<mailquilt-shell>`, core helper re-exports (`createEmail`, `richText`, `headingText`, `loadDocument`), and the `@mailquilt/editor/prosemirror` subpath export.
  - **`@mailquilt/mcp`:** strip non-serializable `when` predicates when serializing Custom Block field catalogs.
- f5d3336: Complete headless top-bar panel controls and editor ergonomics:
  
  - Add `openAddPanel()`, `closeAddPanel()`, `openAi()`, `closeAi()`, `openComments()`, `closeComments()`, and `openHtmlSwitch()` imperative methods on `<mailquilt-editor>` and `<mailquilt-shell>`.
  - Expose `notOnDevice` (`"fold" | "fade" | "hide"`, attribute `not-on-device`) and the `NotOnDevice` type publicly on `<mailquilt-editor>` (including React/Svelte JSX types and Custom Elements Manifest).
  - Stabilize `richTextPlugins` so passing an inline function in React no longer destroys and remounts mounted ProseMirror views on re-render.
- b1d4355: Mirror `<mailquilt-editor>` and `<mailquilt-shell>` chrome to RTL (`dir="rtl"`) when `strings.language` is a right-to-left language (such as `ar` or `he`):
  
  - Drive `.ui` direction from `--_mq-ui-dir` / `--_mq-dir-sign` so RTL locales mirror the rail, Inspector, Add panel, switches, drawers, badges, and tooltips while LTR locales remain LTR even on RTL host pages.
  - Explicitly isolate the `.email` canvas `dir` from editor chrome direction (keeping LTR emails LTR inside Arabic/Hebrew chrome) and keep geometric controls (HSV color picker, HTML code views) LTR.
  - Fix `inset-inline-start: 50%` + `translateX(-50%)` centering on floating pickers/bars (`adding.ts`, `table-block-view.ts`, `simple-quick-bar.ts`) and RTL inline-end tooltip placement (`tooltips.ts`).
- 6c1e981: Refine the editor and Shell visual system, iconography, controls, and error presentation:
  
  - Unify the light and dark theme hierarchy in `theme.ts` with 3-tier dark elevation, harmonized recessed input wells (`--_mq-surface-well` / `--_mq-surface-well-nested`), gentle control borders, and matched `30px` desktop / `40px` phone segmented controls across the Inspector, Style, Check, HTML, and collaboration panels.
  - Replace custom inline SVGs with a cohesive MIT Hugeicons icon set across every toolbar, panel, and sheet.
  - Replace native browser `<input type="color">` controls with a unified custom Color Picker popover (and phone bottom sheet) shared across the Inspector, Style, and Simple bar.
  - Move explanatory field helper copy into accessible `(i)` info tooltips, add warm-delay hover tooltips with shortcut badges, and refine drag handles, selection tags, and focus transitions.
  - Remove the duplicate desktop `+` popover inside the Rows drawer (keeping the left-rail `+` Add drawer as the single desktop insertion surface) and move `Switch to HTML mode` into `<mailquilt-shell>`'s `⋯` menu while keeping `Blocks` directly visible in Full HTML Mode.
  - Float `<mailquilt-shell>` error notices over the bottom of the workspace without shifting the email layout, clamping multi-error refusals with an expandable scrollable monospace details list, copy action, and focus-restoring dismiss button.

### Patch Changes

- 03b839c: Make the desktop font selector popover more compact and keep the Check Mode Plain text header stable across `Copy text`, `Auto` / `Custom` toggles, and narrow desktop widths.
- 311dccf: Harden CSS `url()` sanitization, governance lock enforcement, Merge Tag fallbacks, circular collaboration inputs, and locale editing:
  
  - Parse CSS `url(...)` calls with a linear quote-aware scanner in `sanitizeEmailHtml()` so parenthesized or disallowed URLs cannot bypass the allowlist.
  - Prevent `updateBlockProps({ lock: null })` from clearing locks without `bypassLocks: true`, and block `removeRow`, `setRowLayout` (for removed columns), and `syncRowFromInstance` when child Blocks are locked.
  - Guard `copyData()`, `loadDocument()`, `validateOperation()`, `loadOperations()`, and `loadHtmlOperations()` against circular references instead of throwing `RangeError`.
  - Harden `formatMergeTag()` fallback values against ESP delimiter, quote-split, control-character, and boundary breakouts across Liquid, Jinja, Handlebars, and Mailchimp.
  - Reset `direction` to `"ltr"` when resolving LTR translations on an RTL base email, allow toggling linked/alt Images to `decorative: true` in non-default locales, align `resolveBlockStyle("image").align` with `"center"`, and suppress no-op notifications in `EditorController.applyAll([])`.
  - Remove the unreleased single-command `rewriteCommandForLocale()` wrapper in favor of `rewriteCommandsForLocale()` and route `<mailquilt-editor>`'s `#apply()` through `rewriteCommandsForLocale()` so mixed copy+style edits never overwrite base-locale text.
- 258b974: Refresh package READMEs, package descriptions, and public TSDoc comments across all packages.
- 3204973: Pre-1.0 ecosystem hardening across importers, templates, AI, MCP, CLI, install checks, and docs:
  
  - `@mailquilt/importers`: strip HTML comments before format detection, guard `NAMED_COLORS`/`SOCIAL_ALIASES`/`BEEFREE_MODULE_HANDLERS` with `Object.hasOwn`, enforce an iterative `MAX_IMPORT_DEPTH` (`256`) and iterative DOM/text helpers across HTML and MJML importers, unwrap nested wrapper divs around tables in O(N) time, make `normalizeColumnWidths()` always sum to `100`, filter and prune unused web fonts, and align optional option properties with `exactOptionalPropertyTypes`.
  - `@mailquilt/templates`: keep zero runtime dependencies while supporting `rgb(r, g, b)` contrast calculations, sanitizing brand color/font/URL inputs, fixing dark-paper contrast switching for default white rows, deep-freezing `STARTER_EMAILS` and `SAVED_ROWS`, making `applyBrandToDocument<T extends BrandableDocument>()` directly accept `@mailquilt/core`'s `BlocksDocument`, cloning `verticals`, fixing `headers.ts` merge-tag link construction, and aligning optional fields with `exactOptionalPropertyTypes`.
  - `@mailquilt/ai`: align `buttonBorderRadius` (`0-100`) and `translateEmail` schemas (`href`, removing unsupported `links` and deprecated `title`), stop emitting buffered/synthetic events on aborted SSE streams and always cancel readers in `finally`, scan past non-JSON `{...}`/`{{tag}}` tokens when parsing LLM output, include row/column `backgroundImage.url`, `video.props.playThumbnail`, and quote-aware HTML Block `<img src>` in URL safety and image allowlists, guard `PROBLEM_CODE_MAP`/`BLOCK_TYPE_LABELS` with `Object.hasOwn`, and align all client/prompt optional properties with `exactOptionalPropertyTypes`.
  - `@mailquilt/mcp`: **Breaking (types):** make `BlocksDocumentSummary.kind: "blocks"` required (and always emit it in `summarizeDocument()`) and replace Node `Readable`/`Writable` parameter types on `McpServer.startStdio()` / `startMcpStdioServer()` with structural `McpInputStream`/`McpOutputStream` (so consumers pass `skipLibCheck: false` without `@types/node`); also emit `ok: true` consistently across all 9 tools, validate and normalize custom blocks inside raw `create_email` rows, skip unchanged commands and avoid rewriting disk when `apply_commands` makes zero changes, enforce atomic `overwrite: false` via hard-link/`wx` fallback, and populate `inputPath` on all `WorkspacePathError` throws.
  - `@mailquilt/cli`: harden `mailquilt dev` SSE writes/cleanup and close active connections promptly on `close()`, flush pending edits and cancel stale fetches via `openSeq`/`AbortController` in the dev client, emit `ok: true` in `mailquilt import --json`, and forward injected `io.stdin`/`io.stdout` from `mailquilt mcp` to `@mailquilt/mcp`.
  - `@mailquilt/editor`: update README exports, host properties, methods, renderer note, and `mq-error` microtask timing.
- ad79475: Refine editor motion craft, gesture physics, keyboard responsiveness, and reduced-motion accessibility:
  
  - Remove high-frequency and decorative motion: eliminate `.simple-quick-bar` entrance animation on block selection, decorative hover lifts on start-screen cards and collaborator avatars, paint-heavy `box-shadow` transition on the media search input, and dead `transform-origin` declarations.
  - Suppress entrance animations on keyboard-initiated surfaces (`Mod-j` AI bar, keyboard-opened Add picker, and keyboard-opened Color Picker) via `data-instant`.
  - Fix `prefers-reduced-motion: reduce` so switch knobs no longer slide 16px, tooltip fade duration (`--_mq-dur-tip`) collapses cleanly, export chevron rotation is motion-gated, and collaboration controls preserve color/opacity feedback instead of blanket `transition: none`.
  - Upgrade the custom Color Picker popover and desktop Check fix notes to origin-aware `scale(0.97)` + `opacity` entrances with RTL support and mid-transition-safe anchor math, and fix RTL `transform-origin` on tooltips, locale menus, and floating panels.
  - Improve phone bottom-sheet drag-to-close physics with a sliding 80ms velocity window and sample freshness check, interruptible WAAPI snap-back, and safe inline `translate` cleanup.
  - Tokenize remaining press transitions onto `--_mq-dur-press` / `--_mq-press-scale`, gate Shell message action hovers behind `(hover: hover) and (pointer: fine)`, delay media skeleton pulse by 250ms, and align floating refusal notice entrance with Shell notices.
- 1c3317e: Polish Media Library card and sidebar folder motion:
  
  - Remove per-frame `box-shadow` transition on `.media-tile` cards while keeping smooth border color and press scale feedback.
  - Remove press scaling on full-width sidebar folder rows and phone segmented folder strip items (`.media-folder-item`) to match other navigation rows and segmented controls, and transition `.media-folder-item .icon` opacity cleanly with label color on hover.
- 264674f: Replace Media Library's rounded folder filter pills with a desktop left folder sidebar (with embedded search, Hugeicons folder icons, flat active navigation states, and a full-width footer) and a recessed segmented folder strip on phones, while refining thumbnail tiles and the selection check badge.
- a98bbae: Add npm discovery keywords, author, funding, and package-specific documentation homepage links across all published packages.
- 4d81a4e: Unify CSS primitive styling across panels: match Email Direction segmented control height/radius to Inspector controls, scale Comments phone tabs and Collaboration/HTML Mode typography with theme tokens, standardize input borders and `:focus` rings (AI drawer, Save Row, Dynamic Inspector, Link form, Merge Tag fallback, Comments), and align Media Library phone sheet headers and loading skeletons with raised modal surfaces.
- 0ba8cfc: Unify column layout thumbnail fills across the Row Inspector, Add popover ("Empty Rows"), and empty-canvas "Start with a Row" cards by moving the tinted column fill and border into shared `row-thumbnail.ts` styles.
- 2b371d8: Update runtime dependencies before 1.0.0 (`prosemirror-transform` to `^1.13.0`, `htmlparser2` to `^12.0.0`, and `domhandler` to `^6.0.1`).
- Update lockfile-resolved CDN bundled dependency `valibot` from `1.5.0` to `1.6.0` in `dist/cdn/THIRD-PARTY-LICENSES.txt` (alongside removing `mjml-browser`, `cheerio`, and CodeMirror 6 from the CDN bundle).
- Updated dependencies [54cd765]
- Updated dependencies [311dccf]
- Updated dependencies [e4432d5]
- Updated dependencies [258b974]
- Updated dependencies [a7e9325]
- Updated dependencies [fad32cd]
- Updated dependencies [ef9f71f]
- Updated dependencies [b0ad522]
- Updated dependencies [a98bbae]
- Updated dependencies [b3fd28e]
- Updated dependencies [c19945d]
- Updated dependencies [8d4686c]
- Updated dependencies [c5c07e6]
- Updated dependencies [b91e0d7]
  - @mailquilt/core@1.0.0
  - @mailquilt/renderer@1.0.0

## 0.11.0

### Minor Changes

- 31d5e2b: Add opt-in real-time multiplayer presence, threaded review comments, `applyRemote()`, `setPresence()`, `mq-presence` / `onPresenceChange`, `ChangeMeta` in `subscribeOperations()`, and the `richTextPlugins` ProseMirror collaboration seam (supporting `y-prosemirror` with zero bundled CRDT dependency).

### Patch Changes

- Updated dependencies [fe4058f]
  - @mailquilt/core@0.11.0
  - @mailquilt/renderer@0.11.0

## 0.10.0

### Minor Changes

- 25f99f3: Add opt-in Full HTML Mode and multi-format Import UI to `@mailquilt/editor` and `@mailquilt/react`:
  
  - **Breaking (types):** `value`, `mq-change` (`MailQuiltChangeEvent`), and React `onChange` now accept and emit `EmailDocument` (`BlocksDocument | HtmlDocument`) instead of `BlocksDocument` alone. Narrow with `isBlocksDocument(doc)` or `isHtmlDocument(doc)` when reading Blocks-only fields like `doc.rows`.
  - **Opt-in Full HTML Mode (`allowHtmlMode`):** Default `false` (zero extra UI and zero CodeMirror bundle loaded when unset). When enabled, adds a lazy-loaded CodeMirror 6 HTML editor alongside a live sandboxed preview (`Desktop` / `Phone`, `Light` / `Darken` / `Invert`), resizable split seam, Gmail 102 KB byte gauge, anchored `HTML settings` popover/sheet, Check Studio support, and safe `Blocks ↔ HTML` switching with lossless `previousBlocks` revert or `importHtml` conversion.
  - **Opt-in Multi-Format Import (`importEmail`):** When passed to `<mail-quilt-shell>` or `<MailQuiltShell>`, replaces the JSON-only picker with a File/Paste import dialog supporting Mail Quilt JSON plus any format handled by `@mailquilt/importers` (`unlayer`, `beefree`, `mjml`, `html`), with auto-detection, format override, conversion warnings, and an `allowHtmlFallback` switch.
  - Localize all new HTML Mode and Import UI strings across all 8 built-in locales (`en`, `ar`, `de`, `es`, `fr`, `he`, `ja`, `pt-br`).

### Patch Changes

- Bundle lazy-loaded CodeMirror 6 packages (`@codemirror/autocomplete@6.20.4`, `@codemirror/commands@6.11.2`, `@codemirror/lang-css@6.3.1`, `@codemirror/lang-html@6.4.12`, `@codemirror/lang-javascript@6.2.5`, `@codemirror/language@6.13.1`, `@codemirror/state@6.7.6`, `@codemirror/view@6.44.3`, `@lezer/common@1.5.7`, `@lezer/css@1.3.9`, `@lezer/highlight@1.2.5`, `@lezer/html@1.3.14`, `@lezer/javascript@1.5.8`, `@lezer/lr@1.4.13`, `@marijn/find-cluster-break@1.0.4`, `style-mod@4.1.5`) in the CDN build's on-demand HTML Mode chunk.
- Updated dependencies [ba23347]
- Updated dependencies [f893f66]
  - @mailquilt/core@0.10.0
  - @mailquilt/renderer@0.10.0

## 0.9.0

### Minor Changes

- 75a56ea: Add Format `v6` Editor & React UI — Dynamic Emails, Governance & Global:
  
  - **Grouped Merge Tag Picker with Fallbacks:** Optional `group` headings and `fallback` values on `mergeTags` (with round-tripping in ProseMirror and HTML/text export).
  - **Conditions & Loops (Progressive Disclosure):** Floating Right Inspector `+`/`−` Condition and Repeat controls on Rows and Blocks, plus the flush 21px architectural selection tab (`plan = pro | order.items`) on active canvas items.
  - **Template Locking & Synced Rows:** Host props `canLock`, `canUnlock`, and `onSyncedRowChange`, a 3-way `Open | Design | All` Protection segmented control, lock refusal feedback, and single-row `Update all` / `Detach copy` Synced Row actions.
  - **RTL & Translations:** `LTR | RTL` Email direction control in Style, RTL paper canvas (`dir="rtl"` while `.ui` chrome stays LTR), Host `availableLocales` topbar Locale switcher dropdown + quiet translation context strip, and built-in Arabic (`@mailquilt/editor/locales/ar`) and Hebrew (`@mailquilt/editor/locales/he`) UI locales.
  - **Check Studio Persona Switcher & ESP Syntax:** Host `personas` and `mergeTagSyntax` props add an inline Persona dropdown pill, evaluation summary strip, and HTML ESP syntax switcher (`Handlebars | Liquid | Jinja | Mailchimp`) while preserving zero extra chrome when omitted.

### Patch Changes

- 39ef40d: Bump `postcss-selector-parser` to `^7.2.1`.
- Updated dependencies [92414f8]
- Updated dependencies [3ce3b4c]
- Updated dependencies [6ed306b]
  - @mailquilt/core@0.9.0
  - @mailquilt/renderer@0.9.0

## 0.8.0

### Minor Changes

- 95b43d6: Add Check Studio UI and Dark-Mode Simulator (`Light | Darken | Invert`) to Check Mode, plus host props `brand`, `checkLinks`, `checkRules`, and `compatibility` with 1-click undoable Brand/Custom fixes, collapsible Can I email Client notes, and on-demand async broken-link checking with `AbortController` cancellation.
- 4edab7b: Ship built-in UI translations at `@mailquilt/editor/locales` (`en`, `es`, `fr`, `de`, `pt-BR`, `ja`) with tree-shakable per-locale subpath exports (`@mailquilt/editor/locales/fr`, etc.), `getLocale()` BCP 47 lookup, CLDR plural overrides, and zero custom-element side effects for SSR/Node.

### Patch Changes

- Updated dependencies [169a517]
  - @mailquilt/renderer@0.8.0
  - @mailquilt/core@0.8.0

## 0.7.0

### Minor Changes

- cbc97a4: Add 1-file declarative Custom Blocks API (`defineCustomBlock`), built-in `countdownBlock`, HTML Block (`html`), Table Block (`table`), and Custom Block (`custom`) across Format v5, `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/mcp`, `@mailquilt/ai`, and compile-safe `@mailquilt/editor` support.
- 09f2706: Add Format `v5` Editor and React UI following Direction A (Paper-Native Direct Authoring):
  
  - **Host API:** Add `customBlocks` and `allowHtmlBlock` (default `false`) across `<mail-quilt>`, `<mail-quilt-shell>`, `MailQuilt`, and `MailQuiltShell` (Vue and Svelte template types automatically inherit them from `element-props.ts`), and export `defineCustomBlock`, `countdownBlock`, `BUILTIN_CUSTOM_BLOCKS`, and v5 TypeScript types.
  - **Table Block:** Direct inline cell editing with keyboard activation (`Enter` on a selected Table Block, `Tab`/`Shift+Tab`/`Enter`/`Escape` across cells), desktop `+ Row` / `+` edge pills, keyboard-navigable `⋯` overflow menu targeting the active or last-focused row/column, and Inspector Structure & Appearance controls.
  - **HTML Block:** Opt-in `allowHtmlBlock` gate with Shadow-DOM-isolated sanitized live preview (`<mq-isolated-html>`) blocking link navigation, inline `Preview | Code` toggle, accurate sanitization removal count pill, disabled read-only notice, and phone modal sheet.
  - **Custom Blocks & Built-in Countdown:** First-class Add panel, `/` slash menu, and drag-and-drop tiles, self-contained live-ticking `<mq-countdown-preview>` (Boxed, Minimal, Pill, Expired, dynamic image URL), isolated custom previews with distinct unregistered/empty/error states, and auto-generated Inspector supporting all 10 `PublicSettingsField` types.
  - **Row & Column Background Images:** Compact Inspector 40×40 thumbnail strip with broken-image fallback, `Cover | Contain | Auto` sizing, 3×3 focal point grid (`radiogroup` with arrow/`Home`/`End` navigation and coalesced undo), Repeat dropdown, and live canvas rendering.
  - **Expanded Phone Overrides & `reverseOnPhone`:** Phone-specific `Align` (including Image `Align`), Spacer `Height`, Video & Table `Font size`, and Row `Reverse columns on phone` toggle and canvas stacking.
  - **Check Mode Editable Plain Text:** `Auto | Custom` switch beside `Copy text`, editable plain-text textarea with character count, blur-grouped undo, and 1-step `Reset to auto`, sample-values read-only guard, and `Fix` routing for `plainText` merge-tag issues.

### Patch Changes

- Updated dependencies [5ca3fd2]
- Updated dependencies [fc20cf5]
- Updated dependencies [cbc97a4]
  - @mailquilt/renderer@0.7.0
  - @mailquilt/core@0.7.0

## 0.6.0

### Minor Changes

- 2024c2a: Add built-in Media Library picker modal (`media` provider) and `pickImage` host override across `<mail-quilt>`, `<mail-quilt-shell>`, and `@mailquilt/react`.
- 162f0e3: Add optional `onSaveRow` property on `<mail-quilt>`, `<mail-quilt-shell>`, `MailQuilt`, and `MailQuiltShell` so users can save any Row from the Row Inspector or the Rows list back to the host app's Saved Rows library.
- 0098777: Add opt-in `ai` property (`EditorAiClient`) supporting Visual AI Command Diffs on the canvas, a floating bottom AI command bar (drafting empty emails, iterative edits, and matching brand styles), inline text Rewrite in the format bar, and 1-click Auto-fix for fixable Check Problems. Zero UI or runtime dependency on `@mailquilt/ai` when `ai` is unset.

### Patch Changes

- @mailquilt/core@0.6.0
  - @mailquilt/renderer@0.6.0

## 0.5.0

### Minor Changes

- 20db0f7: Add programmatic editor methods (`apply()`, `select()`, `getSelection()`, `subscribeOperations()`) and `SelectionTarget` on `<mail-quilt>`, `<mail-quilt-shell>`, React refs, and Vue/Svelte types, and upgrade `TextBlockView` to synchronize mounted ProseMirror views with external rich-text Operations without dropping focus or breaking undo history.
- 61395bd: Add Simple writing mode (`preset="simple" | "studio"`, `MailQuiltPreset`) across `<mail-quilt>`, `<mail-quilt-shell>`, `@mailquilt/react`, and Vue/Svelte types, featuring a distraction-free Quiet Sheet canvas, inline `/` slash command block insertion inside ProseMirror Text Blocks, a floating contextual quick bar for non-text Blocks, an on-demand Right Inspector toggle, and a `Simple | Studio` switcher.

### Patch Changes

- @mailquilt/core@0.5.0
  - @mailquilt/renderer@0.5.0

## 0.4.1

### Patch Changes

- d427bd7: Fix Studio v2 layout, Check mode, and host-app DX issues from the full UI/UX/DX audit:
  
  - **Symmetric gaps and locked canvas across Modes:** Matched the left rail's outer `12px` margin to the right sidebar, unified Edit, Style, and Check right panel widths to `300px` (`312px` dock), and kept the email's X/Y position locked when switching Edit ↔ Style.
  - **Check mode tabs and narrow-width preview switcher:** Restored distinct active-tab contrast on `Inbox / Plain text / HTML`, aligned the bar with the preview edge, and added a compact `Desktop / Phone` toggle below side-by-side width (with automatic phone scaling at `640–659px`) instead of stacking Desktop and Phone previews vertically.
  - **Right Inspector and empty-column picker polish:** Fixed `Show on` horizontal overflow with single-line labels, grouped Row `Column 1..4` chips cleanly inside the Columns section with top spacing, hid redundant primary section legends, converted the empty-column `+` block picker into a floating `288px` popover (with click-to-toggle) so multi-column Rows never stretch, and added close/reopen + Escape keyboard focus handling for the floating Style panel on narrow desktop.
  - **Sticky scroll safety & Host-App DX:** Added `--mq-sticky-top` CSS custom property (overridden to `0px` inside `<mail-quilt-shell>` and applied across sticky chrome and scroll margins), fixed undefined `.sr-only` classes and `--mq-color-danger-soft`, refined left-rail Add (`+`) and Menu icons, omitted the empty bottom rail capsule when `blocks=[]`, removed ~47 KB of dead legacy Selection bar code, and added `children` forwarding on React's `MailQuilt` wrapper for `header-start`/`header-end` slots.
  - **Motion & interaction polish:** Unified transitions onto `--_mq-ease-out` and `--_mq-ease-drawer` (`cubic-bezier(0.32, 0.72, 0, 1)`), added velocity-based flick dismissal (`> 0.11 px/ms`), multi-touch safety, and smooth WAAPI snap-back on phone sheets, anchored Style popover `transform-origin` to each trigger (including flipped-above placement), added cohesive entrances for floating Style and Rows drawers, added tactile press feedback on the phone Inspector pill and starter cards, removed paint-heavy `box-shadow` transitions on `.add-tile`, snappier `650ms` loading spinners, and gated remaining `:hover` rules behind `@media (hover: hover) and (pointer: fine)`.
  - **Independent light/dark UI/UX audit pass:** Replaced wrapping Inspector breadcrumbs with a two-tier ancestor trail and bold title (zero dangling `/`, `>= 24px` targets), added recessed contrast tracks for Padding quick ticks and expanded Border style chips, fixed Video Play button radio-card flexbox layout, reset Inspector scroll position on selection changes, unified inline Inspector control alignment and typographic hierarchy, stacked Menu link items for readable URL editing, anchored Check tabs across `Inbox / Plain text / HTML`, fixed Style Font popover top-bar clipping inside `<mail-quilt-shell>`, suppressed competing Edit outlines in Style mode, made floating Rows/Add/Inspector drawers sticky while scrolling tall emails, balanced 3-column Blocks and Row layout grids, improved dark-mode WCAG contrast across swatches, active segment icons, row thumbnails, and the Check phone bezel, and removed the duplicate Phone Inspector `"Email"` header and touch `/` shortcut badge.
- @mailquilt/core@0.4.1
  - @mailquilt/renderer@0.4.1

## 0.4.0

### Minor Changes

- e192c9d: Breaking: a Block is added where the person is working, and the side panel is gone. Resting the mouse on the edge between two Blocks shows a line with a +, which opens a picker there, with a search, that adds below the Block above. An empty Column has one button, "Add a Block, or drop one here", that opens the picker in the Column. The Add panel, opened by Add at the end of the Selection bar with nothing selected, or by `/` from a Block or the bar, has every Block type and the empty Rows' layouts, with a search, to add after what's selected or to drag onto the email. It docks before the email where there's room, and otherwise opens over the workspace's edge. A new Block is selected and announced with its type and where it is.
  
  What changes for a host:
  
  - The side panel and its Content and Rows tabs are gone, and with them the editor's 320px on the right. For the usual 600px email, the Add panel docks from 968px, and More docks beside the email from 1052px with the Rows list collapsed, 1232px with it expanded, or 1288px with the Add panel docked (where it needed 1320px with the side panel).
  - `/` is the editor's on a Block, in the Selection bar outside its fields, on an empty Column's button and in the toolbar below the email, so it no longer reaches your page from there. In text and fields it's still typed.
  - A test of your own that clicked the Content or Rows tab, a tile named "Add Text Block" in the side panel, or an empty Column's "Add Text Block here", now opens the Add panel with Add or `/`, or presses the empty Column's button, named "Add a Block, or drop one here, in Row 1, Column 2", and picks "Add Text Block" in the picker.
  - No theme token is added or changed. The Add panel and the picker use the side panel's tokens.
- a240d3c: Breaking: every Block has a Box: optional `paddingTop`, `paddingRight`, `paddingBottom` and `paddingLeft`, `boxBackgroundColor`, `borderWidth`, `borderStyle` and `borderColor`, and `borderRadius`, which on a Button shapes the Button itself, over Email style's button corners. A Column's `props` take `backgroundColor`, the four paddings, `verticalAlign` and a border, set by the new `updateColumnProps` Command, which records a `setProps` Operation with the Column's `columnId`. `insertRow` takes each new Column's `props`. All are part of format version 4.
  
  The renderer writes each of them into the exported HTML, and `checkEmail` reads a Block's and a Column's background for text contrast. Outlook on Windows draws corners square.
  
  In the editor, More has a Block's Box, and a Column is selected from the Selection bar chip's menu, which now names it between the Row and the email, or by a press on the Column's own space. Its bar has its background, padding, alignment and border.
- 784a947: Breaking: the Preview dialog is gone, and the Check Mode takes its place. Check shows the exported email in an inbox, at the email's width and in a phone's frame at 375px, with a line for it as an inbox lists it: the host's `sender` and `subject`, then the preheader, or the email's first words without one. Beside it, "Before you export" lists the email's Problems, from `checkEmail`, each with what's wrong and why it matters, and then what passed. Each Problem but an email too large for Gmail has a fix button, which opens Edit with that part selected and focus in the field that fixes it, or for a list field, such as a Social Block's links, in its first item. With no unsubscribe link there's no field, so its button selects the last Row, where an email's footer is. With a Merge Tag that has a `sample`, "Show sample values" fills the tags with their samples. After a check, the Check tab shows how many Problems there are, and the count is announced. Problems never stop an export.
  
  What changes for a host:
  
  - The Preview dialog, and the Escape that closed it, are gone. A test of your own that clicked "Preview" now chooses the Check tab. Check's email is in sandboxed iframes titled "The email on a desktop" and "The email on a phone".
  - The floating toolbar's button below the email is "Check the email", with a tick, and opens Check.
  - MJML loads the first time someone opens Check or exports. Check's email still needs `'unsafe-inline'` in `style-src`, as the Preview did.
  - Theme tokens: `--mq-color-backdrop` is removed. `--mq-color-warning` (`#c2410c`, dark `#ff9b5e`), for the Problems' icons and the Check tab's count, `--mq-color-on-warning` (`#ffffff`, dark `#101113`), for the count's number, and `--mq-color-success` (`#15803d`, dark `#4ade80`), for the ticks of what passed and the "Ready to export" mark, are added.
  - New properties on `<mail-quilt>` and `<mail-quilt-shell>`, and props on `MailQuilt` and `MailQuiltShell`: `sender` and `subject`, for Check's inbox. A Merge Tag in `mergeTags` can have a `sample`, which Check shows in its place, and `unsubscribe: true`, which marks the unsubscribe link Check looks for. The Shell and both React components pass them to the editor.
  - The renderer's `checkEmail` takes an `html` option, the email's HTML if it's rendered already, which it measures instead of rendering the email again. A contrast Problem has `contrast`, with the `color` and `background` as `#rrggbb`, the `ratio` and the `required` ratio, and a `vague-link-text` Problem has `linkText`, what the link says. The new `Contrast` type describes the first.
- a1f6ca8: Show a custom fourth radio tile in Style's Button corners when a non-preset radius is saved, and show visible dismissible refusal notices for refused pastes, rejected non-image file drops, and failed Check copies.
- e2f365b: Breaking: the editor has a built-in dark theme. Turn it on with `theme`: `light`, the default, `dark`, or `auto`, which follows the person's system. It's an attribute and a property of `<mail-quilt>` and `<mail-quilt-shell>`, which passes it to the editor inside, and a prop of both React components, and the Vue and Svelte types know it. `MailQuiltTheme`, from both packages, is the type of its value. A theme token you set on the element still wins over either theme, so give the dark theme its own accent with `mail-quilt[theme="dark"] { … }`. The email keeps its own colors. Without `theme`, nothing changes. If you set every color token for a dark theme yourself, that still works, and `theme="dark"` can replace it. The theme tokens page lists each token's dark value.
  
  What changes for a host:
  
  - Without `theme`, the editor looks as before, and reading or setting its other properties, React props and `Partial<MailQuilt>` type-check as before.
  - `MailQuilt` and `MailQuiltShell` now have a `theme` property. A subclass that declares its own `theme` of another type no longer compiles (TS2416). Rename that member.
  - Vue's templates now check `theme` on both elements, so a value other than `light`, `dark` or `auto` there is a type error.
  - A page that already put `theme="dark"` or `theme="auto"` on either element for its own use now gets the dark theme too. Its own tokens on the element still win.
- 6dc183d: Breaking: an Image takes an optional `decorative`, part of format version 4. A decorative Image can have neither `alt` nor `href`, so marking an Image that has either is refused with `invalidProps`, as is adding either to a decorative one. It exports with `alt=""`, so screen readers skip it, and `checkEmail` doesn't report it as `image-without-alt`.
  
  In the editor, an Image with an image has a Decorative switch in the Selection bar. While it's on, "Screen readers skip it." takes the alt text field's place, and the Link button is off, with why in its tooltip. Turned on while the Image has alt text or a link, it says to remove them first, and takes effect once they're gone. Check's passed list says "Every Image and thumbnail has alt text or is decorative".
- 2a6cd58: Breaking: the editor works on phones. Below 640 pixels wide, such as on a phone or at 400% zoom, it's laid out for one instead of showing a notice: the email takes the width, in the Phone view until someone picks Desktop, and the Selection bar is docked at the bottom. The Add panel, More, the Selection bar's popovers, Style's popovers and the link field open as sheets from the bottom of the window, as modal dialogs that keep focus until Done, Escape or a press on the dimmed email closes them. The top bar keeps Undo and the Modes, and its ⋯ menu has Redo, the view, the Rows list, with buttons to move each Row, and in the Shell, its name and status, how what's not on this device shows, Export and Import. Style's panel and Check's Problems are at the bottom, under the email. So the editor now meets WCAG 2.2 AA, 1.4.10 Reflow included.
  
  What changes for a host:
  
  - Below 640 pixels, the editor is at least 600 pixels tall, as on a laptop, where it was only as tall as its top bar and the notice. Give it a height that fits the window, or let your page scroll with no scrolling box of its own around it, so the Selection bar at its bottom stays in sight.
  - A sheet opens over your whole page, as any modal dialog does, and your page is inert while it's open.
  - Two theme tokens are new: `--mq-color-scrim`, what dims the page behind a sheet, and `--mq-radius-large`, the corners of the sheets and the Selection bar on a phone.
- 71bb21c: Breaking, for the `HostAppProperties` type and element subclasses: every word the editor and the Shell show or read out to a screen reader can be replaced through the new `strings` property, by ID, such as to translate the editor. `STRINGS`, from `@mailquilt/editor` and from `@mailquilt/editor/strings`, which defines no elements, lists every ID with its English, which stays for any you leave out. What varies, such as a Row's number, is a placeholder such as `{row}`. `language` sets the language the editor marks its words with. The Shell and both React components pass `strings` on, and the `MailQuiltStrings` and `StringId` types describe it. A refused paste now says why in the editor's own words, such as "Can't paste. It was copied from a newer version of the editor.", rather than in core's English reason.
  
  What changes for a host:
  
  - `<mail-quilt>` and `<mail-quilt-shell>` gain the `strings` property, and `MailQuilt` and `MailQuiltShell` gain the `strings` prop. A `MailQuilt` or `MailQuiltShell` subclass that declares its own `strings` of another type no longer compiles (TS2416); rename that member.
  - The exported `HostAppProperties` type gains `strings`. Code that uses it as usual keeps compiling: `MailQuiltProps` and `MailQuiltShellProps` objects, setting properties on the element, and `implements HostAppProperties`. Code that needs every property stops compiling until it adds `strings`, such as `Required<HostAppProperties>` or a `{ [Name in keyof HostAppProperties]-?: … }` list.
  - `STRINGS`, `StringId`, and `MailQuiltStrings` are new in `0.4.0`. A partial translation typed `MailQuiltStrings`, or a full one spread from `STRINGS`, stays compatible as releases add string IDs; once `0.4.0` ships, adding new IDs breaks an exhaustive `Record<StringId, string>` written out ID by ID.
- b38ba82: Breaking: the saved format is version 4, with an optional Email style in the email's settings. `settings.style` sets the look every Block uses unless it sets its own: the email's color behind its Rows, the text, link and button colors, a heading font, the sizes of Heading 1 to 3 and body text, and button corners. A Block's own value wins, then Email style, then the built-in look. The new `updateEmailStyle` Command sets and clears its fields, and the `EmailStyle` type describes it. The renderer writes it into the exported HTML. An email saved with version 3 loads unchanged and exports exactly as before. An email saved with version 4 can't be opened by an older package, such as a render worker still on `0.3`.
- 7b3a867: Breaking: `@mailquilt/editor/vue`, `@mailquilt/editor/svelte`, and `@mailquilt/react` (`EditorProps.value`) type `value` as `BlocksDocument | null | undefined` so passing `null` to empty the editor type-checks under strict TypeScript. Optional fields on `HostAppProperties["mergeTags"]` items, `MailQuiltStrings` values, `EditorProps`, `ElementAttributes.inert`, and `MailQuiltShellProps` (`actions`, `heading`, `saveKey`) now include `| undefined` to align with `exactOptionalPropertyTypes`.
  
  - Shares the Vue and Svelte template property definitions from one helper and exposes `HOST_APP_PROPERTIES` from a side-effect-free `@mailquilt/editor/internal` entry point so `@mailquilt/react` reuses the single list without pulling the editor into server renders.
  - Avoids unnecessary Lit updates on `<mail-quilt-shell>` when inline Host app arrays, objects, or callbacks are passed on every render, and skips unchanged Host app property writes in `@mailquilt/react`.
  - Stringifies boolean `aria-*` props in `@mailquilt/react` so React 18 and 19 emit `"true"` and `"false"` consistently on client and server, guards `setLoaded(true)` after unmount, and passes an initial `createEmail()` value in the `MailQuiltShell` README example.
- 9ab089c: The editor's link fields fill in the scheme: an address typed without one, such as `example.com/shop`, is saved with `https://`, and an email address with `mailto:`. As it's typed, the field shows the link that will be saved under it, such as "Links to https://example.com/shop". This covers the link field in text and every setting that holds a link: a Button's, an Image's and a Video's link, and a Menu's and a Social Block's URLs. Core's rule for links is unchanged, so a document set through `value` or an Operation still needs the scheme written out. On a phone, a Selection bar field's error, the link it will save and its Merge Tags show above the bar, where its scrolling no longer cuts them off. A refused link now says "That isn't a web address. Try one like example.com/shop, an email address, or a Merge Tag such as {{cta_url}}."
- 2a29572: The Menu Block, part of format version 4: a row of links, each a `label` and a `url` checked as any link is, with `align`, `color`, `fontSize` and `gap`, the space between links. Its font size can have a Phone value. A link without a label or a URL is kept, faded on the canvas, and left out of the export, plain text and copies, and a Menu with no link that has both is left out, as an Image without a `src` is.
  
  The renderer writes the links in one line that wraps, with half the gap on either side of each, so every line ends at the same place whatever the alignment, and in Outlook on Windows as a table's cells, as MJML's navbar does. `renderText` writes each link as its label and URL. `checkEmail` reports a Menu's links whose color has too little contrast as `low-link-contrast`, a link that says only something like "Learn more" as `vague-link-text` on `links`, and counts a Menu's link to the unsubscribe Merge Tag. A link the email leaves out, without a label or a URL, counts for neither, and its Merge Tags aren't checked against `mergeTags`. A long label with no spaces breaks onto the next line, as on the canvas.
  
  In the editor, a Menu's Selection bar has its Links, alignment, text color, font size and the space between links. Its links are a list in the Links popover, each a line of its label, its URL, and Move up, Move down and Remove, with Add link after them. A new Menu shows "Add the links this menu shows" on the Canvas, and the bar's Add link adds the first link with focus in its label. In Style, the text color, body size and body font reach Menus, and a Menu's own color or size is one it keeps. Check's fix for a Menu link that says too little puts focus in that link's label.
  
  Breaking: `BlockType` and `Block` gain `menu`, so an exhaustive `switch` (with a `never` check) over every type no longer compiles until it handles it.
- b815bbb: Breaking: `<mail-quilt>` has a top bar above the email, with Undo and Redo, the three Modes, Edit, Style and Check, and Desktop and Phone views. Edit is the editor as before. A person moves between the Modes by pointer, or from the keyboard as one Tab stop with the arrow keys, and Style and Check are off while the email is empty. Phone shows the email at a phone's width. Undo and Redo have left the toolbar below the email. The top bar is the `top-bar` part, and the editor stays at least 600px tall with it.
  
  In `<mail-quilt-shell>`, the email's name, whether it's saved, and Export and Import are in the same top bar, and the message bar is below it, so the page has one header. Export is one button with a menu of the HTML file and the JSON file, off while the email is empty, and Import JSON is in a More menu. With `save-key`, the bar says "Saved", or "Not saved" when the browser can't save, and that message has an Export JSON button.
  
  What changes for a host:
  
  - `mail-quilt-shell::part(header)` still styles the bar, which is now the editor's. `import-json`, `export-json` and `export-html` are the menus' items, and the Export button is the new `export` part. `status` is the save status.
  - A test of your own that clicks the Shell's Export HTML, Export JSON or Import JSON button now opens Export or More first, then picks HTML file, JSON file or Import JSON….
  - The Shell is as tall as the editor, 600px at least, where its header used to add 48px.
- bd2b9b0: A Row's padding in the Selection bar is one field while every side is the same, with "Same on every side" on. Turning it off, or setting a side on its own, shows a field for each side, even while the sides are the same, until it's turned on again or the editor reloads. Turning it on gives every side the top's value, as one step for undo.
- 8034a69: Breaking: on a phone, the Selection bar fits without scrolling. A Block's bar keeps its main setting and its color, a Row's its layout, as a Columns button that opens the layouts, and its padding, and a Column's its background. More has the rest, starting with Move up, Move down, Duplicate and Delete. With nothing selected, an Email chip opens the email's own settings. The chip's menu is a sheet titled "Select" that starts at what's selected, and Style shows one of its sections at a time, Colors, Text or Button corners.
- 5bcc5ba: Breaking, for element subclasses: an email's plain text, to send beside its HTML for email apps that show only text. The renderer's new `renderText(email)` returns it at once, as it needs no MJML, and `<mail-quilt>` and `<mail-quilt-shell>` get `exportText()`. Each Block is a paragraph: a Heading in capitals, a Text Block's lines and Lists, a link as its text with its URL after it, a Button as its label and URL, an Image as its alt text, and a Social Block's links. Merge Tags stay as written, so the sending service fills them in.
  
  Check gets three tabs above the email: Inbox, as before, Plain text, and HTML, which shows the export a tag to a line with its size. Both are read-only, with Copy text and Copy HTML, which copy them as exported, with their Merge Tags, and a copy is announced, or that it couldn't be made. Show sample values works in Plain text too, for reading only.
  
  What changes for a host:
  
  - New `exportText()` method on `<mail-quilt>` and `<mail-quilt-shell>`, and `renderText` from `@mailquilt/renderer`. Nothing is removed or renamed. A `MailQuilt` or `MailQuiltShell` subclass that declares its own `exportText` of another type no longer compiles (TS2416); rename that member.
  - No theme token is added or changed. The HTML's tag names use `--mq-color-accent-strong` and its attribute values `--mq-color-success`.
  - Copying fires the browser's copy event on the page, as More's Copy does, with the text as `text/plain`.
- be8bc42: Breaking: the Rows list sits before the email in Edit. It shows each Row as a small picture, or collapsed, as its number. A click or Enter selects a Row, scrolls the email to it and shows its settings in the Selection bar. Dragging a Row's picture moves it, and so do Alt+↑ and Alt+↓. Each move is one step for undo, and it's announced. The list's + adds an empty Row with the layout picked, below the current Row. An email with no Rows says "Start with a Row" on the email, with the layouts.
  
  What changes for a host:
  
  - The list takes room at the editor's start: 232px expanded, 52px collapsed. Until the person expands or collapses it, it's expanded where the editor is at least the email's width plus 632px, 1232px for the usual 600px email, and collapsed below. More docks from 1232px with the list expanded, 1052px with it collapsed, or 1288px with the Add panel docked, which takes the list's place.
  - The list comes before the email for Tab: its collapse button, its Rows as one stop, then its +. A test of your own that tabbed from the top bar straight to a Block now passes these three first.
  - The list's current Row has `aria-current="true"`, as the selected Block or Row does on the email, and the expanded list has a level-2 heading, "Rows". A test that found `[aria-current="true"]` or a level-2 heading anywhere in the editor now finds two. Look inside the email, or use the Shell's `heading` part.
  - `/` on the list's Rows opens the Add panel, so it no longer reaches your page from there.
  - No theme token is added or changed.
- 596bd67: Breaking: Saved Rows. `<mail-quilt>` and `<mail-quilt-shell>` take `savedRows`, and both React components a `savedRows` prop: a list of `{ name, row, version }`, such as your footer. Adding a Row offers them after the empty layouts, in the Rows list's +, the Add panel and the phone's Add sheet, each as a card with a picture of its top and its name. Picking one adds a copy, with new IDs, where an empty Row would go, in one undo step, with one `mq-change`, selects it and says "Footer added, position 2 of 3." In the Add panel, one can also be dragged onto the email, between two Rows, and the search finds one by its name.
  
  What changes for a host:
  
  - Each `row` is checked as a paste is, and brought up to date from its `version`. One the editor can't take, with no `version`, or with no `name`, isn't offered, and the console says why.
  - A Saved Row whose Column widths aren't a layout's gets even Columns, as a pasted Row does.
  - `SavedRow`, from `@mailquilt/editor` and `@mailquilt/react`, is the type of each, and `HostAppProperties` gains `savedRows`. An object typed `HostAppProperties` still compiles.
  - The Rows list's + opens its popover level with the +, moved up as far as it needs to fit, and it scrolls where the window is too short. On the collapsed list it used to open upwards from the +.
  - No theme token is added or changed.
- 568a4c4: Breaking: one Selection bar above the email holds what's selected, in place of the selected Block's toolbar, each Row's toolbar and the side panel's Settings tab. It shows a Block's or a Row's main settings and its Move, Duplicate and Delete buttons, or with nothing selected the email's preheader, language and width. Its chip says what's selected and where, such as "Row 3 / Button", and its menu selects the Block's Row, or the email. A setting of several fields, such as a Row's padding or a color, opens a popover from its button, and More opens the rest: the settings the bar doesn't show, then Copy, Cut, Paste below, the moves into another Column and Select Row. More docks beside the email where there's room, and otherwise opens over it. The format bar stays beside the text being edited.
  
  The bar is one stop for Tab, reached from the selected Block after its text, and the arrow keys go along its controls. The keys for moving, duplicating, deleting, copying, cutting and pasting are the same as before, and do the same. With a Row selected, they work in the bar, where a Row's toolbar had them, and a Row is selected by its tag, or from the keyboard by the chip's menu, or for a Row of empty Columns, by focus on one of its Columns.
  
  What changes for a host:
  
  - A test of your own that clicked a Block's or a Row's toolbar, or the Settings tab, now selects the Block or Row and uses the Selection bar, named "Button settings", "Row 2 settings" or "Email settings". The bar's More button is "More settings and actions", apart from the Shell's own More.
  - No theme token is added or changed. The bar and More use the side panel's tokens.
- 3dd65b3: Breaking, for the `HostAppProperties` type only: send a test from Check. A host passes `sendTest`, a function that gets `{ html, text, subject }`, the email as `exportHtml()` and `exportText()` give it and the host's `subject`, and sends it through its own sending service to whoever it chooses. Check then has a Send a test button in "Before you export", off until the email is checked. While the test sends it says "Sending…". Once the promise resolves, Check shows and announces "Test sent.". When it rejects with an `Error`, Check shows and announces its message, or "The test wasn't sent. Try again." when it has none, as an upload failure does.
  
  What changes for a host:
  
  - A new optional property `sendTest` on `<mail-quilt>` and `<mail-quilt-shell>`, and prop on `MailQuilt` and `MailQuiltShell`. The Shell and both React components pass it to the editor. Without it, there's no button. Nothing is removed or renamed.
  - The exported `HostAppProperties` type gains `sendTest`. Code that uses it as usual keeps compiling: `MailQuiltProps` objects, setting properties on the element, and `implements HostAppProperties`. Code that needs every property stops compiling until it adds `sendTest`, such as `Required<HostAppProperties>` or a `{ [Name in keyof HostAppProperties]-?: … }` list.
  - No theme token is added or changed.
- f9ded64: A Block or Row shows on all devices, desktop only or phones only, in its optional `showOn` prop, `"desktop"` or `"phone"`. A Block, Row or Column's optional `phone` prop holds Phone values: padding for each, a font size for Text, Heading, Button and Menu, and an Image's width. Any other key in `phone` is refused. Both are part of format version 4.
  
  The renderer writes both as rules in the email's phone media query, under 480px. What only phones show is hidden in the HTML and left out of Outlook on Windows.
  
  In the editor, More has Show on for a Block or Row. In the Phone view, the Canvas draws Phone values and stacks Columns as a phone does, and a font size, padding or Image width changes its Phone value, marked in its field with a way back to the desktop value. What isn't on the device being viewed folds to a strip, and the Shell's More menu can fade or hide it instead.
  
  Breaking: a Row's `hideOnPhone` is gone from format version 4. An email saved by 0.3.0 still opens and exports the same HTML: `hideOnPhone: true` loads as `showOn: "desktop"`, and `false` as neither. Code that writes `hideOnPhone` into a version 4 email has it refused, so write `showOn: "desktop"` instead.
  
  Two theme tokens are added, `--mq-color-stand-in` and `--mq-color-on-stand-in`, the colors of the strip in place of what isn't on the device being viewed. Both are the same in the light and dark themes, as the strip sits on the email.
  
  The Shell's More menu now always shows, as it holds Not on this device, so `actions=""` shows More alone. With `save-key`, the Shell keeps that choice in `localStorage` under `mail-quilt:not-on-device`. Without one, it stores nothing.
- d2c54f9: Breaking: Starter emails. `<mail-quilt>` and `<mail-quilt-shell>` take `starterEmails`, and both React components a `starterEmails` prop: a list of `{ name, description, email }`. While the email has no Rows and the person hasn't started it, a start screen in Edit offers Blank and then each one as a card with a picture of its top. Picking one makes the email a copy of it, settings and Rows with new IDs, in one undo step, with one `mq-change`, and says "Started from" its name. Blank shows the empty email, with focus on its first layout. Once the email has had a Row, or Blank is picked, the start screen doesn't come back until a new `value` is set.
  
  What changes for a host:
  
  - Each `email` is checked as `value` is, and brought up to date from an older version. One the editor can't open, or with no `name`, isn't offered, and the console says why.
  - A Starter email's Row whose Column widths aren't a layout's gets even Columns, as a pasted Row does.
  - `createEmail()` gives an email with one Row, so the start screen needs one with `rows: []`.
  - `StarterEmail`, from `@mailquilt/editor` and `@mailquilt/react`, is the type of each, and `HostAppProperties` gains `starterEmails`.
  - No theme token is added or changed.
- 6e7db51: Launch the Studio v2 editor interface and Host-App DX controls:
  
  - **Unified Right Inspector & inline controls:** Replaces the split desktop Selection bar + hidden More panel with a single docked Right Inspector (sticky toggle pill on narrow desktop, modal sheet on phones) featuring clickable breadcrumbs, Column quick-links, architectural inline Padding schematic, progressive inline Border, inline Video Play radio group, and SVG corner presets.
  - **Floating icon-only left rail & outer-margin chrome:** Compact `44px` left rail for Rows, Add, and direct draggable blocks; outer-margin Block/Row tag, drag grip, and quick-action capsule.
  - **1-line `--mq-accent` theming:** Setting `--mq-accent` automatically derives the accent palette in both light and dark themes while honoring all existing `--mq-*` tokens.
  - **Host-App DX props & Shell slots:** Adds `blocks`, `modes`, and `chrome="floating" | "docked"` on `<mail-quilt>`, `<mail-quilt-shell>`, and React wrappers (`MailQuilt`, `MailQuiltShell`), plus `slot="header-start"` and `slot="header-end"` (visible in the desktop top bar and phone menu).
  - **Breaking (public TypeScript types only):** Adds optional `blocks` and `modes` fields to the shipped `HostAppProperties` type in `@mailquilt/editor`, and adds optional `chrome` (`MailQuiltProps`, `MailQuiltShellProps`) and `children` (`MailQuiltShellProps`) props to the shipped React wrapper prop types in `@mailquilt/react`. Existing runtime applications and optional-prop consumers require no changes, but custom TypeScript implementations that exhaustively implement `HostAppProperties` or mirror these prop interfaces may need to account for the new optional fields.
- 7338641: Breaking: the Style Mode sets the email's Email style. Beside the email, its panel has the page and email colors, the text, Button and link colors, the Headings and body fonts, the sizes of Heading 1 to 3 and body text, and Button corners. The email changes as each is set, each change is one step for undo, and each Email style value can be cleared back to the built-in look. Hovering or focusing a setting marks on the email what it changes, and what keeps its own value. A Block selected there says each value it keeps as its own, with a button to make it match the rest and one to give every Block like it the same value. The Canvas now draws the Email style as the export does.
  
  What changes for a host:
  
  - The email's background and font have left the Selection bar's More, with nothing selected, for Style's Page and Body. With nothing selected the bar has no More, and More closes when nothing is selected. A test of your own that set them in More now opens Style.
  - Style is off while the email has no Rows, as before, so an empty email's page color and font are set once it has a Row.
  - In Edit, a Block's color, size or Button fill that it doesn't set shows the value the Canvas draws, Email style's or else the built-in one, and a Row's unset background shows the email's color.
  - In Style the email is shown beside a 320px panel, which docks where the editor is at least the email's width plus 400px, 1000px for the usual email, and otherwise opens over the workspace's end. The email there is `inert`, so a test that found a Block by its role while Style shows finds none.
  - No theme token is added or changed.
- a3c8841: The Video Block, part of format version 4: a picture that links to a video, since email can't play one. It has the video's `url`, a `thumbnail` and `alt`, checked as an Image's are, and `play`, how the email shows it's a video: `"below"`, a line under the picture, a ▶ in a circle and `label` ("Watch the video" unless it says otherwise), in `color` or the Email style's links' color; `"on"`, a play button on the picture, which is `playThumbnail`, a copy of the thumbnail with one drawn on it; or `"none"`. A Video without both a link and a thumbnail is left out, as an Image without a `src` is, and one set to `"on"` without a drawn copy shows the line. A new `thumbnail` without a new `playThumbnail` removes the old copy and turns `"on"` back to `"below"`, in `updateBlockProps` itself.
  
  The renderer writes the picture as MJML's image, linked to the video, with the line in a row of its own under it. `renderText` writes a Video as its alt text and its line's words and link. `checkEmail` reports a Video without a link as `video-without-link` on `url`, one without a thumbnail as `image-without-src` on `thumbnail`, and one without alt text as `image-without-alt`. Its line's contrast is `low-link-contrast` on `color` and its words `vague-link-text` on `label`, and its link counts as an unsubscribe link once it shows. Only the parts of a Video the email shows are checked for unknown Merge Tags.
  
  In the editor, a Video's Selection bar has its link, a Thumbnail popover with Upload image, its alt text, and its Play button, whose three choices each say what they mean. A YouTube link fills in YouTube's own thumbnail for the video. "On the picture" draws a play button on a copy of the thumbnail in the browser and uploads it through `uploadImage`, while the canvas says "Adding the play button…". Without `uploadImage` it's off and says why, and where the thumbnail's site doesn't allow CORS, the editor says so and offers to upload the thumbnail. A new thumbnail is drawn on again. Email style's links' color, text color, body size and body font reach a Video's line. Check's passed list now counts Videos too, as "Every Image has an image, and every Video a thumbnail", "Every Image and thumbnail has alt text or is decorative" and "Every Button, Video and link goes somewhere".
  
  Breaking: `BlockType` and `Block` gain `video`, and `ProblemCode` gains `video-without-link`, so an exhaustive `switch` (with a `never` check) over every type or code no longer compiles until it handles them.
- 69b9126: Vue and Svelte apps can type `<mail-quilt>` and `<mail-quilt-shell>` in their templates. Add `/// <reference types="@mailquilt/editor/vue" />`, or `@mailquilt/editor/svelte`, to a `.d.ts` file in the app, and `vue-tsc` or `svelte-check` checks each element's properties, such as `value`, `mq-change` and `mq-error` with their `detail`, and the element a template ref gives you. Both entries hold only types. `vue` and `svelte` are optional peer dependencies of any version, so the entries find the app's own copy even where a package sees only what it depends on, as under pnpm's global virtual store, and an app with neither, or with Vue 2 or Svelte 4, installs as before. Angular needs nothing added: with `strictTemplates`, it already types the events and a template's reference to the element. The Vue, Angular and Svelte examples are now built, type-checked and run against the packed packages.
- 3a19e4e: Breaking: web fonts from the Host app's list. `<mail-quilt>` and `<mail-quilt-shell>` take `fonts`, and both React components a `fonts` prop: a list of `{ name, url, fallback }`, where `url` is an `https:` stylesheet that declares the font, such as Google Fonts', and `fallback` is the fonts a reader sees where it doesn't load. Style's Headings and Body lists offer them as "Your fonts", above the system fonts, each with "Falls back to" its first fallback. A font picked is stored in the email, in the settings' new optional `fonts`, as its `name` and `url`, and the email's font names it first, followed by its fallback, as in `'Fraunces', Georgia, serif`. The export loads only the fonts the email uses. The Canvas and the lists draw in each font once it loads, and a setting says when its font is loading, or couldn't be loaded and the email shows its fallback.
  
  What changes for a host:
  
  - The settings gain optional `fonts`, part of format version 4, and the `WebFont` type describes each. Core refuses a `url` that isn't `https:`, or holds a quote, bracket, space or backslash, and two fonts with the same name. After every `updateEmailSettings` and `updateEmailStyle`, it drops a font neither the body nor the heading font names, so picking another font takes its URL out in the same undo step.
  - The renderer writes `<link>` and `@import` tags inside a non-MSO `<mj-raw>` block in `<mj-head>` for each stored web font whose whole family name is used by the email's body font or (when the email has a Heading) heading font, deduplicating stylesheet URLs and escaping link attributes. An email with no `fonts` exports as before.
  - The editor adds each font's stylesheet to your page's `<head>`. A Content Security Policy needs `style-src` to allow the stylesheets and `font-src` the font files, such as `https://fonts.googleapis.com` and `https://fonts.gstatic.com`.
  - A font in `fonts` whose name, URL or fallback the editor can't use, or whose name an earlier one has, is left out, and said on the console.
  - `HostFont`, from `@mailquilt/editor`, is the type of each font in the list, and `HostAppProperties` gains `fonts`.
  - No theme token is added or changed.

### Patch Changes

- Bundled CDN dependencies updated via lockfile: `@babel/runtime` 7.29.16, `brace-expansion` 5.1.2, `lru-cache` 11.5.4, and `prosemirror-transform` 1.12.7.
- 2c89191: Mark only `./dist/index.js` as side-effectful, add legacy Node10 directory shims for `./strings`, `./svelte`, and `./vue`, use a caret range for `postcss-selector-parser`, and harden third-party license bundling and verification for the CDN build.
- a4611b4: Include complete third-party license notices in `@mailquilt/editor`'s CDN `THIRD-PARTY-LICENSES.txt` for `html-minifier-terser`, `clean-css`, `relateurl`, and webpack's bundled Node polyfill packages (`core-util-is`, `events`, `inherits`, `isarray`, `process-nextick-args`, `readable-stream`, `safe-buffer`, `setimmediate`, `stream-browserify`, `string_decoder`, `timers-browserify`, and `util-deprecate`).
- 9f996bf: Check's HTML tab shows a web font's `@import`, its size has a decimal so it never reads as the cut-off it's over or under, and its preview leaves a Merge Tag cut by markup as written. A failed check is said once to a screen reader, and Send a test says why it's off. The inbox's first words skip what only phones show.
- b38ed55: Breaking: `@mailquilt/core` exports `RowProps` and `ColumnProps`, types `Row.props` and `Column.props` with them instead of `Record<string, unknown>`, types `Command`'s `insertBlock`/`insertBlockInNewRow` `blockType` and `NewBlock.type` as `BlockType` instead of `string`, and narrows `Operation`'s `setProps` `props` and `previousProps` by target (`EmailSettings`, `RowProps`, `ColumnProps`, or `Block["props"]`). `fontFamilySchema` (used by `EmailSettings.fontFamily` and `EmailStyle.headingFontFamily`) refuses malformed CSS font stacks (empty, leading, doubled, or trailing entries, quote concatenation, unquoted digit-leading or bare-hyphen identifiers, and unquoted CSS-wide keywords or `default`), and `webFontUrlSchema` refuses invalid host labels, ports outside `0`–`65535`, and URLs rejected by `new URL()`. Emails saved with version 3 and a legacy `settings.fontFamily` accepted by `0.3.0` are migrated on load, while version 4 documents with malformed font stacks or web-font URLs are refused.
  
  Updating a Video Block with a new `thumbnail` and `playThumbnail: null` removes the old copy and resets `play` from `"on"` to `"below"` unless `play` is explicitly set. Exported linked Video thumbnails (and clipboard HTML) fall back to the Video's `label` (or `"Watch the video"`) when `alt` is omitted or blank. `Editor.subscribe()` delivers each change to a snapshot of listeners, so a listener subscribed mid-delivery only hears subsequent changes. Saved Rows missing `row` now log `it has no row` instead of clipboard wording.
- 32a5761: Accessibility, focus-ring contrast, forced-colors, and layout fixes:
  
  - Focusable controls marked `aria-disabled` (empty-email Modes tabs, disabled More actions and phone tiles, and Send a test while waiting for Check) fade only their contents instead of the button itself, keeping `:focus-visible` focus rings at full contrast in both light and dark themes.
  - Faded off-device Blocks and Rows fade only their content containers (`.padded-block` and `.text-block`) so nested toolbars, Merge Tag pickers, Add pickers, tags, and handles stay at full opacity and nested fades do not multiply.
  - Disabled empty-email Modes tabs, More actions and phone tiles, Shell desktop and phone Export menu buttons, and Send a test (including while sending) expose their tooltip reason programmatically via `aria-describedby`.
  - In `forced-colors: active` mode, borders and outlines keep the Add panel search focus ring, the current Row in expanded/collapsed desktop lists and the phone Rows sheet, checked Button corner tiles and previews, and selected or active Font options visible.
  - Long tooltips wrap cleanly inside the viewport instead of clipping on a single line; keyboard focus overrides resting hover tooltips and Style setting highlights on the Canvas even after `Escape` dismissal; and phone tool fitting bounds Merge Tag pickers and batches DOM measurements before writes.
  - In `hide` mode, Columns whose existing Blocks are all hidden show the empty-Column placeholder, keep empty-Column Add pickers open (closing them if a Row folds or hides), and map canvas drag-and-drop landing positions past hidden Blocks and Rows; folded Blocks keep inline strip margins; linkless Video Blocks keep their placeholder slot and proportional play-line spacing; and failed Social icons show a stand-in, reset when `socialIconsUrl` changes, and only set `lang` when icons render.
- 6a094be: Small fixes. Taking the editor out of the page stops a Video's play button that was about to be drawn, as it no longer uploads a picture for an email no one sees. The arrow keys along the Style panel's hue slider are one undo step, as the shade's are. A dragged file over the Canvas looks up the page's scrolling containers once, not at every move. A disabled danger button no longer turns red on hover, and the Saved Rows panel no longer searches the list once per Saved Row.
- f882bbb: Fix Selection bar, More panel, format bar, Style panel, and host-list handling across `<mail-quilt>`:
  
  - `@mailquilt/core`: reject non-string values in `isMergeTagName` and share `parseColor`, `sameColor`, `isSolidColor`, `rowBackground`, `BUTTON_CORNERS`, `fontSizeField`, and `TEXT_LOOK` through `@mailquilt/core/internal`.
  - `@mailquilt/renderer`: delegate color comparison and Row background resolution to `@mailquilt/core/internal`.
  - `@mailquilt/editor`:
    - Focus: skip disabled controls in bar popovers and describe all-disabled popovers (`aria-describedby`), keep More and format-bar `aria-keyshortcuts`/key hints scoped to controls that respond when focused, blur inputs cleanly on outside actions/Tab, keep Escape/Tab/Blur dismissal working for Merge Tag pickers and bar popovers after window blur, and leave a text picker open on a press that keeps focus in the text, such as a drag handle's.
    - Panels and Selection bar: keep More open when a Column is selected cleanly without leaving stale inline popovers, prune per-side padding state when its Row, Column or Block is gone, drop per-item list drafts alongside whole-field drafts, keep refused `<select>` values visible with `aria-invalid="true"` until discarded on Escape, and consolidate switch styles and text/number/toggle controls.
    - Style Mode: preserve `rgba()` alpha and Column/Box/border swatches in "In this email" (excluding non-solid swatches for solid-only settings), ignore non-primary clicks on the shade canvas, keep Style popovers open and aligned when commits shrink `.style-body` or the host applies CSS scaling, persist refused hex/size alerts under Style settings until fixed/undone/escaped, keep a Phone value when removing it would show a different desktop value, and align Video/Link/Button-Phone callouts and canvas reach marks.
    - Host lists: validate `mergeTags` and guard `fonts` against non-iterable or malformed host inputs with console errors instead of throwing, and keep a Merge Tag whose name is spaces alone, as core accepts it.
- 62fac04: Share Gmail size rounding (`gmailKilobytes`) from `@mailquilt/renderer/internal` across Check mode and the docs site, and resolve docs site mobile hero copy, dark-theme editor sync, external link `rel`, and MDX/site findings (#467).
- e99631a: Fix pointer dragging startup, cancellation, file drop targeting, and non-Popover drag-ghost scaling; convert Merge Tags with trailing text or multiple tags committed in one IME composition; guard Paste below against concurrent reads and unrelated clipboard MIME types; preserve mixed-file paste refusal announcements and Row history reveal; and route remaining place and container lookups through `editor-places.ts`.
- 6364579: Fix detached text focus targets, Add panel Escape/Close focus return, clipboard scope handling, device-aware block and row actions, drag overlay hit-testing, and Add picker anchor tracking.
- a8770dd: Fix hidden `<mail-quilt>` modal sheet promotion, cross-shadow-root overlay dismissal, disconnect cleanup for uploads and timers, device-switch draft clearing, non-Array `Iterable` host list updates, and translucent Canvas page background compositing.
- 21204d3: Align key-map `stops` propagation on acted-on keys with the keyboard documentation, clarify settings-field undo and Selection-bar Merge Tag hint contracts in the docs, add kebab-case `save-key` to Svelte's `<mail-quilt-shell>` element types, re-export `PluralStringId` and `PluralOverrideId`, and fix hidden-column `Escape`, multi-editor clipboard ownership, link boundary handling, and text/focus edge cases.
- 238f678: Fix IDN link scheme completion, Check mode edge cases, and media and clipboard guards:
  
  - `@mailquilt/core`: include `EMAIL_LOOK.color` in the shared `@mailquilt/core/internal` look defaults.
  - `@mailquilt/renderer`: share `GMAIL_CLIP_BYTES` via `@mailquilt/renderer/internal` and default `contrastOf` font size to `EMAIL_LOOK.fontSize`.
  - `@mailquilt/editor`: support combining marks in IDN links and emails, reject out-of-range ports over 65535 on typed link entry, preserve Check tab count updates and queued screen reader announcements across async runs/tab switches, target Menu and Social unknown Merge Tag items on Fix, handle empty preheader descriptions without empty quotes, guard Video play-button uploads and recovery state, preserve CSS cascade specificity and skip non-queryable selectors when restoring pasted styles, ignore trailing `<br>` inside blocks when pasting HTML outside text, snapshot `Paste below` and dragged Saved Rows before async/mid-drag changes, support optional CLDR plural `MailQuiltStrings` overrides, and add `"shell.emptyEmail"` with `"topBar.emptyEmail"` fallback.
- fd2cde8: Fix phone modal sheet keyboard focus in the Select menu, render live `role="status"` announcements inside the topmost open phone `<dialog class="sheet">`, leave the Start screen when opening Add from Top bar menu → Rows → "Add a Row", position Phone-value cards and failed image-upload errors above the bottom-docked Selection bar, gate panel docking below the phone breakpoint, and fix remaining phone sheet layout, wheel-scroll focus, `aria-haspopup="dialog"`, and top-bar menu defects.
- 3fa9838: Fix `<mail-quilt-shell>` menu dismissal, async import/export guards, disabled Export state, and refusal sync:
  
  - Close open desktop Shell menus (More and Export) on outside `pointerdown`, including clicks on a disabled Export button or non-button space inside `keepsFocus` controls.
  - Clear open Export menu state immediately whenever the email becomes empty or all export actions are removed.
  - Guard async JSON imports and HTML exports with a monotonic document generation counter, captured `save-key`, and `isConnected` check so stale async operations cannot overwrite newer emails, write under a different key, download stale HTML, or mutate notices on detached elements.
  - Clear host refusal state when importing a valid JSON file identical to the open email, restore `"Saved"` when the host re-sets an unedited already-saved email after a refusal, preserve `"Not saved"` across `save-key` switches to empty keys while refused, ignore stale deferred `mq-error` microtasks after a synchronous valid `value`, hide the orphan phone export-disabled description when no export actions exist, and update `MailQuiltShell` JSDoc.
- 960d72c: Fix Style panel Hue slider on achromatic colors, desktop popover outside-click dismissal, Undo/Redo draft sync, pre-mounted font status live regions, hidden-item reach filtering, and remaining Style/web-font edge cases.
- d978a30: Fix Video play-button state machine edge cases, make settings command builders pure with post-apply hooks, clamp Check fix notes inside the viewport, and resolve Check, More, Canvas, and settings accessibility and lifecycle defects.
- 89fa30d: Associate Selection bar Phone value descriptions with the comparison values alone, request a render when Check invalidates an active run on document edits, strip inline styles before parsing the email in Check's inbox first-words preview under strict Content Security Policies, and add a `row-badge` test ID on device-restricted Row tags.
- 68ac1b1: Holding Delete or Backspace on a Block, or in the Selection bar with a Row selected, deletes that one Block or Row. Before, each of the key's repeats deleted the next one, as focus had moved to it, so holding the key emptied the email one undo step at a time. The repeats still go no further than the editor.
- 598eb9d: Host app input the editor can't use is left out with a console error, and the editor keeps working, as a font it can't take already is:
  
  - A `language` in `strings` that isn't a language tag, such as `en_US` or an empty string, made every render throw, so the editor showed nothing. It's now left out, and the editor's words stay in `en`.
  - A `null` or empty entry in `starterEmails` or `fonts`, which plain JavaScript can give, threw while the editor updated. It's now left out, as one in `savedRows` already was.
  - A Starter email whose `description` isn't text is left out, rather than shown on its card as `[object Object]`.
  
  The editor's texts now all write an apostrophe as `'`. Fourteen used `’`, such as "Paste the video’s link first".
- db2ed8e: Keyboard and screen reader fixes:
  
  - With a Row selected, the Selection bar's Move Row up on the first Row and Move Row down on the last are off with `aria-disabled` instead of `disabled`, so the arrow keys still reach them, and their tooltip and description say why, as More's copies of them do. A Move Row button that becomes off as the Row reaches the end keeps focus.
  - With a Column selected, no Block is a stop for Tab, as with a Row selected, so Shift+Tab from the Selection bar no longer selects the email's first Block.
  - In the Shell, Down or Up on the button of a menu that's open goes to its first or last item, instead of closing it.
  - A paste with nothing in it the editor can use, such as only spaces, is refused and announced, from the keyboard and the browser's Edit menu as from More's Paste below, which now says "Can't paste. Nothing in what's copied can go in the email." rather than that it isn't a Block or a Row.
  - A refused switch in More, such as Decorative on a phone, is marked `aria-invalid`, as the bar's switches and every field are.
  - The font lists group their fonts as "Your fonts" and "System fonts" for screen readers too, as a web font and a system font can have the same name.
  - The keyboard page says that a Column selected pastes nothing, and that a Block moved into a Row the view folds or hides leaves what the email shows.
- 8f00b20: Phone sheet focus, navigation, and Check fix note fixes:
  
  - Exhausting Redo in the top bar's menu, or undoing a Row in the Rows sheet, keeps focus inside the open modal sheet rather than sending it behind the dialog.
  - Duplicate, Select Row, and Paste below in More close More on a phone when they add or select, so focus lands on the new Block or the Selection bar's chip.
  - Check's fix note renders inside the open More or popover sheet when fixing a field there on a phone, so the sheet doesn't cover it.
  - Closing the Rows sheet with Back, Done, Escape, or a tap on the dimmed email returns to the top bar's menu with focus on Rows.
  - Dragging a phone sheet's grab handle acts only on a primary button press.
- 715566b: After the editor refuses an email set as `value`, such as a copy from a newer version, it keeps showing the email it had and sends no `mq-change` until the host sets a `value` it takes. Before, the next edit sent the email still open, so a host that saves each change to the record it had just set wrote the old email over it. Edits made in between still show, and the person can keep working, but they aren't sent. On `<mail-quilt-shell>`, nothing is saved under `save-key` in that time either.
- 50d2205: A web font that failed to load is tried again when someone picks it again, and the email draws in it if it loads, so a font whose server was down for a moment no longer stays in its fallback until the page reloads. The editor doesn't try it again each time it draws, so a server that's still down isn't asked over and over. Nothing changes for a host.
- 04ac8c7: Row picture fidelity, phone Rows sheet accessibility, and host list fixes:
  
  - Row thumbnails in the Rows list, Starter email cards, and Saved Row cards now share the Canvas's Column and Block Box styles, vertical alignment, folded-block strip offsets, and `0px` Spacer padding.
  - In the phone Rows sheet, an empty Row's accessible name now includes its visible `"Empty Row"` label, and each Row's Move up and Move down buttons name which Row they move.
  - Deleting text Blocks now prunes their detached DOM from the Rows list cache even when the list is collapsed.
  - Scaled host pages now convert screen and layout units when scrolling the current Row into view and positioning the Rows list `+` popover.
  - Non-iterable `savedRows` and `starterEmails` values report a property-specific console error instead of throwing, and refused Starter email picks no longer leave partial rollbacks on the redo stack.
- 2eafb43: Fix `<mail-quilt-shell>` save status, notice clearing, and Export availability after a refused host `value`, load the kept "Not on this device" preference when `save-key` is set after mount, route Shell menu and control keys through the shared key map (preventing `Alt+Left`/`Alt+Right` browser navigation), and preserve host language attribution on phone headings.
- 56282fe: In Style, a Button with corners of its own is no longer marked as changed by Button corners, which it keeps, and is marked as keeping its own instead. Selected, it says so, with a button to give it the Email style's corners and one to give every Button its own.
- Updated dependencies [a240d3c]
- Updated dependencies [8f1f086]
- Updated dependencies [784a947]
- Updated dependencies [516035e]
- Updated dependencies [b38ed55]
- Updated dependencies [6dc183d]
- Updated dependencies [f882bbb]
- Updated dependencies [62b6068]
- Updated dependencies [62fac04]
- Updated dependencies [238f678]
- Updated dependencies [5ee56b3]
- Updated dependencies [b38ba82]
- Updated dependencies [87591cd]
- Updated dependencies [d1c9c91]
- Updated dependencies [2a29572]
- Updated dependencies [5bcc5ba]
- Updated dependencies [323ab2b]
- Updated dependencies [a5afd75]
- Updated dependencies [f9ded64]
- Updated dependencies [a3c8841]
- Updated dependencies [3a19e4e]
  - @mailquilt/core@0.4.0
  - @mailquilt/renderer@0.4.0

## 0.3.0

### Minor Changes

- f08e0bc: Copy, cut and paste Blocks and Rows. Ctrl/⌘+C, X and V, or the browser's Edit menu, copy, cut and paste a Block that has focus, or a Row from its toolbar, and paste from the toolbar below the email with nothing selected. A copy puts plain text on the clipboard, with each Merge Tag as `{{name}}`, and simple HTML made without MJML, whose wrapper holds the Block or Row and the format version as JSON in a `data-mail-quilt` attribute. Pasted into a Mail Quilt editor, in the same email, another email or another tab, it keeps every setting: the JSON is checked as an email from outside is, an older version is migrated, a newer one is refused with the reason `value` gives, and every Row, Column and Block gets a new ID. Text or HTML from another app becomes a Text Block, read as a paste into text is, and an image file becomes an Image Block uploaded through `uploadImage`, as a dropped file is, and is refused without it. A paste goes after the selected Block, or in a new Row after the selected Row, or at the end, and is selected. A pasted Block, Row or text is one undo step. Cut is copy, then Delete Block or Delete Row. Each is announced with where it happened. Paste inside a Block's text is unchanged.
- 9925d65: Duplicate, and Delete or Backspace, for a selected Block or Row. The Block's and Row's toolbars get a Duplicate button, and Ctrl/⌘+D on a Block, in its toolbar or in a Row's toolbar duplicates it there instead of bookmarking the page. The copy goes right after the original, is selected, and the editor says where it went, such as "Block duplicated, Row 1, Column 1, position 2 of 3". A Row whose Column widths aren't one of the layouts is copied with even Columns, as many as it has. Delete and Backspace on a Block, or in a Row's toolbar, delete it as the Delete buttons do. In text and fields these keys are unchanged. Underneath, `insertBlock` and `insertBlockInNewRow` take optional `props`, checked against the Block type's schema, and `insertRow` takes optional `props` for the Row and `columns`, one for each of the layout's Columns, with their Blocks as `{ type, props }`. Core makes every new ID, and each is one undo step. The new `NewBlock` and `NewColumn` types describe `columns`.
- 703bc4e: Breaking: a Text Block can hold bulleted and numbered Lists, one level deep, with one paragraph in each item. In rich text they're `bulletList` and `orderedList` nodes holding `listItem`s, part of format version 3, and `RichTextDocument`'s `content` can now hold a `RichTextList` as well as a `RichTextParagraph`. A Heading can't have Lists, and its text is the new `RichTextHeadingDocument` type. The export writes each List as `<ul>` or `<ol>` with its margins and padding inline, and each item with a paragraph's styles and line height. A numbered List starts at 1. The format bar gets Bulleted list and Numbered list buttons, which show when they're on, and Shift+Ctrl/⌘+8 and Shift+Ctrl/⌘+7 turn them on and off on any keyboard layout. Enter in an empty item leaves the List, Backspace at the start of an item makes it a paragraph, and Backspace at the start of the paragraph after a List joins it to the last item. Delete at the end of a List's last item, or of the paragraph before a List, pulls in the next paragraph or the next List's first item, and that List keeps its type. Two Lists of one type left next to each other by Backspace or Delete become one. A pasted List comes in as a List, with any List inside it flattened to one level. Typing "- " or "1. " stays as typed.
- 77b334b: Breaking: the saved format is version 3, and a Merge Tag in a Text or Heading Block is one unit. In rich text it's a `mergeTag` node, `{ "type": "mergeTag", "attrs": { "name": "first_name" } }`, whose name is what goes between the braces, exactly as written. Backspace and Delete remove a tag whole, the cursor can't go inside it, and formatting goes on all of it. A tag becomes a node when its `}}` is typed, and each tag in pasted text does too. On the canvas a tag shows its name, and a screen reader, its tooltip and a plain-text copy give `{{name}}`. An email saved with version 2 is upgraded as it loads, and exports exactly as before. An email saved with version 3 can't be opened by an older package. Every email saved with `0.3` is version 3, even one that uses none of the new features, so where a web app and a render worker are on different versions, such as a web app that saves emails with `0.3` and a worker that renders them with `0.2`, the worker refuses them. Update the worker first, or both together. The new `RichTextMergeTag` type describes the node.
- 20992ed: A Merge Tag picker in text. Give `<mail-quilt>` your app's Merge Tags as `mergeTags`, an array of `{ name, label }`, and typing `{{` in a Text or Heading Block opens a list of them at the cursor, which what's typed after `{{` narrows by name and label. ↑ and ↓ move through it, Enter or Tab puts in the highlighted tag as one unit in place of what was typed, and Escape closes it and leaves the text. A click on a tag puts it in too. Focus stays in the text, which names the list and its highlighted tag to a screen reader. The format bar gets a Merge Tag button that types `{{`. On the canvas a tag shows its label, or its name without one, and a change to `mergeTags` redraws the labels without changing the email. The Preview and the export still have `{{name}}`. A tag typed by hand still becomes one unit when its `}}` is typed, listed or not. Without `mergeTags`, nothing changes. `<mail-quilt-shell>` takes the same property, and `MailQuilt` and `MailQuiltShell` take it as a prop.
- 151b5dc: Merge Tags in every setting that holds text or a URL. With `mergeTags`, typing `{{` in a settings field such as a Button's label or link, an Image's alt text, or the email's preheader, or in the link field in text, opens the same list as in text, under the field. A tag goes in as the text `{{name}}`. Enter puts in the tag without applying the field, and the first Escape closes the list before the next one takes back what was typed or closes the link field. Each of these fields says under it that `{{` adds a Merge Tag. The email's language can now be one Merge Tag as its whole value, such as `{{language}}`, as well as a code. A URL that starts with a tag followed by a scheme, such as `{{#if vip}}https://…{{/if}}`, is still refused.
- 63f6621: The Preview gets a Desktop and Phone switch. Phone shows the same exported HTML in a frame 375px wide, so the email's phone styles apply there and a Row's Columns stack as they do on a phone. The switch keeps its last choice while the editor is open. Opening the Preview still moves focus to Close, and Escape still closes it at either width. The canvas stays at desktop width.
- 1a5332b: Breaking: a Row has padding on each side, can be hidden on phones, and can keep its Columns side by side on phones. Its props in format version 3 can hold `paddingTop`, `paddingRight`, `paddingBottom` and `paddingLeft`, whole pixels from 0 to 200 that default to 0, `hideOnPhone`, which defaults to `false`, and `stackOnPhone`, which defaults to `true`. An email without them exports as before. The export gives the Row its padding, and each Column's desktop width is its share of the email's width less the Row's left and right padding. A Row hidden on phones is hidden on screens under 480px wide, though a client that drops the email's styles on a phone, such as the Gmail app with an account that isn't Google's, still shows it. A Row that doesn't stack puts its Columns in MJML's `mj-group`, with their widths inline, so they stay side by side in every client. The Row's settings get the four paddings and a switch for each choice, with Stack Columns on phones only for a Row with more than one Column. The canvas shows the padding, and a Row hidden on phones has a "Hidden on phones" mark in its toolbar.
- 647bc11: Breaking: a Social Block, in format version 3, shows linked icons for Facebook, Instagram, LinkedIn, X, YouTube, TikTok, Pinterest, Threads, Bluesky and a website. Its props are `links`, a list of `{ network, url }` in the order the icons show, with each network at most once, `iconStyle`, `"color"` or `"white"`, `iconSize`, 32, 40 or 48, and `align`. Each URL is checked as a link, so it can hold a Merge Tag. A link without a URL stays in the list, faded on the canvas, and is left out of the export, and a Social Block with no URL at all is left out, as an Image without one is. A new Social Block has no links, and the Side panel sets its links, style, size and alignment. There, a person adds a network not yet in the list, types its URL, and moves it up or down or removes it with buttons. Each link's buttons are one toolbar, one stop for Tab with the arrow keys across it, focus stays with a link that moves, and each change is announced.
  
  The export writes the icons with MJML's social element, each one's image given, so nothing loads from Mailjet, with the network's name as its alt text and a gap of half the icon's size. The icons are PNGs in the renderer's `icons` folder, and emails load them from jsDelivr at the renderer's exact version. `renderEmail` takes a `socialIconsUrl` option, and `<mail-quilt>`, `<mail-quilt-shell>` and both React components take a `socialIconsUrl` property, so a Host app can serve the icons from its own storage. The canvas and Preview load the same URLs as the export, and an empty `socialIconsUrl` counts as none. On the canvas, a faded icon's name says it has no URL yet. A Social Block copied into another app gives its linked networks' names. The logos are their owners' trademarks, and `icons/NOTICE.md` credits each source and its licence.
- 9648b8a: Image upload. Give `<mail-quilt>` an `uploadImage` function, which uploads a file to your own storage and returns `{ url }`, and the Image settings get an Upload image button beside the Image URL. `<mail-quilt-shell>` takes the same property, and `MailQuilt` and `MailQuiltShell` take it as a prop. The picker offers PNG, JPEG and GIF, and refuses other files before your function is called. While the upload runs, the Image Block shows "Uploading…", and the URL your function returns is checked as a typed Image URL is. A rejection's `Error` message is shown by the Image URL field and read out. Image files can also be dropped: one dropped on an Image Block sets its image, and files dropped elsewhere on the email each add an Image Block where they land, with the same drop line as a Block from the Content tab. The upload is aborted through `signal` when its Image Block is deleted, undone or replaced by a new `value`. The new `HostAppProperties` type lists the properties. [Upload images](https://editor.mailquilt.com/docs/upload-images) shows a pre-signed upload.

### Patch Changes

- 5e07cec: The email is one stop for Tab, so a Block's or a Row's settings can be reached from the keyboard. Before, every Block and its text was a stop, and Tab selected each Block it passed, so the side panel showed the email's last Block by the time Tab got there, and a Row's settings couldn't be reached at all. Now only the selected Block is a stop, or with nothing selected the first, and the arrow keys go to the others as before. Tab goes from the selected Block to its text and toolbar, then past the toolbars of the Rows and empty Columns after it, to Preview and that Block's settings. While a Row is selected no Block is a stop, so Tab from Select Row goes the same way to the Row's settings, and Escape in a Row's toolbar unselects the Row and selects that toolbar's Row's first Block.
- 10b300f: An empty Column's add buttons are one toolbar, named for where it is, such as "Add a Block to Row 1, Column 2". It's one stop for Tab, as the Block's and Row's toolbars are: the arrow keys go across its buttons, Home and End go to the first and last, and Shift+Tab leaves it. Each button is now named "Add Text Block here" and so on, without the Column, which the toolbar's name gives. Before, each empty Column was one Tab stop per type of Block.
- 729d5d7: Two details of the export, found by the 0.3.0 Email on Acid run. Each paragraph and List item has the email's font on its own tag, as a heading does, because Libero gave paragraphs a font of its own while List items kept the email's. And a Social Block's icons that wrap onto a second line now line up the same on every line: right-aligned, each line ends at the Block's edge, where before the last line ended further right. Half the gap between icons is on every side of each icon, and the Block's padding is that much less, so a single line sits where it did, on the canvas and in the email.
- 4cb002d: The highlighted tag in the Merge Tag list, and a Merge Tag in text, have an edge at 3:1 or more. Before, the edge was at about 2:1, so a person with low vision couldn't easily tell which tag <kbd>Enter</kbd> would put in, or a tag from typed words. The highlighted tag's edge uses `--mq-color-accent-strong`, as a pressed button's does. A Merge Tag's edge in text is in the text's own color, so it stands out from the email as the text does, whatever the editor's theme.
- be4a8a2: A Social Block's icons that wrap onto a second line, as on a phone, have the same gap between the lines as between the icons. Before, the lines touched. Half the gap is above and below each icon, and the Block's padding above and below is that much less, so a single line of icons is as tall as before, in the email and on the canvas.
- 9b3ac5e: The Social Block's color icons can be seen in dark mode. X, Threads and TikTok are white on a black rounded square, and the website icon white on dark grey. Drawn black on their own, they disappeared where an email app's dark mode turned a white background near-black, as Outlook, Outlook.com, Yahoo and the Gmail app on iPhone do. The Side panel says that white icons need their dark background, which some email apps' dark modes make light, and that color icons show on light and dark backgrounds.
- Updated dependencies [f08e0bc]
- Updated dependencies [9925d65]
- Updated dependencies [729d5d7]
- Updated dependencies [703bc4e]
- Updated dependencies [77b334b]
- Updated dependencies [151b5dc]
- Updated dependencies [1a5332b]
- Updated dependencies [647bc11]
- Updated dependencies [be4a8a2]
- Updated dependencies [9b3ac5e]
  - @mailquilt/core@0.3.0
  - @mailquilt/renderer@0.3.0

## 0.2.0

### Minor Changes

- 7c1e04c: A link or image URL that starts with `httpſ:` in place of `https:`, or a color with anything but a plain space after a comma, such as `rgb(0,\n0,0)` or a no-break space, is refused when set. Neither is a link or a color the docs describe. The same goes for a new language code with `ſ` or the Kelvin sign `K` in place of s or k. A saved language still loads whatever it is.
  
  An email saved with 0.1.0 that holds one of these still opens. **Breaking:** emails are now saved as version 2 of the format, and a version 1 email is upgraded as it loads: such a color gets a plain space after each comma, and such a URL starts with `https:`. Mail Quilt 0.1.0 refuses a version 2 email as newer, so update every package that reads your emails, such as a renderer on your server, at the same time.
- 3eb84b6: A new theme token, `--mq-color-scheme`, sets the `color-scheme` of the editor's surfaces. Set it to `dark` with a dark theme, and what the browser draws itself, such as the side panel's open dropdown lists and the color picker, turns dark too. It defaults to `light`, so nothing changes without it.
- e878b73: Fixes in the Shell, `<mail-quilt-shell>`:
  
  - With `save-key` and nothing saved, an email the person imports stays when your app's first `value` arrives after it. Before, that first email replaced the import and cleared undo.
  - Importing a file that's the same as the open email changes nothing, so it fires no `mq-change` and saves nothing.
  - Each message in the message bar has its own place, so a refused email no longer hides why the saved email couldn't be opened. Export JSON and Export HTML both take away a failed export's message once they work, and leave every other message.
  - The messages that the browser can't save, and that the saved email couldn't be opened, go when `save-key` changes, as they were about the key before.
  - A saved email that can't be opened is copied to `<save-key>:unopened`, or to `:unopened:2` and on when an earlier copy holds a different email, so no copy is lost.
  - The Shell's frame is a CSS part, `frame`, so you can take off its corners and ring with `mail-quilt-shell::part(frame)`.
  - `exportHtml()` on a Shell with no email rejects with a message that names `<mail-quilt-shell>`.

### Patch Changes

- 4154f21: Small fixes on the canvas and in the text:
  
  - Setting `value` to a different email while someone types keeps focus in the editor, on the floating toolbar, instead of dropping it to the page.
  - After deleting a Block or Row from the keyboard, focus goes straight to its neighbour, without stopping on the floating toolbar.
  - Ctrl/⌘+Z and Shift+Ctrl/⌘+Z with nothing to undo or redo reach your page.
  - Alt+← and Alt+→ in a Row's toolbar no longer announce that the Row can't move.
  - Linking a selection of only a line break puts the URL in its place as linked text, instead of a link no one can see.
  - Bold, italic or underline with no text selected, such as all of an empty text, goes on or off what's typed next.
  - The drop line shows where a drag will land on a page that scales the editor.
  - Typing a failed image URL in again tries to load it again.
  - On a touch screen, each Row's tag shows, so a Row can be selected, and swiping up or down on the Side panel's tiles scrolls it.
  - A screen reader hears "Loading preview…" while a slow Preview renders, as its status is there before the message.
  - On Apple devices, tooltips write Alt as ⌥, like ⇧ and ⌘.
  - A Block's description for screen readers names each key it answers to from the editor's key map, such as Alt+ArrowUp.
- f4c0806: The editor works on a page whose Content Security Policy has no `'unsafe-inline'` in `style-src`, such as `style-src 'self'`. The canvas shows the email's width, background and font, and each Row's, Column's and Block's settings, where before it lost them. Only Preview still needs `'unsafe-inline'`, because the email relies on inline styles.
- 146b517:
  - Every shadow the editor draws is now a theme token's. A theme's `--mq-shadow` reaches the email card, and `--mq-shadow-small` the selected side panel tab, the tiles and the settings fields, which kept the light theme's own shadows before. With no theme set, those shadows change slightly to the tokens' defaults.
  - Each file of the CDN build starts with a comment saying the licenses of the packages bundled in it are in `THIRD-PARTY-LICENSES.txt`, beside it.
- 07ac505:
  - A drag near the edge of the window no longer jumps a long way when the tab comes back from the background, or after the page was busy. Each frame scrolls at most a tenth of a second's worth.
  - In forced colors, such as Windows High Contrast, a dropdown in the settings shows its arrow.
  - Scrolling with the wheel over a focused number field in the settings still leaves its value as it was. Focus now moves to the floating toolbar, rather than leaving the editor, so keyboard undo keeps working.
- 362d8c5: With the editor inside your page's modal `<dialog>`, Escape on a focused button with its tooltip showing closes only the tooltip. Before, the browser closed your dialog too.
- 18a5e61: The CDN build's `THIRD-PARTY-LICENSES.txt` gives the full license text of `boolbase` and `slick`, which ship without a license file. Before, it gave only their copyright lines.
- 7c1e04c: A Kelvin sign `K` typed with Ctrl or ⌘ is read by its place on the keyboard, as other letters outside A to Z are, not as k.
- 87a4e62: Ctrl/⌘+K now reaches the host page where it does nothing in the editor, such as on a Button Block, or on a Row's toolbar or an empty Column with no Block that has text selected. Alt+← and Alt+→ no longer go back or forward a page from an empty Column's buttons, the side panel, its tabs and fields, the link field, the Preview and the email in it, or the notice shown when there's no room to edit, as they already didn't on a Block, in its text or in a toolbar.
- 5cbbfdc: On a right-to-left page, the editor and the Shell stay left to right, so a Row's Columns show in the same order as the export and the Side panel stays on the right. A heading the host gives the Shell takes its direction from its own text.
- 27d37bf: When the Shell's `save-key` changes and a saved email opens under the new key, a host that sets its starter email again, as React does when it renders again, no longer replaces it, and the next change no longer saves over it. A saved email that opened when the Shell started already stayed this way.
- 27d37bf: On the notice shown when the editor has no room to edit, pressing Preview email gives that button focus, so focus goes back to it when the Preview closes. Before, in Safari and in Firefox on a Mac, where a click doesn't focus a button, closing the Preview left nothing focused.
- 2ed9203:
  - While a Block or Row is being dragged, Alt+← and Alt+→ no longer go back or forward a page with focus on a Block, in its text or in a toolbar, as they already didn't there at other times.
  - A shortcut acts only with the modifiers it's named with. Before, some also acted with another held, such as Ctrl and ⌘ together on a Mac. Escape, Tab in a toolbar, and Enter on a Block still act with any.
  - A key an input method used, such as while typing Japanese, does nothing in the editor anywhere. Before, some places still acted on it. The link field still takes every key.
  - On a layout such as Dvorak, Ctrl/⌘ with the key that types `;` no longer undoes because QWERTY has Z there. A shortcut's letter is read from the key's place only on a layout without Latin letters.
- 4d6cd17: Text pasted from Google Docs or Word keeps its bold, italic and underline on a page whose Content Security Policy has no `'unsafe-inline'` in `style-src`. Before, in Chrome, Edge and Safari, it came in all bold and lost its italic and underline. The dropdowns' arrows show under a policy whose `img-src` doesn't allow `data:`. The API page says what `img-src` the canvas and Preview need.
- 91086d5:
  - A tab pasted or dropped into a Block's text becomes a space, as the export shows it. Before, the canvas showed it as a wide gap that no email client can draw.
  - A Text Block or Heading has the export's line height on the canvas: 1.5 times its font size, rounded up to a whole pixel. Only a font size with a half pixel in its line height, such as 15px, changes.
- 5bf5d47: The editor installs `prosemirror-view` 1.42, and not 1.43. With 1.43.0, a click back into a text you had left put the cursor at the start of the text in Safari, not where you clicked, and typing straight after a click did the same in Chrome and Firefox.
- 38882f8: A file dragged over the open Preview, its email included, over the narrow notice, or over the Shell's header is refused, as it already was over the rest of the editor, so the browser no longer opens it in place of the page. Safari still opens a file dropped on the email in the Preview. The Preview's email now has the host page's origin, so the editor can refuse a file there. It still runs no scripts.
- 5911f8e: With `save-key`, a host that sets its starter email again no longer replaces what the person typed on their first visit, as it already didn't once a saved email had opened. A different email still opens. And when a saved email that can't be opened can't be copied to `<save-key>:unopened` either, the Shell no longer saves over it, and says it can't save.
- 593d67f: The selected Block's toolbar, the format bar and the link field stay inside the editor, so every button can be pressed. In a narrow first Column the format bar no longer reaches past the editor's left edge, and beside a short last Block, Delete Block is no longer cut off. The format bar keeps clear of the Block's toolbar too, and the floating toolbar no longer covers either of them.
- abea3ec: Core's editor has `canUndo()` and `canRedo()`, and the editor's Undo and Redo buttons are disabled when there's nothing to undo or redo. A refused Command's result has a `code`, such as `noSuchBlock` or `invalidProps`, beside its `reason`, so code can tell one refusal from another. The docs list the codes.
  
  A listener that throws no longer stops later listeners hearing of a change, and its error is still thrown once they all have. The function that ends a subscription returns nothing, and the docs say that subscribing a function that's already subscribed adds nothing.
- 5533e5a: Fixes from the WCAG 2.2 AA audit:
  
  - A pressed format button, such as Bold, and an active Link or Select Row button now have an edge, so you can tell they're on without relying on color.
  - Settings fields have a darker edge, at 3:1 against the panel, so an empty one still reads as a field.
  - Escape closes the Preview from inside its email too, as the docs say. In Safari, Shift+Tab still goes back to Close.
  - In forced colors, such as Windows High Contrast, the drop line during a drag and the tiles in the Content and Rows tabs are drawn in the system's colors instead of disappearing.
- Updated dependencies [7c1e04c]
- Updated dependencies [290cedb]
- Updated dependencies [2f78ecf]
- Updated dependencies [4382c3e]
- Updated dependencies [808da79]
- Updated dependencies [91086d5]
- Updated dependencies [1f2ddc8]
- Updated dependencies [aa4dab9]
- Updated dependencies [abea3ec]
- Updated dependencies [886808f]
  - @mailquilt/core@0.2.0
  - @mailquilt/renderer@0.2.0

## 0.1.0

### Minor Changes

- 72b0977: First release of the editor, a Web Component that works in any framework or none.
  
  - **`<mail-quilt>`:** drag Blocks and Rows, or do all of it from the keyboard. Edit text with formatting and links, change settings in the side panel, and preview the real exported HTML in a sandboxed frame, which shows an email skeleton while it loads.
  - **API:** set `value`, listen for `mq-change` and `mq-error`, and call `exportHtml()`. The `MailQuiltChangeEvent` and `MailQuiltErrorEvent` types are exported.
  - **`<mail-quilt-shell>`:** a ready-made editor page with Import, Export and messages, which can keep the email in the browser under `save-key`.
  - **Theming:** `--mq-*` tokens and the `frame` part match the editor to your app.
  - **CDN build:** `dist/cdn/index.js`, for pages without a bundler.

### Patch Changes

- Updated dependencies [72b0977]
- Updated dependencies [72b0977]
  - @mailquilt/core@0.1.0
  - @mailquilt/renderer@0.1.0
