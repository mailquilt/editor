# Mailquilt: architecture and design

This document explains what Mailquilt is for and how it's designed. It's for anyone who wants to understand the project or contribute to it.

- To use the packages, read the [docs](apps/docs/docs).
- Words such as Block, Row, Command and Merge Tag are defined in [`GLOSSARY.md`](GLOSSARY.md).
- The main design decisions, and why they were made, are in [`docs/adr/`](docs/adr).
- Bugs and feature discussions live in [GitHub Issues](https://github.com/mailquilt/editor/issues).

**Status:** Mailquilt is at `1.0.0`, following semantic versioning. Each package's changelog says what a release changed.

## Contents

1. [What Mailquilt is](#1-what-mailquilt-is)
2. [Goals and non-goals](#2-goals-and-non-goals)
3. [How it works](#3-how-it-works)
4. [The document](#4-the-document)
5. [Blocks and settings](#5-blocks-and-settings)
6. [Public API](#6-public-api)
7. [Packages](#7-packages)
8. [What's released](#8-whats-released)
9. [Subsystem design notes](#9-subsystem-design-notes)
10. [Quality and testing](#10-quality-and-testing)
11. [Security](#11-security)
12. [Risks and open questions](#12-risks-and-open-questions)
13. [Versioning and releases](#13-versioning-and-releases)
14. [Open source model](#14-open-source-model)

## 1. What Mailquilt is

Mailquilt is a set of free, MIT-licensed packages for adding a drag-and-drop email editor to any web app. Each app takes as much of it as it needs:

| If you want… | Use |
|---|---|
| A whole editor page, ready-made | The Shell, `<mailquilt-shell>` |
| An extensible email editor inside your own app (Studio or Simple writing preset) | The editor, `<mailquilt-editor>` |
| Server-side rendering, pre-send checking, programmatic generation, or AI/MCP automation | `@mailquilt/core` and `@mailquilt/renderer` |

The editor is a Web Component, so it works directly in React, Vue, Angular, Svelte, or plain HTML without framework wrapper packages (with type-only JSX/template augmentations from `@mailquilt/editor/react`, `@mailquilt/editor/vue`, and `@mailquilt/editor/svelte`). `@mailquilt/core` and `@mailquilt/renderer` are the headless email engine underneath: they run on servers, in CI, and behind AI tools without a DOM, while `<mailquilt-editor>` is designed to be extended through providers, slots, presets and custom Blocks rather than rebuilt from scratch.

Today, people build emails by dragging Blocks into Rows and Columns, from the keyboard, in distraction-free Simple mode (`preset="simple"`), in Full HTML mode (`allowHtmlMode`), through BYO AI visual Command diffs (`@mailquilt/ai`), or via coding agents using `@mailquilt/mcp` and `@mailquilt/cli` (`mailquilt dev`), with starter templates (`@mailquilt/templates`), multi-format importers (`@mailquilt/importers`), dynamic display rules/loops/personas, template governance/locks/RTL/translations, Check Studio (dark-mode simulation, brand guardrails, Can I email advisories, custom rules), Custom Blocks, Media Library, headless extensibility primitives, and opt-in real-time collaboration & review comment primitives all shipped in `1.0.0`.

### Who it's for

- **Developers** building email design into their product.
- **Their users**, such as marketers and founders, who design emails without code.
- **Developers using coding tools** who want agents to create, import, edit, and check Git-tracked JSON emails in their repo via MCP and the CLI, and **anyone** designing and exporting emails in the free Playground.

## 2. Goals and non-goals

### Goals

1. Embed in any framework through one consistent API.
2. Produce HTML that works in the major email clients. The export is checked in Gmail, Apple Mail, Outlook, Yahoo and others through Email on Acid, and the docs list the limits found.
3. Give full visual control, without allowing layouts that email clients can't render.
4. Make AI edits validated, reviewable and undoable.
5. Work for developers through packages, a CLI, a local mode and MCP.
6. Let developers extend the editor without forking it.
7. Keep everything free and self-hostable.

### Non-goals

The editor designs emails. It works alongside whatever sends them, so it doesn't do the following. Sending and lists belong in a separate Mailquilt project, with its own repository.

- Sending, contact lists or audiences
- Campaign analytics or A/B testing
- Paid plans, gated features or a paid hosted tier
- A hosted real-time collaboration service
- Editing or importing React Email code
- Web pages, popups or AMP emails

## 3. How it works

```text
Drag and drop ─┐
Keyboard ──────┤
AI ────────────┼─> Commands ──> Operations ──> "blocks" document ──> renderer ──> HTML
MCP / CLI ─────┤                                    │
Importers ─────┘                                    └──> email checker

HTML mode ─────────────────────> "html" document ───────────────────────> HTML & checker
```

Drag and drop, the keyboard, the path from Commands to HTML, the email checker, AI, MCP, the CLI, Full HTML mode, universal importers (`@mailquilt/importers`), headless extensibility primitives, and real-time collaboration & review primitives are released in `1.0.0`. React Email export (`.tsx`) and sending-service adapters were intentionally dropped to keep Mailquilt focused on email authoring, rendering, and importing.

### Design principles

- **The document is the source of truth.** An email is stored as JSON, not HTML. The HTML is generated from it.
- **Every edit is a Command.** A Command is a request that can be refused. An accepted one produces Operations and is one undo step. Undo applies the reverse Operations.
- **Operations are a small, fixed set:** insert, remove, move, set properties, set a Column's width, and set translations. Moving is its own Operation, so real-time collaboration can tell a move from a delete and a new Block.
- **Commands are plain JSON.** Setting properties merges their top-level keys, so a nested value is replaced whole, and `null` removes one where the schema allows it.
- **There's one undo history.** Typing in a Block merges into one undo step until the user pauses or leaves it.
- **`core` and `renderer` need no browser.** They run on a server without a DOM or a UI framework, and a server can render an email without loading any editor code.
- **The interface is written once.** The editor is a Web Component, and each framework wrapper stays thin.
- **Email HTML compilation stays inside `renderer`.** A zero-dependency direct compiler (`compile-html.ts`) emits the table, Outlook MSO/VML, and responsive CSS markup on servers and in browsers alike, loaded lazily only for Check and export.
- **The canvas doesn't run the email HTML compiler.** It's a fast Lit view, while Check shows the real exported HTML in a sandboxed iframe. Both get each Block's styles from one shared function.
- **Documents are versioned.** Every saved format has a version, and older versions are migrated as they load.
- **Layouts are constrained.** Rows, Columns and Blocks only allow layouts that email clients can render.

## 4. The document

An email is an `EmailDocument` (`BlocksDocument | HtmlDocument`, currently Format `v7`):

```ts
type EmailDocument = BlocksDocument | HtmlDocument;

type BlocksDocument = {
  kind: "blocks";
  version: 7;
  settings: EmailSettings;
  rows: Row[];
  translations?: Record<string, TranslationVariant>;
};

type HtmlDocument = {
  kind: "html";
  version: 7;
  html: string;
  settings: HtmlEmailSettings;
  previousBlocks?: BlocksDocument;
};

type EmailSettings = {
  width: number;
  backgroundColor: string;
  fontFamily: string;
  preheader?: string;
  language?: string;
  direction?: "ltr" | "rtl";
  mergeTagSyntax?: BuiltinMergeTagSyntax;
  plainText?: string;
  style?: EmailStyle;
  fonts?: WebFont[];
};

type Row = {
  id: string;
  props: RowProps;
  columns: Column[];
};

type Column = {
  id: string;
  width: number; // A percentage. A Row's Column widths add up to 100.
  props: ColumnProps;
  blocks: Block[];
};

// One shape for each Block type, whose `props` are that type's.
type Block = {
  [Type in BlockType]: { id: string; type: Type; props: BlockProps[Type] };
}[BlockType];
```

The [document format reference](apps/docs/docs/document-format.mdx) lists every Block's props and the published JSON Schema (`/schema/v7.json`).

### Rules

- **IDs are stable and unique,** which AI diffs, review comments, and real-time collaboration rely on.
- **`kind` distinguishes `"blocks"` and `"html"` documents** (Full HTML Mode, shipped in Format `v7`).
- **A Row has 1 to 4 Columns,** chosen from preset layouts such as equal widths or ⅓ + ⅔. Columns can't be resized by dragging.
- **A Column can be empty.** Moving its last Block out leaves it in place until the Row's layout changes.
- **Text and Heading Blocks store limited ProseMirror JSON** ([ADR 0001](docs/adr/0001-store-rich-text-as-limited-json.md)). A Heading has a level from 1 to 3, and exports as one heading however many lines it has.
- **Links are limited** to `http:`, `https:`, `mailto:`, `tel:` and Merge Tags such as `{{cta_url}}`, so a link can't run code. Image URLs are limited to `http:`, `https:` and Merge Tags.
- **An Image without a URL** shows a placeholder on the canvas and is left out of the export. An Image needs alt text before it can have a link, because alt text is all that can name that link.
- **Documents that can't be trusted are refused, never repaired:** malformed ones, unknown Block types and versions newer than the package supports. Nothing changes them, so a host's auto-save can't overwrite the original.
- **Whatever loads also exports,** so values follow what `@mailquilt/renderer` accepts. Colors are `#rgb`, `#rrggbb`, `rgb()` or `rgba()`—except Button `backgroundColor` and Email style `buttonBackgroundColor`, which use `solidColorSchema` and refuse `rgba()` because email buttons paint solid fills across table and VML layers—the email width is a whole number of pixels up to 1200, and a Column is at least 1% wide. A language set by a Command must be a code such as `en` or `pt-BR`, or one Merge Tag as its whole value, such as `{{language}}`. A saved one loads whatever it is, so the email can still be opened and fixed, and the renderer escapes it.

## 5. Blocks and settings

| | Shipped (`1.0.0`, Format `v7`) |
|---|---|
| **Layout** | Rows (1–4 Columns from preset layouts, `stackOnPhone`, `reverseOnPhone`, Display Conditions, Repeating Loops, Locks, Synced Rows) |
| **Blocks** | Text (with Lists), Heading, Image (with Decorative image), Button, Divider, Spacer, Social, Menu, Video, Table, opt-in sanitized HTML, Custom Blocks (`defineCustomBlock`, including built-in `countdownBlock`) |
| **Settings** | Alignment, colors, font size, sizes, links and alt text. Email width, background, font, preheader, language, `direction` (`ltr`/`rtl`), `mergeTagSyntax`, custom `plainText`, Email style, web fonts, and multi-language `translations`. Padding, background, Row/Column background images (CSS + VML), borders, corners, Column vertical alignment, showing on all devices / desktop only / phones only, and Phone values for alignment, font size, padding, Spacer height, and Image width |

Settings are defined as data (`SettingsField`, using `labelId` and `invalidMessageId` for `strings.ts`) and drawn by the docked Right Inspector (and bottom sheets on phones):

```ts
{
  type: "color",
  key: "backgroundColor",
  labelId: "field.backgroundColor",
  invalidMessageId: "invalid.color",
}
```

### How a Block is defined

A Block's definition is split across packages, so a server can render an email without loading editor code:

| Package | Part of the definition |
|---|---|
| `core` | Type, label, defaults, schema, settings fields and checks |
| `renderer` | Email output |
| `editor` | Canvas view |

Hosts define custom Blocks in one file with `defineCustomBlock()` (`customBlocks` on `<mailquilt-editor>`, `<mailquilt-shell>`, `renderEmail()`, `@mailquilt/ai`, and `@mailquilt/mcp`).

## 6. Public API

The [quick start](apps/docs/docs/quick-start.mdx) has complete examples. In short:

### The `<mailquilt-editor>` element

With a bundler, import `@mailquilt/editor`. Without one, such as in Rails, Laravel or plain HTML, load the CDN build by its full path:

```html
<mailquilt-editor id="builder"></mailquilt-editor>
<script type="module">
  import "https://cdn.jsdelivr.net/npm/@mailquilt/editor@1.0.0/dist/cdn/index.js";

  const builder = document.querySelector("#builder");
  builder.addEventListener("mq-change", (event) => save(event.detail.document));
  builder.addEventListener("mq-error", (event) => showError(event.detail.reason));
  builder.value = savedDocument;

  const html = await builder.exportHtml();
</script>
```

- **`value`** sets the email. A document with the same content as the last one the editor received or sent is ignored, even if it was cloned or its keys were reordered. So a host can pass each change straight back without wiping undo or losing the cursor. Any other document loads and clears undo, and `undefined` or `null` empties the editor.
- **Only pass back the latest document.** An earlier one counts as different, and loads. A host that saves to a server shouldn't set `value` from each response, because a late response would replace newer typing.
- **`mq-change`** fires after each change, with the new document. The `mq-` prefix keeps it apart from the native `change` event of inputs.
- **`mq-error`** fires when a document is refused, and nothing changes. `event.detail.reason` says why. It fires just after the code that set `value` finishes, so add the listener before setting `value`.
- **`exportHtml()`** returns the email's HTML, loading the built-in direct email HTML compiler lazily the first time it's called.
- **`uploadImage`, `mergeTags` and `socialIconsUrl`** are optional properties for what the Host app supplies: a function that uploads an image to its own storage, its list of Merge Tags, and where the Social Block's icons are served from.

### The Shell

`<mailquilt-shell>` is a ready-made editor page: the editor with a header, Import and Export, and messages. It takes the same `value`, events and `exportHtml()` as `<mailquilt-editor>`, plus `heading`, `actions` to choose its buttons, and `save-key` to keep the email in the browser. The [Shell page](apps/docs/docs/shell.mdx) has the details.

### React and other frameworks

```tsx
<mailquilt-editor
  value={document}
  onmq-change={(event) => setDocument(event.detail.document)}
  onmq-error={(event) => showError(event.detail.reason)}
/>
```

React 19, Vue, Svelte, Solid, and Angular all use `<mailquilt-editor>` and `<mailquilt-shell>` directly, with zero framework wrapper packages to maintain. `@mailquilt/editor/react`, `@mailquilt/editor/vue`, and `@mailquilt/editor/svelte` provide type-only JSX/template declarations. In SSR frameworks, import `@mailquilt/editor` inside a client-only effect or component so the server renders an empty `<mailquilt-editor>` placeholder.

### Without the editor

```ts
import { createEditor } from "@mailquilt/core";
import { renderEmail } from "@mailquilt/renderer";

const editor = createEditor({ document });
editor.apply({ type: "updateBlockProps", blockId: "abc", props: { alt: "Company logo" } });
const html = await renderEmail(editor.getDocument());
```

## 7. Packages

```text
mailquilt/
├── apps/
│   └── docs/                # The website: landing page, docs and Playground
└── packages/
    ├── core/                # The document, Commands, Operations, undo and migrations
    ├── renderer/            # Document → email-client HTML & plain text (zero third-party deps)
    ├── editor/              # <mailquilt-editor> and <mailquilt-shell>, plus a CDN build and React/Vue/Svelte types
    ├── importers/           # Pure TS importers for Unlayer, Beefree, MJML, and raw HTML
    ├── templates/           # Optional MIT starter emails and Saved Rows (zero runtime deps)
    ├── ai/                  # Optional BYO AI engine (validated Command diffs, zero API keys)
    ├── mcp/                 # Standalone stdio MCP server backed by core and renderer
    ├── cli/                 # CLI: render, check, mcp, and localhost mailquilt dev
    ├── install-checks/      # Installs the packed packages in fresh projects and tests them
    └── typescript-config/   # Shared tsconfig files
```

Framework wrapper packages are intentionally omitted: `<mailquilt-editor>` and `<mailquilt-shell>` are used directly in React, Vue, Angular, and Svelte, with type-only JSX/template augmentations shipped from `@mailquilt/editor/react`, `@mailquilt/editor/vue`, and `@mailquilt/editor/svelte`.

### Dependency rules

- `core` has no DOM, UI framework or app dependencies.
- `renderer` depends only on `core` (zero third-party runtime dependencies).
- `editor` depends on `core` and `renderer`, and loads the direct HTML compiler lazily only when Check or export needs it.
- `packages/*` runtime code never imports from `apps/*`. Test-only exceptions (`packages/editor/test/keyboard-page.test.ts`, `packages/install-checks/prepare.ts`, and `packages/install-checks/tests/` specs for CDN, plain JS, save, React, Vue, Angular, Svelte, and starter-email) read files from `apps/docs` to copy and verify docs and examples against the code, with matching `inputs` in `packages/editor/turbo.json` and `packages/install-checks/turbo.json`.
- `ai` and `importers` depend on `core`; `ai` holds no API keys and requires no AI provider.

### Technology

| Area | Choice |
|---|---|
| Monorepo | pnpm workspaces and Turborepo |
| Language | TypeScript, strict |
| Editor | A Lit Web Component in Shadow DOM ([ADR 0002](docs/adr/0002-build-the-editor-with-lit-in-shadow-dom.md)) |
| Rich text | ProseMirror ([ADR 0003](docs/adr/0003-edit-text-with-prosemirror-directly.md)) |
| Drag and drop | The editor's own pointer events |
| Validation | Valibot |
| Email output | Zero-dependency HTML and plain-text renderer (`@mailquilt/renderer`) |
| Builds | tsdown |
| Docs and Playground | Blume |
| Tests | Vitest and Playwright |
| Linting and formatting | Ultracite, with Oxlint and Oxfmt |
| Versioning | Changesets |

Ultracite's framework rules are set per package, because the rules of different frameworks can conflict.

## 8. What's released

- The packages `core`, `renderer`, `editor` (with a CDN build and typed React, Vue, and Svelte bindings), `importers` (Unlayer JSON, Beefree JSON, MJML, and raw HTML), `templates` (24 Starter emails and 20 Saved Rows), `mcp` (standalone stdio MCP server with 9 tools including `import_email`), `cli` (`import`, `render`, `check`, `mcp`, and localhost `mailquilt dev`) and `ai` (BYO model engine backed by `core` schemas), plus React, Vue, Angular and Svelte tested in `install-checks` with types for the element
- Opt-in Multiplayer & Review primitives (staying cleanly on Format `v7` with zero bundled CRDT dependency): validated `applyRemote()` on `Editor`, `HtmlEditor`, `<mailquilt-editor>`, and `<mailquilt-shell>` without touching local undo history or focus, `ChangeMeta.origin` on `subscribe()` / `subscribeOperations()`, `loadOperations()` / `loadHtmlOperations()` / `validateOperation()` for untrusted network payloads, live collaborator presence (`presence`, `setPresence()`, `clearPresence()`, `mq-presence`, top-bar avatar stack + Collaborators popover + WCAG-contrasted canvas peer pills), host-owned threaded review comments (`comments`, `currentUser`, `createComment`, `replyToComment`, `resolveComment`, `deleteComment`, desktop margin pins, floating/docked Comments card, phone sheets), and `richTextPlugins` ProseMirror (`y-prosemirror`) seam
- Format `v7` (`EmailDocument = BlocksDocument | HtmlDocument`, `/schema/v7.json` `oneOf` alongside frozen `v4`–`v6`) and opt-in Full HTML Mode (`allowHtmlMode`, lazy-loaded HTML code editor + live sandboxed split preview, Gmail 102 KB byte gauge, anchored `HTML settings`, Check Studio support, safe `Blocks ↔ HTML` switching with lossless `previousBlocks` restore or `importHtml` conversion)
- 1-file declarative Custom Blocks API (`defineCustomBlock`, `customBlocks`, 10 plain-label `PublicSettingsField` variants, dynamic `renderCanvas`, SSR `renderHtml`/`renderText`/`check`, automatic `@mailquilt/ai` and `@mailquilt/mcp` schema discovery), plus the built-in `countdownBlock` (`BUILTIN_CUSTOM_BLOCKS`)
- Table Block (inline cell editing, row/column controls, header/striped styles), opt-in sanitized HTML Block (`allowHtmlBlock`, `sanitizeEmailHtml`, nested Shadow DOM isolation), Row and Column background images (CSS + Outlook VML), reversing stacked Columns on phones (`reverseOnPhone`), expanded Phone values (`align`, Spacer `height`, Video & Table `fontSize`), and editable custom plain text (`settings.plainText`) in Check
- Opt-in Visual AI Command Diffs (`ai` property): floating bottom AI command bar (drafting empty emails, iterative edits, and matching brand styles), paper-native per-Block/Row visual diffs with 1-undo-step commits, inline text Rewrite in the format bar, and 1-click Auto-fix on fixable Check Problems (zero UI or runtime dependency when unset)
- Pluggable Media Library picker modal (`media` provider with search, folders, pagination and upload) and `pickImage` host override across Image Blocks, Video thumbnails, empty Image placeholders and Simple mode's quick bar
- Save Row from the editor (`saveRow` callback) in the Row Inspector and Rows list
- Simple writing mode (`preset="simple"`) with a distraction-free canvas, inline `/` slash command block insertion in text, floating contextual quick bar, on-demand Right Inspector toggle, and `Simple | Studio` switcher
- Programmatic `<mailquilt-editor>` and `<mailquilt-shell>` API (`apply()`, `select()`, `getSelection()`, `subscribeOperations()`, `SelectionTarget`) with live `TextBlockView` Operation reconciliation
- Text (with one-level bulleted and numbered Lists), Heading, Image (with Decorative image), Button, Divider, Spacer, Social, Menu, Video, Table, opt-in HTML and Custom (including Countdown) Blocks
- Rows of 1 to 4 Columns, from preset layouts, with padding, background, and settings to show on all devices, desktop only or phones only, or keep Columns side by side on phones
- Two Modes: Edit (with Email style in the Right Inspector) and Check, with a floating left rail, a docked Right Inspector, and full editing on phones (meeting WCAG 2.2 AA including 1.4.10 Reflow)
- Email style (page and email colors, heading and body fonts including web fonts from the Host app, text sizes and button corners)
- Fuller settings for every Block, Row and Column: padding, background, borders, corners, Column vertical alignment, showing on one device, and Phone values for font size, padding and Image width
- Drag and drop, with a keyboard path for every drag action
- Copy, cut, paste and duplicate for Blocks and Rows, in one email, between emails and from other apps
- Image upload to the Host app's storage, from the Image settings or by dropping files on the email
- Undo and redo
- Merge Tags as one unit in text, a list of the Host app's Merge Tags (with optional `sample` values and `unsubscribe` flag) that typing `{{` opens in text and in every text or URL setting, and tags kept through rendering, with any `&`, `<` or `>` in them escaped, and a `"` too in a link or image URL
- Starter emails and Saved Rows supplied by the Host app
- Save and load as JSON (format version 7, lossless upgrade from v1–v6), with a published JSON Schema generated from core's checks (`/schema/v7.json` alongside frozen `/schema/v4.json`, `/schema/v5.json`, and `/schema/v6.json`)
- Dynamic Emails, Governance & Global: Multi-ESP Merge Tags (`handlebars`, `liquid`, `jinja`, `mailchimp`, or custom `{ open, close }`) with picker groups and `fallback` values, structured Display Conditions (`condition`) and Repeating Row Loops (`loop`), Check Studio Test Personas (`personas`) and live ESP syntax switching, content/design Template Locks (`lock`, `canLock`, `canUnlock`) and Synced Rows (`syncedRowId`, `updateSyncedRow`), Right-to-Left (`direction: "rtl"`) email authoring & client-tested RTL HTML rendering, and multi-language Translated emails (`translations`, `availableLocales`, `locale`)
- Check Mode: desktop and phone inbox previews, plain-text version (`renderText` / `exportText`), read-only HTML, `checkEmail` Problems with fixes, and sending a test email through a Host app callback
- HTML export, tested in Gmail, Apple Mail, Outlook and other major email clients
- Theme tokens, 1-line `--mq-accent` theming, and a built-in dark theme (`theme="dark"` / `"auto"`)
- All editor English strings in one place (`STRINGS`), replaceable through `strings`, plus 8 shipped UI translations (`@mailquilt/editor/locales`: `en`, `es`, `fr`, `de`, `pt-BR`, `ja`, `ar`, `he`) with tree-shakable per-locale subpaths
- Check Studio & Dark-Mode Simulator (`Light | Darken | Invert`) in Check Mode, Brand Check guardrails (`brand`) with nearest-color/font 1-click atomic fixes, offline Can I email advisories (`compatibility` / collapsible Client notes), opt-in async broken-link checking (`checkLinks`), and custom host rules (`checkRules` / `rules`) across the editor, renderer, CLI, and MCP server
- Host-app controls (`blocks`, `modes`, `chrome`) and Shell header slots (`header-start`, `header-end`)
- An editor that works on a page with a strict Content Security Policy
- In `core`: `canUndo()`, `canRedo()`, and a code for each Command it refuses
- The Shell: a ready-made editor page with Import, Export and messages
- The docs (including sending-service sections in Send an email), the live template gallery (`/templates`), and the Playground

### The docs and the Playground

`apps/docs` is one static site, built with Blume and served from its root. It has the docs, a live visual gallery of all 24 Starter emails and 20 Saved Rows in `@mailquilt/templates`, a page of tested email clients that lists where the export was checked and its known limits, and the Playground: one page where anyone can try the editor. The Playground keeps emails in the browser, imports and exports JSON, and exports HTML. It mounts `<mailquilt-shell>` directly inside React, using `@mailquilt/editor/react` types.

## 9. Subsystem design notes

All major authoring, AI, CLI/MCP, importer, collaboration, and headless extensibility subsystems are shipped in `1.0.0`. The summaries below record their implemented architecture; for usage, read the user docs in `apps/docs/docs/`. _(Intentionally out of scope: React Email `.tsx` export and sending-service adapters.)_

### HTML mode (`allowHtmlMode`)

Three levels of HTML access are shipped:

1. **View code:** read-only generated HTML in Check Mode.
2. **HTML Block (`allowHtmlBlock`):** opt-in sanitized custom HTML inside a `BlocksDocument`, isolated in nested Shadow DOM.
3. **Full HTML mode (`allowHtmlMode`):** Format `v7` `HtmlDocument` edited in a lazy-loaded HTML code editor split view with live sandboxed preview, Gmail 102 KB gauge, and Check Studio.

Switching from Blocks to HTML keeps `previousBlocks` so users can revert losslessly; switching from HTML to Blocks converts via `importHtml` (`@mailquilt/importers`) on a best-effort basis without keeping the two in continuous sync.

### Email style, Merge Tags, and dynamic rules

- **Email style:** Blocks inherit email colors, fonts, sizes, and button corners unless overridden; the renderer inlines values directly for email client compatibility.
- **Merge Tags & ESP syntax:** grouped pickers with inline fallback defaults, compiling to Handlebars, Liquid, Jinja, Mailchimp, or custom `{ open, close }` delimiters.
- **Display rules & loops:** structured Row/Block `condition` and Row `loop` metadata evaluated locally against Test Personas in Check Studio and compiled into clean ESP tags on export.

### Email checker (`checkEmail`)

Runs in the editor's Check Studio, `@mailquilt/renderer`, `@mailquilt/cli`, and `@mailquilt/mcp` across Gmail 102 KB size, WCAG accessibility, Merge Tags, Brand Check guardrails (`brand`), offline Can I email advisories (`compatibility`, `severity: "advisory"`), opt-in host broken-link checks (`checkLinks`), and custom host rules (`checkRules` / `rules`) with atomic multi-command 1-click fixes.

### AI builder (`@mailquilt/ai`)

Provider-agnostic BYO engine (`createAiClient(adapter, options)` + `createFetchAiAdapter("/api/ai")`) with zero vendor SDK dependencies and no keys in browser code: `generateEmail()`, `proposeEdits()` (paper-native visual canvas diffs in one undo step), `rewriteText()`, `extractEmailStyle()`, `fixProblem()`, and `translateEmail()`. Every output is validated through `@mailquilt/core`, preserves Merge Tags, enforces locks, and rejects fabricated image URLs (`unsafe-url`).

### MCP server, CLI, and local live mode (`@mailquilt/mcp`, `@mailquilt/cli`)

`@mailquilt/mcp` exposes 9 sandboxed stdio JSON-RPC 2.0 tools (`list_block_types`, `create_email`, `read_email`, `apply_commands`, `render_html`, `render_text`, `check_email`, `import_email`, `get_preview_url`) backed by `core`, `renderer`, and `importers`.

`@mailquilt/cli` provides `mailquilt import`, `render`, `check`, `mcp`, and localhost-only (`127.0.0.1`) `mailquilt dev` with two-way SSE sync between browser `<mailquilt-shell>` edits and agent MCP file edits.

### Collaboration & review primitives

Mailquilt hosts no collaboration server; instead it exposes CRDT-agnostic primitives on Format `v7`:

```ts
const stop = editor.subscribeOperations((ops, meta) => {
  if (meta.origin !== "remote") transport.send(ops);
});
transport.onMessage((payload) => {
  const loaded = loadOperations(payload);
  if (loaded.ok) editor.applyRemote(loaded.operations);
});
editor.setPresence(user.id, { color: "#2563eb", name: "Ada", target: { blockId: "abc" } });
```

Includes validated `applyRemote()` (leaves local undo/focus intact), live `presence` / `mq-presence`, host-owned threaded `comments`, and `richTextPlugins` (`y-prosemirror`) per Text/Heading Block.

### Extension points

1-file `defineCustomBlock()`, custom `checkRules`, `media` / `pickImage` / `uploadImage`, BYO `ai` client, `importHtml`, 8 built-in UI locales (`@mailquilt/editor/locales`) + `STRINGS`, `preset`, `chrome`, `blocks`, `modes`, `header-start`/`header-end` slots, and full `--mq-*` theme tokens with zero required Mailquilt branding.

## 10. Quality and testing

- **Unit tests (Vitest):** Commands, undo and redo, migrations, the renderer and the editor's key map.
- **Browser tests (Playwright):** drag and drop, the keyboard, undo, settings, export, the Shell, and the docs site/Playground, in Chromium, Firefox and WebKit, with automated accessibility checks.
- **Install checks:** the packed packages are installed in fresh CDN, plain JavaScript, React with Vite, Vue, Svelte, and Angular projects, and tested there.
- **Email clients:** the export is checked in Email on Acid, in Gmail, Apple Mail, iOS Mail, every version of Outlook, Yahoo, AOL and European webmail, in light and dark mode. The docs list the clients, when they were checked, and the known limits.
- **By hand, before each release that adds a Block or changes what the renderer writes:** the same check in Email on Acid, with a fixed set of test emails that use every Block and layout. The docs' page of tested clients then gets the new date.
- **By hand, when touch or text input changes:** typing Japanese in Safari, Firefox and Chrome (automated tests can only simulate it in Chromium), and touch.

[`docs/agents/testing.md`](docs/agents/testing.md) says how tests are written here.

## 11. Security

Pasted content, imported files, links, image URLs, Merge Tags, remote Operations, and AI output are all treated as untrusted.

What's built:

- HTML Block and Custom Block HTML are sanitized through the pure zero-DOM `sanitizeEmailHtml()` allowlist on both canvas and export, and rendered inside an isolated nested Shadow DOM with link navigation blocked. Pasted HTML is read through the text's schema, so it keeps only what a Text or Heading can store, and a link only if its URL is allowed.
- An email that doesn't match the document format is refused, never repaired.
- Links and image URLs are limited to the schemes in [the document's rules](#rules). So are the URLs of a Social Block's links, and the URL an image upload returns.
- A pasted Block or Row is checked as an imported email is, and gets new IDs, so a crafted clipboard can't put in an email anything a saved email couldn't hold.
- The renderer escapes what it writes in one place. Any `&`, `<` or `>` in a Merge Tag is escaped, and a `"` too in a link or image URL. The value a sending service fills a Merge Tag with is the service's to escape.
- Preview runs in a sandboxed iframe, with no scripts.
- Commands from code, AI (`@mailquilt/ai`), and MCP (`@mailquilt/mcp`), and remote Operations via `loadOperations()` / `loadHtmlOperations()` / `applyRemote()` are validated through `@mailquilt/core` exactly like the editor's own.

Planned:

- The Playground never stores or logs anyone's AI keys or prompts.

## 12. Risks and open questions

| Risk | How it's handled |
|---|---|
| Rich text or dragging misbehaves in Shadow DOM | Tested early ([ADR 0002](docs/adr/0002-build-the-editor-with-lit-in-shadow-dom.md)). If text editing fails in a later case, the fallbacks are an iframe canvas, then light DOM |
| The canvas and the exported HTML differ | Preview shows the real export, and tests compare the two |
| Email client quirks, Outlook especially | `@mailquilt/renderer` compiles directly to table-based HTML, VML backgrounds, and MSO conditional comments with zero runtime dependencies. The export is checked in Email on Acid, and the docs list the known limits |
| API changes hurt users | Semantic versioning (`1.x`), versioned documents with lossless upgrades, and clear changelogs |
| AI writes invalid or poor emails | Schemas, validation, previews and a fixed set of test prompts |
| The project is large for one maintainer | Small releases that each work on their own, thin wrappers, and Block definitions that drive the interface |

Ongoing verification items:

- Large-document performance benchmarks and target budgets.
- Real-device touch drag and Japanese IME checks across Safari, Firefox, and Chrome when input handling changes.

## 13. Versioning and releases

- All the published packages share one version, managed with Changesets.
- Starting with `1.0.0`, packages follow semantic versioning: patches fix bugs, minor versions add backwards-compatible features, and major versions mark breaking API or format changes.
- A bad release is fixed by publishing a new version, and deprecating the bad one if needed.
- A release that changes the saved format raises its version once, however many changes it holds. Until the release is published, that version is open on `main`: each pull request extends it, and an email saved from `main` in between isn't supported. The versioning step waits until the release's features are all in, so nothing is published with half the format.
- Each change goes through a short-lived branch and a pull request, with a title that says what's true after it, such as `fix: the Shell keeps a first-time visitor's work`. Pull requests are squashed, so the title becomes the commit.

To release, version on a branch. CI publishes the commit it checked:

```bash
pnpm changeset version   # bumps the versions in package.json and writes the changelogs
# Then, by hand, what names the version or says what's in a release:
# 1. The CDN links. The install checks fail until each one in this file, the
#    docs pages, the READMEs and the skill matches. These are the files:
git grep -l "/@mailquilt/editor@[0-9]" -- PROJECT.md README.md apps/docs/docs "packages/*/README.md" skills
#    The renderer's icon URL has its own version, in the same way, so change
#    `renderer@` in apps/docs/docs/social-icons.mdx too:
git grep -n "/@mailquilt/renderer@[0-9]" -- apps/docs/docs
# 2. The version placeholder in the bug report form, .github/ISSUE_TEMPLATE/bug.yml.
# 3. The accessibility statement, apps/docs/docs/accessibility.mdx: update the
#    release version, scope, and Reflow wording for what shipped.
# 4. The home page, apps/docs/pages/index.astro, and package grid,
#    apps/docs/components/home/packages.astro: verify package descriptions,
#    dependencies, and install examples against the release.
# 5. Bundled CDN dependencies: build the editor first so dist/ is current,
#    then compare the package/version header lines of
#    packages/editor/dist/cdn/THIRD-PARTY-LICENSES.txt against the previous
#    release's published tarball (or tag) and note any lockfile-only bumped
#    bundled dependencies in packages/editor/CHANGELOG.md.
pnpm turbo run build --filter=@mailquilt/editor
git add -A && git commit -m "chore: release"
# Push, open a pull request, and merge it once CI passes.
```

On `main`, CI's `release-pack` and `release` jobs run only for a commit that raised a published package's version (the version pull request's squash merge), once every check has passed. `release` publishes each package whose version isn't on npm yet, with provenance, and pushes a tag for each. Any non-version commit on `main` skips `release-pack` and `release` altogether, even if a prior release failed—later commits never publish an earlier commit's version. If `release` fails after packing, rerun the job on that version commit's run; if npm already received the packages and only `git push --tags` failed, check the remote for each published version's tag and create and push any missing annotated tag on that version commit (a rerun does not tag versions already on npm; the npm packages themselves are unaffected). If checks or `release-pack` fail (for example, because unconsumed changesets remain on the commit), fix `main`, add a changeset that raises a published package's version (the failed version commit already consumed earlier changesets, so `pnpm changeset version` has nothing to bump without one), and recover with a new version pull request once checks pass rather than rerunning or waiting on a later commit.

npm lets the job publish without a token because each package has this repository's `ci.yml` as its trusted publisher, with publishing that skips 2FA turned off.

Once the packages are on npm, three steps are by hand:

- **The CDN example, in Firefox and Safari.** Since `#392`, the install checks already test the packed CDN, plain JavaScript, and save pages in Chromium, Firefox, and WebKit (checks that open no page, and the framework-specific targets, run in Chromium alone). After CI publishes, still open the live served CDN artifact by hand in Firefox and Safari before the docs site moves or the release is announced. Copy `apps/docs/docs/_quick-start/cdn/index.html` and `apps/docs/docs/_quick-start/starter-email.js` into one folder outside the repository, so no copy is committed, and serve it with `npx serve <folder>` or `python3 -m http.server`. Open the page in each browser and check that the editor loads, a change keeps its place after a reload, and Export HTML shows HTML. If it doesn't load, don't move `docs-live` or announce the release. A published version can't be replaced, so fix the cause and release a patch version.
- **The docs site.** The live site is built from the `docs-live` branch, so its docs match the packages on npm. Move the branch to the release commit: `git push origin <release commit>:docs-live`.
- **The GitHub release.** Make one named `Mailquilt <version>`, on the tag `@mailquilt/editor@<version>`, with a line on what the release brings, the install command, links to the docs and the Playground, and each package's changelog entry.

## 14. Open source model

- MIT licensed, with every feature free.
- Supported by optional sponsorships only, such as GitHub Sponsors.
- Issues and discussions live in GitHub Issues.
- The Playground stays cheap to run: a static page with no accounts and no central database.
