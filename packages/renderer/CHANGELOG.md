# @mailquilt/renderer

## 1.0.0

### Major Changes

- b0ad522: Final pre-1.0 API cleanup and polish across all 8 packages:
  
  - `@mailquilt/core`: **Breaking (types/schema):** remove unused `BlockTranslationOverride.title` from TypeScript types, Format `v7` Valibot schema, and `@mailquilt/core/schema.json` (while `fromVersion6` strips valid `v6` `title` strings on load so Format `v6` documents still migrate losslessly); update `countdownBlock` default `targetDate` to `2030-12-31T23:59:59Z`; validate BCP 47 locale keys in `createEditorController()` and `controller.setLocale()`; expose `align` on Image blocks in `getBlockFieldSpecs()` and `direction`/`mergeTagSyntax`/`plainText` in `getEmailFieldSpecs()`.
  - `@mailquilt/renderer`: **Breaking (types):** remove orphan `PersonaEvaluationSummary` export from the main entrypoint (still available on `@mailquilt/renderer/internal`); tighten `renderText()` TSDoc and remove stale MJML comments and keyword.
  - `@mailquilt/editor`: **Breaking (types):** remove orphan `PersonaEvaluationSummary` re-export; delete dead Style Mode helpers (`reachOf`, `ownValuesOf`, `sameValue`) and stale comments; validate typed color syntax on Custom Block color fields; apply dark simulation on Full HTML Mode `renderEmail` error fallback; update class JSDoc method lists; and harden CSS selector parsing edge cases in `pasted-html.ts`.
  - `@mailquilt/importers`: preserve inline styles on unwrapped anchors and parent alignment on unwrapped single-child images/buttons in `importHtml()`, and emit `stripped-script` warnings consistently for `<script>` elements inside rich text.
  - `@mailquilt/templates`: add missing `phone.fontSize` to `TemplateVideoBlockProps` and avoid double-cloning rows in `applyBrandToDocument()`.
  - `@mailquilt/ai`: enforce per-block Merge Tag preservation in `translateEmail()` and include `translations` in email-level `computeDiffPlan()` `before`/`after` snapshots.
  - `@mailquilt/cli`: trim object-form `--merge-tags` names in `mailquilt check`, avoid premature socket resets on HTTP 413 in `mailquilt dev`, and return `404` on `ENOENT` in `handleCdnAsset`.
  - `@mailquilt/mcp`: support `subject` and `compatibility.features` in `check_email` and trim `mergeTags` names consistently.

### Minor Changes

- 54cd765: Strengthen Check Mode and `checkEmail()` pre-flight email QA across accessibility, dynamic content, dark mode, deliverability, and editor wiring:
  
  - `@mailquilt/core`: fix Countdown Block contrast validation for `"pill"` (`4.5:1`), `"minimal"` digits, and `labelColor` (`4.5:1`).
  - `@mailquilt/renderer`: fix loop `itemAlias` scoping, persona pre-substitution tag/unsubscribe checks, localized `rtl-direction-mismatch`/`missing-translation` targeting, HTML Block accessibility & pre-sanitization CSS checks, `HtmlDocument` comment/unquoted-attribute/template inspection, `checkableLinkUrls(doc, { locale, persona })`, and digit-containing brand word boundaries; add `malformed-merge-tag`, `empty-plain-text`, custom plain-text unsubscribe check, `placeholder-link`, `style-too-large` (Gmail 16 KB & body `<style>`), `unsupported-dynamic-syntax`, multilingual `vague-link-text` across all 8 locales, `subject` validation, and new offline `compatibility` advisories (`image-format`, `insecure-image`, `gmail-size-warning`, `small-font-size`, `email-too-wide`, `url-shortener`, `html-tags`, `dark-mode-contrast`, `heading-hierarchy`).
  - `@mailquilt/editor`: fix Custom Plain Text persona data leak and enable Custom Plain Text editing on `HtmlDocument`, wire `requireMergeTagFallbacks` and `subject` into Check Mode, forward `locale`/`persona` into `runCheckLinks()` and abort stale link checks on persona/syntax switch, fix loop row ID resolution, HTML Block/Row/Column fix focus, Email Inspector `showSetting("direction")`, dark-mode simulator `url(...#hex)` preservation, and add translations for all new Check findings across all 8 locales.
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
- ef9f71f: Add public Inspector field specs, cascading style resolvers, controller locale/custom-data helpers, and fragment/empty-canvas preview support:
  
  - `@mailquilt/core`: export `getBlockFieldSpecs()`, `getRowFieldSpecs()`, `getColumnFieldSpecs()`, `getEmailFieldSpecs()`, `getEmailStyleFieldSpecs()`, `resolveBlockStyle()`, `resolveRowStyle()`, `resolveColumnStyle()`, and `rewriteCommandsForLocale()`.
  - `@mailquilt/core/controller`: add `locale` state (`getLocale()`, `setLocale()`, `getResolvedDocument()` with automatic translation command routing) and Custom Block data helpers (`getCustomFieldValue()`, `setCustomFieldValue()`, `updateCustomData()`).
  - `@mailquilt/renderer`: add empty-canvas placeholder (`data-mq-empty-canvas="true"`) and `fragment: true` mode on `renderPreview()` for direct Shadow DOM mounting.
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
- a98bbae: Add npm discovery keywords, author, funding, and package-specific documentation homepage links across all published packages.
- b3fd28e: Breaking: unify branding to single-word **Mailquilt** across all packages, Web Components, TypeScript APIs, schemas, UI strings/locales, CLI, MCP, and agent skill.
  
  - **`@mailquilt/editor` (Breaking):** rename custom elements `<mail-quilt>` → `<mailquilt-editor>` and `<mail-quilt-shell>` → `<mailquilt-shell>`, rename shipped classes and types (`MailQuilt` → `MailquiltEditor`, `MailQuiltShell` → `MailquiltShell`, `MailQuiltChangeEvent` → `MailquiltChangeEvent`, `MailQuiltErrorEvent` → `MailquiltErrorEvent`, `MailQuiltPresenceEvent` → `MailquiltPresenceEvent`, `MailQuiltStrings` → `MailquiltStrings`, `MailQuiltLocale` → `MailquiltLocale`, `MailQuiltTheme` → `MailquiltTheme`, `MailQuiltChrome` → `MailquiltChrome`, `MailQuiltPreset` → `MailquiltPreset`), update clipboard attribute `data-mail-quilt` → `data-mailquilt` and storage key `mail-quilt:not-on-device` → `mailquilt:not-on-device`, and update `"shell.exportJsonHelp"` across all 8 UI locales.
  - **`@mailquilt/ai` (Breaking):** rename `MailQuiltAiClient` → `MailquiltAiClient`, update structured-output `schemaName` values (`MailQuilt*` → `Mailquilt*`), and update system prompts.
  - **`@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/cli`, `@mailquilt/mcp`, `@mailquilt/importers`, `@mailquilt/templates`:** update Format `v7` JSON Schema metadata, CLI help and dev shell (`<mailquilt-shell>`), MCP server/tool descriptions, importer messages, package descriptions, and READMEs to `Mailquilt`.
- c5c07e6: Harden HTML template substitution, Liquid compound conditions, plain-text link preservation, Outlook RTL column order, HTML Merge Tag checking, and public `.d.ts` exports:
  
  - Replace regex tag scanning in `substituteHtmlTemplate()` with a linear HTML5-aware scanner that consumes MSO revealed comments (`<!--[if ...]><!-->`) and abrupt comments cleanly, leaves HTML comments untouched, treats quotes only after `=`, excludes self-closing `/` from unquoted values, and preserves spaced `{{ tag }}` tokens in unquoted attributes.
  - Skip auto-linking URLs that include fallback Merge Tags so Liquid/Jinja `href` attributes never contain `&quot;`.
  - Preserve `<a href>` link URLs in `renderText()` for `HtmlDocument`s and HTML Blocks (matching `runToText()` formatting), while keeping Brand Check `disallowedWords` scoped to visible copy.
  - Emit valid standard Liquid (`{% unless %}` nesting for `match: "all"`, `{% assign %}` guard for compound `match: "any"`) when a `DisplayCondition` includes `notContains`.
  - Emit `dir="ltr"` on the Outlook MSO table and `dir="rtl"` on MSO cells for RTL rows with `reverseOnPhone: true`.
  - Ignore Handlebars control tags (`#if`, `#unless`, `#each`, `else`, `/if`, comments) and loop aliases, and strip Liquid/Jinja filter pipes (`| ...`) when checking `unknown-merge-tag` in raw HTML.
  - Remove the leaked `@mailquilt/core/internal` import from `dist/index.d.ts`, type `socialIconUrl()` with `SocialNetwork`/`SocialIconStyle`, add full `checkEmail()` JSDoc on the root entry, and export `./icons/*` in `package.json`.
- b91e0d7: Harden `@mailquilt/renderer` HTML/text compilation, dynamic rendering, and pre-flight checks:
  
  - Escape and sanitize Display Condition operands across Liquid, Jinja, Handlebars, and Mailchimp syntaxes to prevent ESP delimiter or HTML breakout.
  - HTML-escape and URL-validate persona and `sampleValues` substitutions inside `HtmlDocument` and HTML Blocks via a single-pass HTML template substituter, and consistently rewrite unresolved Merge Tags for non-Handlebars syntaxes across all block types, rich-text links, background images, custom block data, `settings.language`, and `renderText()`.
  - Honor `includeOutlookVml: false` on phone-only rows, fix RTL phone left alignment and button/social default alignment, emit `dir="rtl"` on Outlook `stackOnPhone: false` inner tables, and render text color/size in public `richTextToHtml()`.
  - Eliminate false positives and gaps in `checkEmail()` and `checkableLinkUrls()`: decode HTML entities in extracted links, ignore `data-href`/`data-src` and `<script>`/`<template>`/`<noscript>` elements, check only visible copy (including HTML and Custom Blocks) for Brand Check, remove false `rgba-background` advisories on composited backgrounds, forward `persona` in `checkableLinkUrls()`, handle 0-item and multi-item persona loops without `Duplicate ID` crashes, and remap/deduplicate expanded loop `rowId`s.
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
  - @mailquilt/core@1.0.0

## 0.11.0

### Patch Changes

- Updated dependencies [fe4058f]
  - @mailquilt/core@0.11.0

## 0.10.0

### Minor Changes

- f893f66: Ship `@mailquilt/importers` (HTML, MJML, Unlayer, and Beefree importers to Format v7 `BlocksDocument`) and add Full HTML (`HtmlDocument`) support across `@mailquilt/renderer`, `@mailquilt/cli` (`mailquilt import`, `render`, `check`), and `@mailquilt/mcp` (`import_email`, `read_email`, `render_html`, `render_text`, `check_email`).

### Patch Changes

- Updated dependencies [ba23347]
  - @mailquilt/core@0.10.0

## 0.9.0

### Minor Changes

- 3ce3b4c: Add Format `v6` rendering, governance checks, CLI flags, MCP parameters, and AI localization support:
  
  - **Multi-ESP rendering & Persona evaluation (`@mailquilt/renderer`):** `renderEmail()`, `renderText()`, and `checkEmail()` accept optional `locale`, `mergeTagSyntax` (`handlebars`, `liquid`, `jinja`, `mailchimp`, or custom `{ open, close }`), and `persona` (`TestPersona`) to either emit native ESP template wrappers (`{% if %}`, `{% for %}`, `{{#if}}`, `{{#each}}`, `*|IF|*|`) or evaluate Conditions, Loops, and Merge Tag fallbacks for a Persona.
  - **RTL & Translations (`@mailquilt/renderer`):** Automatic `<html dir="rtl">`, `<body dir="rtl">`, right-aligned default copy, flipped list indentation, and Outlook MSO RTL table attributes, plus `checkEmail()` rules `rtl-direction-mismatch` (with 1-click fix), `missing-translation`, and opt-in `missing-merge-tag-fallback`.
  - **CLI & MCP (`@mailquilt/cli`, `@mailquilt/mcp`):** Add `--locale`, `--syntax`, `--persona`, and `--require-fallbacks` flags to `mailquilt render` and `mailquilt check`, and matching parameters to MCP `render_html`, `render_text`, and `check_email`.
  - **AI (`@mailquilt/ai`):** Add lock-aware prompt rules and `translateEmail()` returning validated `setTranslation` commands.

### Patch Changes

- 6ed306b: Fix RTL email rendering across clients (caught in Email on Acid #2): rewrite MJML's hardcoded `direction:ltr;text-align:left;` on `.mj-column-*` wrappers to `dir="rtl"` and `direction:rtl;text-align:right;`, add explicit `dir="rtl"` and `direction:rtl` on RTL paragraphs, headings, lists, list items, tables, and menus, and scope `reverseOutlookColumns` to section column cells so Menu Outlook tables aren't corrupted.
- Updated dependencies [92414f8]
  - @mailquilt/core@0.9.0

## 0.8.0

### Minor Changes

- 169a517: Expand `checkEmail()`, `mailquilt check`, and MCP `check_email` with Brand Check guardrails (approved colors with nearest-color 1-click fixes, approved fonts, disallowed words, allowed link domains, and optional HTML size cap), offline Can I email HTML/CSS compatibility advisories, opt-in async broken-link validation (`checkLinks`), and sync/async custom host rules (`rules`).

### Patch Changes

- @mailquilt/core@0.8.0

## 0.7.0

### Minor Changes

- fc20cf5: Add document format v5 foundation with lossless v1–v4 migration and frozen v4 JSON Schema:
  
  - Export pure, zero-dependency `sanitizeEmailHtml()` from `@mailquilt/core` with tag/attribute/CSS allowlisting, URL scheme validation, Merge Tag preservation, and recursive Outlook MSO conditional comment sanitization.
  - Add optional `backgroundImage` (`BackgroundImage`) on Rows and Columns, rendered with CSS and Outlook VML `<v:rect>` / `<v:fill>`, plus `checkEmail()` unknown Merge Tag validation for background image URLs.
  - Add Row `reverseOnPhone` (rendered with MJML `direction="rtl"` and Outlook MSO RTL tables) and expanded Phone overrides (`align` on Text, Heading, Button, Social, Menu, and Image; `height` on Spacer; `fontSize` on Video).
  - Add editable `settings.plainText` on `EmailSettings`, supported by `renderText(document, { sampleValues })` and checked for unknown Merge Tags in `checkEmail()`.
- cbc97a4: Add 1-file declarative Custom Blocks API (`defineCustomBlock`), built-in `countdownBlock`, HTML Block (`html`), Table Block (`table`), and Custom Block (`custom`) across Format v5, `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/mcp`, `@mailquilt/ai`, and compile-safe `@mailquilt/editor` support.

### Patch Changes

- 5ca3fd2: Fix two Format v5 rendering issues caught in the 0.7.0 Email on Acid #1 pass:
  
  - Use each Column's exact desktop pixel width (`style="width:…px;"`), MJML-aligned `<v:fill origin="0, 0" position="0, 0" size="1,1" aspect="…">`, and `background:` shorthand on Column background images so Classic Outlook (2016–2024 / Microsoft 365) no longer overflows or clips content and T-Online renders Column background images cleanly.
  - Target the inner `<h1>`/`<h2>`/`<h3>` element in `@media (max-width:479px)` rules so Heading `phone.align` overrides apply on iOS Mail, Gmail mobile, and Outlook mobile.
- Updated dependencies [fc20cf5]
- Updated dependencies [cbc97a4]
  - @mailquilt/core@0.7.0

## 0.6.0

### Patch Changes

- @mailquilt/core@0.6.0

## 0.5.0

### Patch Changes

- @mailquilt/core@0.5.0

## 0.4.1

### Patch Changes

- @mailquilt/core@0.4.1

## 0.4.0

### Minor Changes

- a240d3c: Breaking: every Block has a Box: optional `paddingTop`, `paddingRight`, `paddingBottom` and `paddingLeft`, `boxBackgroundColor`, `borderWidth`, `borderStyle` and `borderColor`, and `borderRadius`, which on a Button shapes the Button itself, over Email style's button corners. A Column's `props` take `backgroundColor`, the four paddings, `verticalAlign` and a border, set by the new `updateColumnProps` Command, which records a `setProps` Operation with the Column's `columnId`. `insertRow` takes each new Column's `props`. All are part of format version 4.
  
  The renderer writes each of them into the exported HTML, and `checkEmail` reads a Block's and a Column's background for text contrast. Outlook on Windows draws corners square.
  
  In the editor, More has a Block's Box, and a Column is selected from the Selection bar chip's menu, which now names it between the Row and the email, or by a press on the Column's own space. Its bar has its background, padding, alignment and border.
- 8f1f086: `checkEmail(email, options)` lists an email's Problems, what would go wrong for its readers, so a host's server can stop a send that has any. Each Problem has a `code` and an English `message` for developers. A Problem in a Block also has the `rowId`, `columnId` and `blockId` it's in, and one in a Block or the email's settings has the `field` that fixes it. A Problem about the email as a whole, such as `html-too-large`, has neither. It finds an Image with no image or no alt text, a Button with no link, an empty preheader, no language, HTML over Gmail's 102 KB, text, links or a Button's label below WCAG AA contrast with what's behind them, and link text such as "click here". Given the Host app's `mergeTags`, it also finds a tag not in the list, and, when one is marked `unsubscribe`, an email with no link to it. The `CheckEmailOptions`, `Problem` and `ProblemCode` types describe it. The Render on a server page lists each code.
- 784a947: Breaking: the Preview dialog is gone, and the Check Mode takes its place. Check shows the exported email in an inbox, at the email's width and in a phone's frame at 375px, with a line for it as an inbox lists it: the host's `sender` and `subject`, then the preheader, or the email's first words without one. Beside it, "Before you export" lists the email's Problems, from `checkEmail`, each with what's wrong and why it matters, and then what passed. Each Problem but an email too large for Gmail has a fix button, which opens Edit with that part selected and focus in the field that fixes it, or for a list field, such as a Social Block's links, in its first item. With no unsubscribe link there's no field, so its button selects the last Row, where an email's footer is. With a Merge Tag that has a `sample`, "Show sample values" fills the tags with their samples. After a check, the Check tab shows how many Problems there are, and the count is announced. Problems never stop an export.
  
  What changes for a host:
  
  - The Preview dialog, and the Escape that closed it, are gone. A test of your own that clicked "Preview" now chooses the Check tab. Check's email is in sandboxed iframes titled "The email on a desktop" and "The email on a phone".
  - The floating toolbar's button below the email is "Check the email", with a tick, and opens Check.
  - MJML loads the first time someone opens Check or exports. Check's email still needs `'unsafe-inline'` in `style-src`, as the Preview did.
  - Theme tokens: `--mq-color-backdrop` is removed. `--mq-color-warning` (`#c2410c`, dark `#ff9b5e`), for the Problems' icons and the Check tab's count, `--mq-color-on-warning` (`#ffffff`, dark `#101113`), for the count's number, and `--mq-color-success` (`#15803d`, dark `#4ade80`), for the ticks of what passed and the "Ready to export" mark, are added.
  - New properties on `<mail-quilt>` and `<mail-quilt-shell>`, and props on `MailQuilt` and `MailQuiltShell`: `sender` and `subject`, for Check's inbox. A Merge Tag in `mergeTags` can have a `sample`, which Check shows in its place, and `unsubscribe: true`, which marks the unsubscribe link Check looks for. The Shell and both React components pass them to the editor.
  - The renderer's `checkEmail` takes an `html` option, the email's HTML if it's rendered already, which it measures instead of rendering the email again. A contrast Problem has `contrast`, with the `color` and `background` as `#rrggbb`, the `ratio` and the `required` ratio, and a `vague-link-text` Problem has `linkText`, what the link says. The new `Contrast` type describes the first.
- 6dc183d: Breaking: an Image takes an optional `decorative`, part of format version 4. A decorative Image can have neither `alt` nor `href`, so marking an Image that has either is refused with `invalidProps`, as is adding either to a decorative one. It exports with `alt=""`, so screen readers skip it, and `checkEmail` doesn't report it as `image-without-alt`.
  
  In the editor, an Image with an image has a Decorative switch in the Selection bar. While it's on, "Screen readers skip it." takes the alt text field's place, and the Link button is off, with why in its tooltip. Turned on while the Image has alt text or a link, it says to remove them first, and takes effect once they're gone. Check's passed list says "Every Image and thumbnail has alt text or is decorative".
- b38ba82: Breaking: the saved format is version 4, with an optional Email style in the email's settings. `settings.style` sets the look every Block uses unless it sets its own: the email's color behind its Rows, the text, link and button colors, a heading font, the sizes of Heading 1 to 3 and body text, and button corners. A Block's own value wins, then Email style, then the built-in look. The new `updateEmailStyle` Command sets and clears its fields, and the `EmailStyle` type describes it. The renderer writes it into the exported HTML. An email saved with version 3 loads unchanged and exports exactly as before. An email saved with version 4 can't be opened by an older package, such as a render worker still on `0.3`.
- 2a29572: The Menu Block, part of format version 4: a row of links, each a `label` and a `url` checked as any link is, with `align`, `color`, `fontSize` and `gap`, the space between links. Its font size can have a Phone value. A link without a label or a URL is kept, faded on the canvas, and left out of the export, plain text and copies, and a Menu with no link that has both is left out, as an Image without a `src` is.
  
  The renderer writes the links in one line that wraps, with half the gap on either side of each, so every line ends at the same place whatever the alignment, and in Outlook on Windows as a table's cells, as MJML's navbar does. `renderText` writes each link as its label and URL. `checkEmail` reports a Menu's links whose color has too little contrast as `low-link-contrast`, a link that says only something like "Learn more" as `vague-link-text` on `links`, and counts a Menu's link to the unsubscribe Merge Tag. A link the email leaves out, without a label or a URL, counts for neither, and its Merge Tags aren't checked against `mergeTags`. A long label with no spaces breaks onto the next line, as on the canvas.
  
  In the editor, a Menu's Selection bar has its Links, alignment, text color, font size and the space between links. Its links are a list in the Links popover, each a line of its label, its URL, and Move up, Move down and Remove, with Add link after them. A new Menu shows "Add the links this menu shows" on the Canvas, and the bar's Add link adds the first link with focus in its label. In Style, the text color, body size and body font reach Menus, and a Menu's own color or size is one it keeps. Check's fix for a Menu link that says too little puts focus in that link's label.
  
  Breaking: `BlockType` and `Block` gain `menu`, so an exhaustive `switch` (with a `never` check) over every type no longer compiles until it handles it.
- 5bcc5ba: Breaking, for element subclasses: an email's plain text, to send beside its HTML for email apps that show only text. The renderer's new `renderText(email)` returns it at once, as it needs no MJML, and `<mail-quilt>` and `<mail-quilt-shell>` get `exportText()`. Each Block is a paragraph: a Heading in capitals, a Text Block's lines and Lists, a link as its text with its URL after it, a Button as its label and URL, an Image as its alt text, and a Social Block's links. Merge Tags stay as written, so the sending service fills them in.
  
  Check gets three tabs above the email: Inbox, as before, Plain text, and HTML, which shows the export a tag to a line with its size. Both are read-only, with Copy text and Copy HTML, which copy them as exported, with their Merge Tags, and a copy is announced, or that it couldn't be made. Show sample values works in Plain text too, for reading only.
  
  What changes for a host:
  
  - New `exportText()` method on `<mail-quilt>` and `<mail-quilt-shell>`, and `renderText` from `@mailquilt/renderer`. Nothing is removed or renamed. A `MailQuilt` or `MailQuiltShell` subclass that declares its own `exportText` of another type no longer compiles (TS2416); rename that member.
  - No theme token is added or changed. The HTML's tag names use `--mq-color-accent-strong` and its attribute values `--mq-color-success`.
  - Copying fires the browser's copy event on the page, as More's Copy does, with the text as `text/plain`.
- a5afd75: Fixes across plain text, HTML export, `checkEmail`, and packaging:
  
  - `renderText` no longer throws on an email with a Heading Block and an empty `language` (`""`), and falls back to locale-independent uppercasing instead of the host runtime's default locale when `language` is unset, empty, or not a language tag.
  - Semi-transparent `rgba()` page, Email style, and Row background colors are mixed once into opaque `#rrggbb` colors in exported HTML and Outlook `bgcolor` attributes instead of compounding across MJML's nested wrappers.
  - Web font stylesheet URLs shared by multiple fonts emit one `<link>` and one `@import`, and `&` and other HTML attribute characters in `<link href>` are escaped.
  - `{{` and `}}` separated by a line break are no longer matched as a Merge Tag, and `https://`/`http://` URLs embedded straight after letters, `@`, `/`, or `}` are no longer auto-linked, matching `www.` links (which also no longer link straight after `@` or `}`).
  - `checkEmail` skips desktop contrast checks in phone-only Rows, skips `unknown-merge-tag` on Images with no `src`, compares link and text colors by their RGBA channels, skips double-loading older documents when rendering HTML, and avoids emitting unused phone or visibility CSS for omitted or desktop-only content.
  - Adds `internal/package.json` to `@mailquilt/renderer` so resolvers that ignore `exports` resolve `@mailquilt/renderer/internal`.
  
  Breaking: `CheckEmailOptions["mergeTags"]` widens optional `unsubscribe` to `boolean | undefined` (additive for callers, and affects strict exact-optional-property type consumers). In `checkEmail`, `no-unsubscribe-link` now requires coverage on both desktop and phone views, and an `unknown-merge-tag` inside a Video's drawn play-button picture reports `field: "thumbnail"`. In `renderEmail`, semi-transparent `rgba()` page, Email style, and Row backgrounds export as composited `#rrggbb` colors.
- f9ded64: A Block or Row shows on all devices, desktop only or phones only, in its optional `showOn` prop, `"desktop"` or `"phone"`. A Block, Row or Column's optional `phone` prop holds Phone values: padding for each, a font size for Text, Heading, Button and Menu, and an Image's width. Any other key in `phone` is refused. Both are part of format version 4.
  
  The renderer writes both as rules in the email's phone media query, under 480px. What only phones show is hidden in the HTML and left out of Outlook on Windows.
  
  In the editor, More has Show on for a Block or Row. In the Phone view, the Canvas draws Phone values and stacks Columns as a phone does, and a font size, padding or Image width changes its Phone value, marked in its field with a way back to the desktop value. What isn't on the device being viewed folds to a strip, and the Shell's More menu can fade or hide it instead.
  
  Breaking: a Row's `hideOnPhone` is gone from format version 4. An email saved by 0.3.0 still opens and exports the same HTML: `hideOnPhone: true` loads as `showOn: "desktop"`, and `false` as neither. Code that writes `hideOnPhone` into a version 4 email has it refused, so write `showOn: "desktop"` instead.
  
  Two theme tokens are added, `--mq-color-stand-in` and `--mq-color-on-stand-in`, the colors of the strip in place of what isn't on the device being viewed. Both are the same in the light and dark themes, as the strip sits on the email.
  
  The Shell's More menu now always shows, as it holds Not on this device, so `actions=""` shows More alone. With `save-key`, the Shell keeps that choice in `localStorage` under `mail-quilt:not-on-device`. Without one, it stores nothing.
- a3c8841: The Video Block, part of format version 4: a picture that links to a video, since email can't play one. It has the video's `url`, a `thumbnail` and `alt`, checked as an Image's are, and `play`, how the email shows it's a video: `"below"`, a line under the picture, a ▶ in a circle and `label` ("Watch the video" unless it says otherwise), in `color` or the Email style's links' color; `"on"`, a play button on the picture, which is `playThumbnail`, a copy of the thumbnail with one drawn on it; or `"none"`. A Video without both a link and a thumbnail is left out, as an Image without a `src` is, and one set to `"on"` without a drawn copy shows the line. A new `thumbnail` without a new `playThumbnail` removes the old copy and turns `"on"` back to `"below"`, in `updateBlockProps` itself.
  
  The renderer writes the picture as MJML's image, linked to the video, with the line in a row of its own under it. `renderText` writes a Video as its alt text and its line's words and link. `checkEmail` reports a Video without a link as `video-without-link` on `url`, one without a thumbnail as `image-without-src` on `thumbnail`, and one without alt text as `image-without-alt`. Its line's contrast is `low-link-contrast` on `color` and its words `vague-link-text` on `label`, and its link counts as an unsubscribe link once it shows. Only the parts of a Video the email shows are checked for unknown Merge Tags.
  
  In the editor, a Video's Selection bar has its link, a Thumbnail popover with Upload image, its alt text, and its Play button, whose three choices each say what they mean. A YouTube link fills in YouTube's own thumbnail for the video. "On the picture" draws a play button on a copy of the thumbnail in the browser and uploads it through `uploadImage`, while the canvas says "Adding the play button…". Without `uploadImage` it's off and says why, and where the thumbnail's site doesn't allow CORS, the editor says so and offers to upload the thumbnail. A new thumbnail is drawn on again. Email style's links' color, text color, body size and body font reach a Video's line. Check's passed list now counts Videos too, as "Every Image has an image, and every Video a thumbnail", "Every Image and thumbnail has alt text or is decorative" and "Every Button, Video and link goes somewhere".
  
  Breaking: `BlockType` and `Block` gain `video`, and `ProblemCode` gains `video-without-link`, so an exhaustive `switch` (with a `never` check) over every type or code no longer compiles until it handles them.
- 3a19e4e: Breaking: web fonts from the Host app's list. `<mail-quilt>` and `<mail-quilt-shell>` take `fonts`, and both React components a `fonts` prop: a list of `{ name, url, fallback }`, where `url` is an `https:` stylesheet that declares the font, such as Google Fonts', and `fallback` is the fonts a reader sees where it doesn't load. Style's Headings and Body lists offer them as "Your fonts", above the system fonts, each with "Falls back to" its first fallback. A font picked is stored in the email, in the settings' new optional `fonts`, as its `name` and `url`, and the email's font names it first, followed by its fallback, as in `'Fraunces', Georgia, serif`. The export loads only the fonts the email uses. The Canvas and the lists draw in each font once it loads, and a setting says when its font is loading, or couldn't be loaded and the email shows its fallback.
  
  What changes for a host:
  
  - The settings gain optional `fonts`, part of format version 4, and the `WebFont` type describes each. Core refuses a `url` that isn't `https:`, or holds a quote, bracket, space or backslash, and two fonts with the same name. After every `updateEmailSettings` and `updateEmailStyle`, it drops a font neither the body nor the heading font names, so picking another font takes its URL out in the same undo step.
  - The renderer writes `<link>` and `@import` tags inside a non-MSO `<mj-raw>` block in `<mj-head>` for each stored web font whose whole family name is used by the email's body font or (when the email has a Heading) heading font, deduplicating stylesheet URLs and escaping link attributes. An email with no `fonts` exports as before.
  - The editor adds each font's stylesheet to your page's `<head>`. A Content Security Policy needs `style-src` to allow the stylesheets and `font-src` the font files, such as `https://fonts.googleapis.com` and `https://fonts.gstatic.com`.
  - A font in `fonts` whose name, URL or fallback the editor can't use, or whose name an earlier one has, is left out, and said on the console.
  - `HostFont`, from `@mailquilt/editor`, is the type of each font in the list, and `HostAppProperties` gains `fonts`.
  - No theme token is added or changed.

### Patch Changes

- b38ed55: Breaking: `@mailquilt/core` exports `RowProps` and `ColumnProps`, types `Row.props` and `Column.props` with them instead of `Record<string, unknown>`, types `Command`'s `insertBlock`/`insertBlockInNewRow` `blockType` and `NewBlock.type` as `BlockType` instead of `string`, and narrows `Operation`'s `setProps` `props` and `previousProps` by target (`EmailSettings`, `RowProps`, `ColumnProps`, or `Block["props"]`). `fontFamilySchema` (used by `EmailSettings.fontFamily` and `EmailStyle.headingFontFamily`) refuses malformed CSS font stacks (empty, leading, doubled, or trailing entries, quote concatenation, unquoted digit-leading or bare-hyphen identifiers, and unquoted CSS-wide keywords or `default`), and `webFontUrlSchema` refuses invalid host labels, ports outside `0`–`65535`, and URLs rejected by `new URL()`. Emails saved with version 3 and a legacy `settings.fontFamily` accepted by `0.3.0` are migrated on load, while version 4 documents with malformed font stacks or web-font URLs are refused.
  
  Updating a Video Block with a new `thumbnail` and `playThumbnail: null` removes the old copy and resets `play` from `"on"` to `"below"` unless `play` is explicitly set. Exported linked Video thumbnails (and clipboard HTML) fall back to the Video's `label` (or `"Watch the video"`) when `alt` is omitted or blank. `Editor.subscribe()` delivers each change to a snapshot of listeners, so a listener subscribed mid-delivery only hears subsequent changes. Saved Rows missing `row` now log `it has no row` instead of clipboard wording.
- f882bbb: Fix Selection bar, More panel, format bar, Style panel, and host-list handling across `<mail-quilt>`:
  
  - `@mailquilt/core`: reject non-string values in `isMergeTagName` and share `parseColor`, `sameColor`, `isSolidColor`, `rowBackground`, `BUTTON_CORNERS`, `fontSizeField`, and `TEXT_LOOK` through `@mailquilt/core/internal`.
  - `@mailquilt/renderer`: delegate color comparison and Row background resolution to `@mailquilt/core/internal`.
  - `@mailquilt/editor`:
    - Focus: skip disabled controls in bar popovers and describe all-disabled popovers (`aria-describedby`), keep More and format-bar `aria-keyshortcuts`/key hints scoped to controls that respond when focused, blur inputs cleanly on outside actions/Tab, keep Escape/Tab/Blur dismissal working for Merge Tag pickers and bar popovers after window blur, and leave a text picker open on a press that keeps focus in the text, such as a drag handle's.
    - Panels and Selection bar: keep More open when a Column is selected cleanly without leaving stale inline popovers, prune per-side padding state when its Row, Column or Block is gone, drop per-item list drafts alongside whole-field drafts, keep refused `<select>` values visible with `aria-invalid="true"` until discarded on Escape, and consolidate switch styles and text/number/toggle controls.
    - Style Mode: preserve `rgba()` alpha and Column/Box/border swatches in "In this email" (excluding non-solid swatches for solid-only settings), ignore non-primary clicks on the shade canvas, keep Style popovers open and aligned when commits shrink `.style-body` or the host applies CSS scaling, persist refused hex/size alerts under Style settings until fixed/undone/escaped, keep a Phone value when removing it would show a different desktop value, and align Video/Link/Button-Phone callouts and canvas reach marks.
    - Host lists: validate `mergeTags` and guard `fonts` against non-iterable or malformed host inputs with console errors instead of throwing, and keep a Merge Tag whose name is spaces alone, as core accepts it.
- 62fac04: Share Gmail size rounding (`gmailKilobytes`) from `@mailquilt/renderer/internal` across Check mode and the docs site, and resolve docs site mobile hero copy, dark-theme editor sync, external link `rel`, and MDX/site findings (#467).
- 238f678: Fix IDN link scheme completion, Check mode edge cases, and media and clipboard guards:
  
  - `@mailquilt/core`: include `EMAIL_LOOK.color` in the shared `@mailquilt/core/internal` look defaults.
  - `@mailquilt/renderer`: share `GMAIL_CLIP_BYTES` via `@mailquilt/renderer/internal` and default `contrastOf` font size to `EMAIL_LOOK.fontSize`.
  - `@mailquilt/editor`: support combining marks in IDN links and emails, reject out-of-range ports over 65535 on typed link entry, preserve Check tab count updates and queued screen reader announcements across async runs/tab switches, target Menu and Social unknown Merge Tag items on Fix, handle empty preheader descriptions without empty quotes, guard Video play-button uploads and recovery state, preserve CSS cascade specificity and skip non-queryable selectors when restoring pasted styles, ignore trailing `<br>` inside blocks when pasting HTML outside text, snapshot `Paste below` and dragged Saved Rows before async/mid-drag changes, support optional CLDR plural `MailQuiltStrings` overrides, and add `"shell.emptyEmail"` with `"topBar.emptyEmail"` fallback.
- 5ee56b3: Align `checkEmail()` multiline Merge Tag matching across string fields with `@mailquilt/core` so `unknown-merge-tag` and `no-unsubscribe-link` catch multiline `{{...}}` tags consistently, and clarify Video `label` fallback documentation for `unknown-merge-tag`.
- 323ab2b: The plain text writes a link's URL right after the link's words, before a line break that follows it, instead of after the break and against the next line's words. It follows the desktop version, so a Row or Block shown only on phones is left out, and its desktop twin's words aren't written twice. Check reads a Text Block's or Heading's contrast at its Phone font size too, counts a URL written in text as a link to the unsubscribe Merge Tag, and reads `mergeTags: null` as no list instead of failing at the first Merge Tag. A contrast's colors and ratio now agree, as each channel is rounded to the 8 bits a screen draws. An email whose only use of a web font is a Video's line now loads the font. A List's indent follows the Phone font size, and a Menu's links open in a new tab, as the other links do.
- Updated dependencies [a240d3c]
- Updated dependencies [516035e]
- Updated dependencies [b38ed55]
- Updated dependencies [6dc183d]
- Updated dependencies [f882bbb]
- Updated dependencies [62b6068]
- Updated dependencies [238f678]
- Updated dependencies [b38ba82]
- Updated dependencies [87591cd]
- Updated dependencies [d1c9c91]
- Updated dependencies [2a29572]
- Updated dependencies [f9ded64]
- Updated dependencies [a3c8841]
- Updated dependencies [3a19e4e]
  - @mailquilt/core@0.4.0

## 0.3.0

### Minor Changes

- 703bc4e: Breaking: a Text Block can hold bulleted and numbered Lists, one level deep, with one paragraph in each item. In rich text they're `bulletList` and `orderedList` nodes holding `listItem`s, part of format version 3, and `RichTextDocument`'s `content` can now hold a `RichTextList` as well as a `RichTextParagraph`. A Heading can't have Lists, and its text is the new `RichTextHeadingDocument` type. The export writes each List as `<ul>` or `<ol>` with its margins and padding inline, and each item with a paragraph's styles and line height. A numbered List starts at 1. The format bar gets Bulleted list and Numbered list buttons, which show when they're on, and Shift+Ctrl/⌘+8 and Shift+Ctrl/⌘+7 turn them on and off on any keyboard layout. Enter in an empty item leaves the List, Backspace at the start of an item makes it a paragraph, and Backspace at the start of the paragraph after a List joins it to the last item. Delete at the end of a List's last item, or of the paragraph before a List, pulls in the next paragraph or the next List's first item, and that List keeps its type. Two Lists of one type left next to each other by Backspace or Delete become one. A pasted List comes in as a List, with any List inside it flattened to one level. Typing "- " or "1. " stays as typed.
- 77b334b: Breaking: the saved format is version 3, and a Merge Tag in a Text or Heading Block is one unit. In rich text it's a `mergeTag` node, `{ "type": "mergeTag", "attrs": { "name": "first_name" } }`, whose name is what goes between the braces, exactly as written. Backspace and Delete remove a tag whole, the cursor can't go inside it, and formatting goes on all of it. A tag becomes a node when its `}}` is typed, and each tag in pasted text does too. On the canvas a tag shows its name, and a screen reader, its tooltip and a plain-text copy give `{{name}}`. An email saved with version 2 is upgraded as it loads, and exports exactly as before. An email saved with version 3 can't be opened by an older package. Every email saved with `0.3` is version 3, even one that uses none of the new features, so where a web app and a render worker are on different versions, such as a web app that saves emails with `0.3` and a worker that renders them with `0.2`, the worker refuses them. Update the worker first, or both together. The new `RichTextMergeTag` type describes the node.
- 1a5332b: Breaking: a Row has padding on each side, can be hidden on phones, and can keep its Columns side by side on phones. Its props in format version 3 can hold `paddingTop`, `paddingRight`, `paddingBottom` and `paddingLeft`, whole pixels from 0 to 200 that default to 0, `hideOnPhone`, which defaults to `false`, and `stackOnPhone`, which defaults to `true`. An email without them exports as before. The export gives the Row its padding, and each Column's desktop width is its share of the email's width less the Row's left and right padding. A Row hidden on phones is hidden on screens under 480px wide, though a client that drops the email's styles on a phone, such as the Gmail app with an account that isn't Google's, still shows it. A Row that doesn't stack puts its Columns in MJML's `mj-group`, with their widths inline, so they stay side by side in every client. The Row's settings get the four paddings and a switch for each choice, with Stack Columns on phones only for a Row with more than one Column. The canvas shows the padding, and a Row hidden on phones has a "Hidden on phones" mark in its toolbar.
- 647bc11: Breaking: a Social Block, in format version 3, shows linked icons for Facebook, Instagram, LinkedIn, X, YouTube, TikTok, Pinterest, Threads, Bluesky and a website. Its props are `links`, a list of `{ network, url }` in the order the icons show, with each network at most once, `iconStyle`, `"color"` or `"white"`, `iconSize`, 32, 40 or 48, and `align`. Each URL is checked as a link, so it can hold a Merge Tag. A link without a URL stays in the list, faded on the canvas, and is left out of the export, and a Social Block with no URL at all is left out, as an Image without one is. A new Social Block has no links, and the Side panel sets its links, style, size and alignment. There, a person adds a network not yet in the list, types its URL, and moves it up or down or removes it with buttons. Each link's buttons are one toolbar, one stop for Tab with the arrow keys across it, focus stays with a link that moves, and each change is announced.
  
  The export writes the icons with MJML's social element, each one's image given, so nothing loads from Mailjet, with the network's name as its alt text and a gap of half the icon's size. The icons are PNGs in the renderer's `icons` folder, and emails load them from jsDelivr at the renderer's exact version. `renderEmail` takes a `socialIconsUrl` option, and `<mail-quilt>`, `<mail-quilt-shell>` and both React components take a `socialIconsUrl` property, so a Host app can serve the icons from its own storage. The canvas and Preview load the same URLs as the export, and an empty `socialIconsUrl` counts as none. On the canvas, a faded icon's name says it has no URL yet. A Social Block copied into another app gives its linked networks' names. The logos are their owners' trademarks, and `icons/NOTICE.md` credits each source and its licence.

### Patch Changes

- 729d5d7: Two details of the export, found by the 0.3.0 Email on Acid run. Each paragraph and List item has the email's font on its own tag, as a heading does, because Libero gave paragraphs a font of its own while List items kept the email's. And a Social Block's icons that wrap onto a second line now line up the same on every line: right-aligned, each line ends at the Block's edge, where before the last line ended further right. Half the gap between icons is on every side of each icon, and the Block's padding is that much less, so a single line sits where it did, on the canvas and in the email.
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

## 0.2.0

### Minor Changes

- 7c1e04c: A link or image URL that starts with `httpſ:` in place of `https:`, or a color with anything but a plain space after a comma, such as `rgb(0,\n0,0)` or a no-break space, is refused when set. Neither is a link or a color the docs describe. The same goes for a new language code with `ſ` or the Kelvin sign `K` in place of s or k. A saved language still loads whatever it is.
  
  An email saved with 0.1.0 that holds one of these still opens. **Breaking:** emails are now saved as version 2 of the format, and a version 1 email is upgraded as it loads: such a color gets a plain space after each comma, and such a URL starts with `https:`. Mail Quilt 0.1.0 refuses a version 2 email as newer, so update every package that reads your emails, such as a renderer on your server, at the same time.

### Patch Changes

- 4382c3e: A Merge Tag with spaces inside its braces, such as `{{ customer.preferred_name }}`, is exported as typed, so a sending service can fill it. A long one no longer gets invisible break points, two spaces in one no longer become a no-break space, and a URL written as text that holds one is linked whole, not to the address up to its first space.
- 91086d5:
  - A Button's label gets break points in a word of 20 or more characters, as text does, so a long label such as a file name no longer widens the email in clients that won't break it.
  - A Button label or preheader that reads like MJML's own Column markup is left as typed. Before, it could get a `max-width` added to it.
  - `mjml-browser` is pinned to 5.4.1, because the export's Column widths depend on the exact HTML that version writes.
- 1f2ddc8: A word of 20 or more characters gets break points however it's formatted, so one with a bold part, such as `projects/mail-` and a bold `quilt/welcome`, no longer widens the email. A Merge Tag partly formatted stays whole, and a word gets no break point after its last character, such as the full stop after a URL. A URL written as text ends before Japanese, Chinese or Thai written straight after it, and before their full-width punctuation, so `詳細はhttps://example.jp/をご覧ください` links `https://example.jp/`. A URL with such letters typed in its path links only up to them, so paste it percent-encoded, as browsers copy it, or link it yourself.
- aa4dab9: A URL or email address written as text links to exactly what's written. An address with letters outside ASCII, such as `müller@example.com` or `info@müller.de`, links whole, and one that runs straight into a character it can't hold, such as `a@b.c_d`, isn't linked. Japanese or Chinese written straight before or after an address isn't linked as part of it. A URL or address whose formatting changes partway, such as a bold letter in it, links whole, and one that runs into a link isn't linked. No-break spaces at the ends of a Button's label are kept. A long run of tabs or spaces no longer stalls the export, which took time that grew with the square of the run.
- 886808f: A URL or email address written as text links correctly in the export. A URL with brackets in it, such as `https://en.wikipedia.org/wiki/Mercury_(planet)`, links whole, and one in brackets still links without the closing bracket. An email address links as `mailto:`, and a URL starting with `www.` or with its scheme in capitals, such as `HTTPS://`, links as other URLs do. A URL or address inside a Merge Tag, such as its default value, stays part of the tag. A word of 19 characters with an `&`, `<` or `>` in it no longer gets break points, and a line break in a link or image address no longer becomes a space.
- Updated dependencies [7c1e04c]
- Updated dependencies [290cedb]
- Updated dependencies [2f78ecf]
- Updated dependencies [808da79]
- Updated dependencies [abea3ec]
  - @mailquilt/core@0.2.0

## 0.1.0

### Minor Changes

- 72b0977: First release of the renderer, which turns a saved email into HTML for email clients.
  
  - `renderEmail(document)` returns the HTML, built with MJML, in Node and in the browser alike.
  - It checks the document first, and rejects with the reason if it isn't an email Mail Quilt accepts.
  - Exported emails load no web fonts. MJML would otherwise add Google Fonts for some font names.
  - A URL written as text becomes a link to itself, and a word of 20 or more characters gets zero-width spaces after its slashes and dots, so it wraps in every client. Merge Tags and link addresses are left as written.
  - The HTML was checked in Gmail, Apple Mail, iOS Mail, Outlook from 2016 to Microsoft 365, Yahoo, AOL and European webmail, in light and dark mode. The docs list the clients and the known limits.

### Patch Changes

- Updated dependencies [72b0977]
  - @mailquilt/core@0.1.0
