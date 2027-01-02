// Single source of truth for all 14 tagged releases of Mailquilt Editor,
// grounded in packages/editor/CHANGELOG.md, packages/editor-cli/CHANGELOG.md,
// and git release tags.

import { REPO } from "./project.ts";

export interface ChangelogNoteItem {
  readonly detail: string;
  readonly lead: string;
}

export interface ChangelogNoteGroup {
  readonly items: readonly ChangelogNoteItem[];
  readonly label: "Highlights" | "Added" | "Breaking" | "Changed" | "Fixed";
}

export interface ChangelogRelease {
  readonly compact?: boolean;
  readonly dateDisplay: string;
  readonly dateIso: string;
  readonly dateShort: string;
  readonly groups: readonly ChangelogNoteGroup[];
  readonly id: string;
  readonly summary: string;
  readonly tag: string;
  readonly title: string;
  readonly version: string;
}

export const releaseTagUrl = (tag: string): string =>
  `${REPO}/releases/tag/${encodeURIComponent(tag)}`;

export const CHANGELOG_RELEASES: readonly ChangelogRelease[] = [
  {
    dateDisplay: "December 28, 2026",
    dateIso: "2026-12-28",
    dateShort: "Dec 28, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Published `@mailquilt/editor-cli` with the `mailquilt-editor` binary across `render`, `check`, `import`, `dev`, `help`, and `version`.",
            lead: "Dedicated CLI package and binary",
          },
          {
            detail:
              "Retired the standalone `@mailquilt/mcp` package from the workspace so coding agents work directly against the CLI, published agent skill (`skills/mailquilt/`), Markdown doc mirrors, and Format `v7` JSON Schema.",
            lead: "7-package MIT workspace",
          },
        ],
        label: "Highlights",
      },
    ],
    id: "editor-cli-1-0-0",
    summary:
      "Consolidates command-line tooling under `@mailquilt/editor-cli` so Mailquilt Editor ships as 7 focused MIT packages.",
    tag: "@mailquilt/editor-cli@1.0.0",
    title: "Dedicated CLI package and 7-package workspace",
    version: "editor-cli 1.0.0",
  },
  {
    dateDisplay: "December 17, 2026",
    dateIso: "2026-12-17",
    dateShort: "Dec 17, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "`@mailquilt/renderer` replaced `mjml-browser` and `cheerio` with a direct email HTML compiler (`compile-html.ts`, lazy-loaded chunk), leaving `@mailquilt/core` (which uses `valibot`) as its only runtime dependency.",
            lead: "Direct HTML compiler (no MJML)",
          },
          {
            detail:
              "`@mailquilt/editor` replaced CodeMirror 6 with a strict-CSP code editor (`html-code-editor.ts`) and replaced `postcss-selector-parser` with a native CSS Selectors L4 parser.",
            lead: "No CodeMirror or postcss dependencies",
          },
          {
            detail:
              "`@mailquilt/templates` rebuilt its catalog natively in Format `v7` with 24 Starter emails and 20 composable Saved Rows across 6 categories, pure `applyBrand()` hydration, and stream-aware Merge Tag catalogs.",
            lead: "Rebuilt Format v7 template catalog",
          },
          {
            detail:
              "Cut published package sizes across the workspace by 6.5× unpacked (5.4× tarball) via direct rendering, JSON Schema `$defs` deduplication (`591.5 KB → 23.8 KB`), lazy subsystem chunks, and minified output.",
            lead: "6.5× smaller unpacked packages",
          },
        ],
        label: "Highlights",
      },
      {
        items: [
          {
            detail:
              "Added `createEditorController()` in `@mailquilt/core/controller`, `createRichTextSession()` in `@mailquilt/editor/prosemirror`, synchronous `createRenderer()` / `renderPreview()` in `@mailquilt/renderer`, `htmlToRichText()` / `htmlToHeadingText()` in `@mailquilt/importers`, 12 `::part(...)` targets, 4 new slots, and Custom Blocks v2 `group`, `when`, and async `actions`.",
            lead: "Headless editor controller & ProseMirror kit",
          },
          {
            detail:
              "Added `sampleValues` to `renderEmail()`, typed `MailquiltError` / `LoadErrorCode`, `malformed-merge-tag`, `placeholder-link`, `style-too-large`, `subject` validation, multilingual `vague-link-text` across all 8 locales, and 9 new offline client compatibility advisories.",
            lead: "Expanded Check Mode QA",
          },
          {
            detail:
              '`<mailquilt-editor>` and `<mailquilt-shell>` mirror UI chrome to `dir="rtl"` for Arabic and Hebrew locales while keeping email canvas direction isolated.',
            lead: "RTL chrome mirroring",
          },
          {
            detail:
              "Unified light and dark theme hierarchy with 3-tier dark elevation, MIT Hugeicons icon set, custom Color Picker popover/sheet, Media Library folder sidebar, and floating `<mailquilt-shell>` refusal notices.",
            lead: "Visual system, Color Picker & Media Library sidebar",
          },
        ],
        label: "Added",
      },
      {
        items: [
          {
            detail:
              "Renamed `<mail-quilt>` → `<mailquilt-editor>`, `<mail-quilt-shell>` → `<mailquilt-shell>`, and classes/events to `MailquiltEditor`, `MailquiltShell`, `MailquiltChangeEvent`, and `MailquiltErrorEvent`.",
            lead: "Single-word Mailquilt naming",
          },
          {
            detail:
              "Dropped `@mailquilt/react` in favor of using `<mailquilt-editor>` directly in React 19 with type-only `@mailquilt/editor/react`; renamed 6 `on*` host callbacks (`saveRow`, `updateSyncedRow`, `createComment`, `replyToComment`, `resolveComment`, `deleteComment`) so React 19, Vue 3, and Svelte 5 bind directly without `useRef`.",
            lead: "Removed @mailquilt/react & renamed on* callbacks",
          },
          {
            detail:
              "Removed Style Mode (`Edit | Style | Check` → `Edit | Check`) and moved Email style controls into Edit Mode's Email Inspector, with `hideEmailStyle` for brand-locked hosts.",
            lead: "Unified Edit & Check modes",
          },
          {
            detail:
              "Removed `<mailquilt-shell>`'s multi-format `importEmail` dialog — convert external formats with `@mailquilt/importers` and pass the resulting document as `value`.",
            lead: "Removed Shell importEmail dialog",
          },
        ],
        label: "Breaking",
      },
      {
        items: [
          {
            detail:
              "Switched `<mq-isolated-html>` to constructable `CSSStyleSheet` (zero `style-src 'unsafe-inline'` violations on the editor canvas), hardened CSS `url()` sanitization with a quote-aware linear scanner, guarded against circular collaboration payloads, and closed `readOnly` / `hideEmailStyle` leaks.",
            lead: "Strict CSP, sanitization & readOnly hardening",
          },
        ],
        label: "Fixed",
      },
    ],
    id: "v1-0-0",
    summary:
      "First stable release across `@mailquilt/editor`, `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/templates`, `@mailquilt/importers`, and `@mailquilt/ai`.",
    tag: "@mailquilt/editor@1.0.0",
    title:
      "Direct email HTML compiler, Format v7 templates, and stable 1.0 API",
    version: "1.0.0",
  },
  {
    dateDisplay: "December 14, 2026",
    dateIso: "2026-12-14",
    dateShort: "Dec 14, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Exported `loadOperations()`, `validateOperation()`, and `loadHtmlOperations()` in `@mailquilt/core` using the same Valibot schemas and URL-scheme checks as local Commands.",
            lead: "Validated remote Operations",
          },
          {
            detail:
              'Added `applyRemote()` so peer Operations apply atomically without polluting local undo history; `subscribe()` passes `{ origin: "local" | "remote" | "undo" | "redo" }` to prevent sync echo loops.',
            lead: "Atomic applyRemote() & ChangeMeta",
          },
          {
            detail:
              "Added `setPresence()`, `mq-presence`, threaded comment contracts (`comments`, `createComment`, `replyToComment`, `resolveComment`, `deleteComment` — originally `onCreateComment`, `onReplyComment`, `onResolveComment`, `onDeleteComment`), and `richTextPlugins` for attaching `y-prosemirror` with zero bundled CRDT weight.",
            lead: "Presence, comments & ProseMirror seam",
          },
        ],
        label: "Added",
      },
    ],
    id: "v0-11-0",
    summary:
      "Adds opt-in real-time multiplayer presence, threaded review comments, and remote Operations while leaving transport and CRDT choices to the Host app.",
    tag: "@mailquilt/editor@0.11.0",
    title: "Multiplayer presence, threaded comments, and remote Operations",
    version: "0.11.0",
  },
  {
    dateDisplay: "December 13, 2026",
    dateIso: "2026-12-13",
    dateShort: "Dec 13, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Split HTML code editor and sandboxed live preview (`Desktop` / `Phone`, `Light` / `Darken` / `Invert`), resizable seam, Gmail 102 KB byte gauge, Check Studio support, and lossless `previousBlocks` revert.",
            lead: "Opt-in Full HTML mode (allowHtmlMode)",
          },
          {
            detail:
              "New `@mailquilt/importers` package converting Unlayer JSON, Beefree JSON, MJML, and raw HTML into validated Format `v7` `BlocksDocument`s with structured conversion warnings.",
            lead: "@mailquilt/importers package",
          },
        ],
        label: "Added",
      },
      {
        items: [
          {
            detail:
              "`value` and `mq-change` accept and emit `EmailDocument` (`BlocksDocument | HtmlDocument`); narrow with `isBlocksDocument()` or `isHtmlDocument()` when reading `doc.rows`.",
            lead: "Format v7 EmailDocument union",
          },
        ],
        label: "Breaking",
      },
    ],
    id: "v0-10-0",
    summary:
      "Introduces Format `v7` with raw `HtmlDocument` support alongside Blocks, an opt-in split HTML workspace, and dedicated template importers.",
    tag: "@mailquilt/editor@0.10.0",
    title: "Format v7 HtmlDocument, Full HTML mode, and @mailquilt/importers",
    version: "0.10.0",
  },
  {
    dateDisplay: "December 8, 2026",
    dateIso: "2026-12-08",
    dateShort: "Dec 8, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Added Row and Block display conditions, repeating Row loops, grouped Merge Tags with fallbacks, `mergeTagSyntax` (`handlebars`, `liquid`, `jinja`, `mailchimp`, or custom), and Check Studio Personas.",
            lead: "Conditions, loops & multi-ESP syntax",
          },
          {
            detail:
              "Added `Open | Design | All` lock protection on Rows and Blocks (`canLock`, `canUnlock`) plus shared Synced Rows with `Update all` and `Detach copy`.",
            lead: "Template locks & Synced Rows",
          },
          {
            detail:
              "Added `settings.direction`, per-locale `translations`, `availableLocales` top-bar switcher, Arabic (`ar`) and Hebrew (`he`) UI locales, and `translateEmail()` in `@mailquilt/ai`.",
            lead: "RTL emails & multi-language translations",
          },
        ],
        label: "Added",
      },
    ],
    id: "v0-9-0",
    summary:
      "Introduces Format `v6` with conditional rendering, repeating Row loops, template governance locks, Synced Rows, RTL emails, and translation variants.",
    tag: "@mailquilt/editor@0.9.0",
    title:
      "Dynamic emails, governance locks, Synced Rows, and RTL translations",
    version: "0.9.0",
  },
  {
    dateDisplay: "December 8, 2026",
    dateIso: "2026-12-08",
    dateShort: "Dec 8, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Added `Light | Darken | Invert` dark-mode inbox previews, `brand` guardrails (colors, fonts, disallowed words, allowed link domains, size cap) with 1-click undoable fixes, collapsible Can I email advisories, async `checkLinks`, and custom `checkRules`.",
            lead: "Check Studio & Dark-Mode Simulator",
          },
          {
            detail:
              "Shipped `en`, `es`, `fr`, `de`, `pt-BR`, and `ja` under `@mailquilt/editor/locales` with tree-shakable subpath exports, `getLocale()` BCP 47 lookup, CLDR plural rules, and zero SSR side effects.",
            lead: "6 built-in UI locales",
          },
        ],
        label: "Added",
      },
    ],
    id: "v0-8-0",
    summary:
      "Expands Check Mode into a pre-send QA studio and ships tree-shakable built-in editor translations.",
    tag: "@mailquilt/editor@0.8.0",
    title:
      "Check Studio Dark-Mode Simulator, brand guardrails, and 6 UI locales",
    version: "0.8.0",
  },
  {
    dateDisplay: "December 7, 2026",
    dateIso: "2026-12-07",
    dateShort: "Dec 7, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Added 1-file declarative Custom Blocks with auto-generated Inspectors (10 field types) and the built-in live-ticking `countdownBlock`.",
            lead: "defineCustomBlock() & Countdown",
          },
          {
            detail:
              "Added direct inline Table cell editing, opt-in `allowHtmlBlock` with isolated sanitized preview (`<mq-isolated-html>`), Row and Column `backgroundImage` with Outlook VML fallbacks and 3×3 focal point grid, `reverseOnPhone`, and Check Mode editable plain text (`Auto | Custom`).",
            lead: "Table, HTML Block, background images & plain text",
          },
        ],
        label: "Added",
      },
    ],
    id: "v0-7-0",
    summary:
      "Introduces Format `v5` with declarative Custom Blocks, inline Table editing, sanitized HTML Blocks, and VML-backed Row/Column background images.",
    tag: "@mailquilt/editor@0.7.0",
    title:
      "Format v5: Custom Blocks, Table & HTML Blocks, and background images",
    version: "0.7.0",
  },
  {
    compact: true,
    dateDisplay: "December 7, 2026",
    dateIso: "2026-12-07",
    dateShort: "Dec 7, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Added built-in Media Library picker modal (`media` provider) and `pickImage` host override.",
            lead: "Media Library & custom image picker",
          },
          {
            detail:
              "Added `saveRow` (originally `onSaveRow`) callback so users can save any Row from the Row Inspector or Rows list back to the host app's Saved Rows library.",
            lead: "Save Row callback",
          },
          {
            detail:
              "Added opt-in `ai` property (`EditorAiClient`) for floating AI drafting, visual canvas Command diffs, inline text Rewrite, and 1-click Check Auto-fix — zero UI or dependency when omitted.",
            lead: "Opt-in BYO AI assistant",
          },
        ],
        label: "Added",
      },
    ],
    id: "v0-6-0",
    summary:
      "Added built-in Media Library picker modal, Save Row callback, and opt-in BYO AI client with visual canvas diffs, inline text Rewrite, and 1-click Check Auto-fix.",
    tag: "@mailquilt/editor@0.6.0",
    title: "Media Library, Save Row & BYO AI diffs",
    version: "0.6.0",
  },
  {
    compact: true,
    dateDisplay: "December 6, 2026",
    dateIso: "2026-12-06",
    dateShort: "Dec 6, 2026",
    groups: [
      {
        items: [
          {
            detail:
              'Added `preset="simple" | "studio"` featuring a Quiet Sheet canvas, inline `/` slash-command block insertion inside ProseMirror Text Blocks, a floating contextual quick bar, and an on-demand Inspector toggle.',
            lead: 'Simple writing mode (preset="simple")',
          },
          {
            detail:
              "Added imperative `apply()`, `select()`, `getSelection()`, and `subscribeOperations()` methods, plus ProseMirror synchronization for external rich-text Operations without dropping focus or undo history.",
            lead: "Programmatic editor API",
          },
          {
            detail:
              "Published initial versions of `@mailquilt/templates` (16 Starter emails and 16 Saved Rows in Format v4) and CLI tooling (`render`, `check`, and localhost `dev` live editing).",
            lead: "Templates and CLI packages",
          },
        ],
        label: "Added",
      },
    ],
    id: "v0-5-0",
    summary:
      'Shipped `preset="simple" | "studio"` Quiet Sheet writing mode with inline `/` slash commands, imperative `apply()` / `select()` / `subscribeOperations()`, and the first `@mailquilt/templates` and CLI packages.',
    tag: "@mailquilt/editor@0.5.0",
    title: "Simple writing preset & programmatic API",
    version: "0.5.0",
  },
  {
    compact: true,
    dateDisplay: "December 6, 2026",
    dateIso: "2026-12-06",
    dateShort: "Dec 6, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Unified Edit, Style, and Check right panel widths to `300px` (`312px` dock), matched the left rail's `12px` outer margin, locked canvas X/Y position across modes, and removed ~47 KB of dead legacy Selection bar code.",
            lead: "Symmetric Studio v2 geometry",
          },
          {
            detail:
              "Added `--mq-sticky-top` for sticky scroll safety inside `<mailquilt-shell>`, restored active contrast on `Inbox / Plain text / HTML` Check tabs, added a compact `Desktop / Phone` toggle below side-by-side width, and converted the empty-column `+` picker into a `288px` floating popover.",
            lead: "Check mode & sticky scroll fixes",
          },
          {
            detail:
              "Added velocity-based flick dismissal (`> 0.11 px/ms`) and WAAPI snap-back on phone sheets, two-tier Inspector breadcrumbs, recessed contrast tracks, and dark-mode WCAG contrast fixes.",
            lead: "Motion, breadcrumbs & dark-mode audit fixes",
          },
        ],
        label: "Fixed",
      },
    ],
    id: "v0-4-1",
    summary:
      "Unified 300 px docked panel widths, added `--mq-sticky-top` for sticky scroll safety, refined Check mode tabs and phone sheet flick dismissal, and removed ~47 KB of legacy Selection bar code.",
    tag: "@mailquilt/editor@0.4.1",
    title: "Studio v2 layout, Check mode & contrast audit fixes",
    version: "0.4.1",
  },
  {
    compact: true,
    dateDisplay: "December 4, 2026",
    dateIso: "2026-12-04",
    dateShort: "Dec 4, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Published `@mailquilt/core/schema.json` and `/schema/v4.json` (JSON Schema draft 2020-12), Block Box styles (padding, background, border, radius), Column `props`, Phone values (`showOn`, device overrides), and web font declarations.",
            lead: "Format v4 & JSON Schema",
          },
          {
            detail:
              'Launched the unified docked Right Inspector, floating `44px` left rail, the `/` Add panel and between-Block `+` picker in place of the legacy side panel, 1-line `--mq-accent` theming, and `chrome="floating" | "docked"`.',
            lead: "Studio v2 workspace",
          },
          {
            detail:
              'Added Check Mode pre-send QA, built-in dark theme (`theme="dark" | "auto"`), Menu and Video Blocks, Starter emails start screen, `strings` localization, `@mailquilt/editor/vue` and `@mailquilt/editor/svelte` types, and 320 px phone Reflow bottom sheets (WCAG 1.4.10).',
            lead: "Check Mode, dark theme, Blocks & 320 px Reflow",
          },
        ],
        label: "Added",
      },
      {
        items: [
          {
            detail:
              'Removed legacy right side panel, replaced Row `hideOnPhone` with `showOn: "desktop"` (Format `v3` auto-migrates on load), and narrowed `RowProps`, `ColumnProps`, and `BlockType` unions.',
            lead: "Legacy side panel & Format v4 migrations",
          },
        ],
        label: "Breaking",
      },
    ],
    id: "v0-4-0",
    summary:
      "Published Format `v4` and JSON Schema, unified Right Inspector and `44px` left rail, the `/` Add panel and between-Block `+` picker, Check Mode, built-in dark theme, Menu & Video Blocks, web fonts, Starter emails, `strings` i18n, and 320 px phone modal sheets.",
    tag: "@mailquilt/editor@0.4.0",
    title:
      "Format v4, JSON Schema, Studio v2, Check Mode & 320 px Phone Reflow",
    version: "0.4.0",
  },
  {
    compact: true,
    dateDisplay: "November 24, 2026",
    dateIso: "2026-11-24",
    dateShort: "Nov 24, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Upgraded saved format to `v3` with atomic `mergeTag` rich-text nodes, `{{` Merge Tag picker in text and settings fields, and bulleted/numbered Lists (`RichTextList`).",
            lead: "Format v3, Merge Tag picker & Lists",
          },
          {
            detail:
              "Added Social Block (10 networks with dark-mode-safe color and white PNG icons plus `socialIconsUrl`), `uploadImage` button and file drop, Row padding and `stackOnPhone`, Desktop/Phone Preview switch, and clipboard copy/cut/paste + `Ctrl/⌘+D` duplicate for Blocks and Rows.",
            lead: "Social Block, image uploads & clipboard",
          },
          {
            detail:
              "Made the entire email a single Tab stop (ADR 0020), grouped empty-column add buttons into one toolbar, raised Merge Tag focus/outline contrast to 3:1+, and applied Email on Acid 0.3.0 export fixes.",
            lead: "Single-Tab-stop canvas & accessibility",
          },
        ],
        label: "Added",
      },
    ],
    id: "v0-3-0",
    summary:
      "Added atomic Merge Tag nodes and `{{` picker, bulleted/numbered Lists, Social Block with dark-mode-safe icons, `uploadImage` drop handling, clipboard copy/cut/paste, and single-Tab-stop canvas navigation.",
    tag: "@mailquilt/editor@0.3.0",
    title: "Format v3: Merge Tag picker, Lists, Social Block & image uploads",
    version: "0.3.0",
  },
  {
    compact: true,
    dateDisplay: "November 20, 2026",
    dateIso: "2026-11-20",
    dateShort: "Nov 20, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Removed `style-src 'unsafe-inline'` requirements on the Edit canvas, added `--mq-color-scheme` and `--mq-shadow` / `--mq-shadow-small` tokens, and pinned `prosemirror-view` to `~1.42.9` to avoid a WebKit caret-placement regression in `1.43.0`.",
            lead: "Strict CSP canvas & theme tokens",
          },
          {
            detail:
              "Upgraded saved format to `v2` (normalizing legacy URLs and colors), hardened `<mailquilt-shell>` `save-key` persistence with `:unopened` backup preservation, added `canUndo()` / `canRedo()` and structured Command refusal `code`s, and closed WCAG 2.2 AA focus, contrast, and forced-colors audit findings.",
            lead: "Format v2, Shell persistence & WCAG 2.2 AA fixes",
          },
        ],
        label: "Changed",
      },
    ],
    id: "v0-2-0",
    summary:
      "Removed `unsafe-inline` style requirements on the Edit canvas, added `--mq-color-scheme` and shadow tokens, hardened Shell `save-key` persistence, and closed WCAG 2.2 AA focus and forced-colors findings.",
    tag: "@mailquilt/editor@0.2.0",
    title: "Strict CSP canvas, Format v2 & WCAG 2.2 AA audit",
    version: "0.2.0",
  },
  {
    compact: true,
    dateDisplay: "November 17, 2026",
    dateIso: "2026-11-17",
    dateShort: "Nov 17, 2026",
    groups: [
      {
        items: [
          {
            detail:
              "Published `@mailquilt/editor`, `@mailquilt/core`, and `@mailquilt/renderer`: framework-agnostic Web Component editor with drag-and-drop and keyboard editing, ready-made Shell with local `save-key` persistence, schema-validated JSON document model, `--mq-*` theme tokens, and zero-bundler CDN build (`dist/cdn/index.js`).",
            lead: "Initial public release",
          },
        ],
        label: "Added",
      },
    ],
    id: "v0-1-0",
    summary:
      "First public release of the Web Component editor, ready-made Shell with local save/export, schema-validated JSON document model, `--mq-*` theme tokens, and zero-bundler CDN build.",
    tag: "@mailquilt/editor@0.1.0",
    title: "Initial release of Mailquilt Editor",
    version: "0.1.0",
  },
];
