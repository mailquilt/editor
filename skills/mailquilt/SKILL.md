---
name: mailquilt
description: "Add Mailquilt Editor's MIT drag-and-drop email editor (<mailquilt-editor> and <mailquilt-shell>) to any web app (React, Vue, Angular, Svelte, or plain HTML), save and render Format v7 JSON (BlocksDocument or HtmlDocument), wire opt-in collaboration & comments (applyRemote, presence, comments, richTextPlugins), Full HTML mode, Unlayer/Beefree/MJML/HTML importers (@mailquilt/importers), Custom Blocks (defineCustomBlock), Dynamic emails (multi-ESP Merge Tags, Conditions, Loops, Personas), Governance/Locks/Synced Rows/RTL/Translations, Check Studio, 8 UI locales, Media Library, Starter emails (@mailquilt/templates), BYO AI (@mailquilt/ai), Editor CLI (@mailquilt/editor-cli), or theme/restyle the editor. Use whenever a task involves Mailquilt Editor or any @mailquilt/* package."
---

# Mailquilt Editor

A standalone suite of 7 MIT-licensed, ES-module packages (Node 22+, Format `v7`, zero runtime or license dependency on the separate Affero GPL-3.0 `mailquilt/mailquilt` sending platform) for embedding a drag-and-drop email editor in any web app — backed by a direct email HTML compiler (no MJML) and verified WCAG 2.2 AA accessibility. The docs at `https://editor.mailquilt.com` are the source of truth: fetch the `.md` copy of the relevant page before writing code rather than relying on memory. This skill gives you the package chooser, routing table, setup order, and mistakes to avoid.

## Pick the package

Check the app's framework and needs before installing anything:

| The app needs | Use | Install |
| --- | --- | --- |
| Whole editor page with Export, Import, messages, optional `save-key` | `<mailquilt-shell>` | `@mailquilt/editor` |
| Embeddable editor inside your own page layout | `<mailquilt-editor>` | `@mailquilt/editor` |
| Plain HTML / Rails / Laravel with no build step | Pinned CDN build (`dist/cdn/index.js`) | Nothing (`<script type="module">`) |
| Server-side HTML, canvas preview, plain text, or `checkEmail()` without a DOM | `renderEmail()`, `renderPreview()`, `createRenderer()`, `renderText()`, `checkEmail()`, `richTextToHtml()`, `socialIconUrl()` | `@mailquilt/renderer` |
| Create, validate, mutate emails, or build a custom headless editor UI | `createEmail()`, `richText()`, `headingText()`, `loadDocument()`, `createEditor()`, tree/clipboard/color helpers, `@mailquilt/core/controller` (`createEditorController()`) | `@mailquilt/core` |
| Import Unlayer JSON, Beefree JSON, MJML, raw HTML, or inline rich text | `importEmail()`, `safeImportEmail()`, `detectImportFormat()`, `htmlToRichText()`, `htmlToHeadingText()`, subpath exports (`./html`, `./mjml`, `./unlayer`, `./beefree`) | `@mailquilt/importers` |
| 24 MIT Starter emails, 20 Saved Rows & brand hydration (zero deps, Format `v7`) | `STARTER_EMAILS`, `SAVED_ROWS`, `applyBrand`, `filterStarters`, `TEMPLATE_MERGE_TAGS`, `TRANSACTIONAL_MERGE_TAGS`, subpath exports (`./starters`, `./rows`, `./merge-tags`, `./brand`, `./catalog`) | `@mailquilt/templates` |
| Opt-in BYO AI inside the editor or `translateEmail()` | `createAiClient(adapter, options)` + `createFetchAiAdapter("/api/ai")` | `@mailquilt/ai` |
| CI checks, imports, renders, or local live editor (`dev`) | `mailquilt-editor` CLI (`render`, `check`, `import`, `dev`) | `@mailquilt/editor-cli` |

`@mailquilt/editor` works directly in React 19, Vue, Angular, Svelte, and plain HTML, with type-only JSX/template augmentations at `@mailquilt/editor/react`, `@mailquilt/editor/vue`, and `@mailquilt/editor/svelte`. Details: [Packages](https://editor.mailquilt.com/docs/packages.md), [Shell](https://editor.mailquilt.com/docs/shell.md).

## Set it up (order of work)

1. **Copy the tested example for the app's framework** rather than wiring from scratch: [HTML, no build step](https://editor.mailquilt.com/docs/html.md), [Quick start](https://editor.mailquilt.com/docs/quick-start.md), [React](https://editor.mailquilt.com/docs/react.md) (typed via `@mailquilt/editor/react`), [Next.js](https://editor.mailquilt.com/docs/nextjs.md), [Vue](https://editor.mailquilt.com/docs/vue.md) (`@mailquilt/editor/vue`), [Svelte](https://editor.mailquilt.com/docs/svelte.md) (`@mailquilt/editor/svelte`), [Angular](https://editor.mailquilt.com/docs/angular.md), or [Shell](https://editor.mailquilt.com/docs/shell.md).
2. **Start from a valid Format `v7` email:** use a saved document, `createEmail()` (one Row with an empty Text Block), `createEmail({ empty: true })` (to open the Starter email start screen), or `@mailquilt/templates`. Both `@mailquilt/core` and `@mailquilt/editor` export `createEmail()`, `createHtmlEmail()`, `richText()`, `headingText()`, and `loadDocument()` so single-package `@mailquilt/editor` installs do not need hand-written Format `v7` JSON.
3. **Store JSON, render HTML at send time:** save `event.detail.document` from `mq-change` (`onmq-change` in React 19, typed as `EmailDocument = BlocksDocument | HtmlDocument`). Generate HTML via `exportHtml()` in the browser or `renderEmail()` on your server: [Render on a server](https://editor.mailquilt.com/docs/render-on-a-server.md).
4. **Validate untrusted JSON before storing or rendering:** call `loadDocument()` (or `loadBlocksDocument()` / `loadHtmlDocument()`). Narrow with `isBlocksDocument()` before calling `createEditor()`.
5. **Wire only the optional features the app needs** using the routing table below — every optional feature renders zero UI when omitted.

## Feature routing table (fetch `.md` before coding)

| Task | Key APIs / props | Read first |
| --- | --- | --- |
| Full properties, events, types, CSP | `<mailquilt-editor>`, `<mailquilt-shell>`, `HostAppProperties` | [api.md](https://editor.mailquilt.com/docs/api.md) |
| Format `v7` schema & Block props | `BlocksDocument`, `HtmlDocument`, `/schema/v7.json` | [document-format.md](https://editor.mailquilt.com/docs/document-format.md) |
| Simple preset, docked chrome, headless top bar, read-only, slots, CSS parts | `preset`, `presets`, `chrome="docked"`, `hideTopBar`, `readOnly`, `blocks` (incl. `"custom:<type>"`), `modes`, `header-start`/`header-end`/`inspector-start`/`inspector-end`/`left-rail-end`/`canvas-empty` | [presets-and-chrome.md](https://editor.mailquilt.com/docs/presets-and-chrome.md) |
| Live imperative edits, history, view state & selection | `apply()`, `applyAll()`, `applyHtml()`, `undo()`, `redo()`, `canUndo`/`canRedo`, `getMode`/`setMode`, `getDevice`/`setDevice`, `getLocale`/`setLocale`, `getPreset`/`setPreset`, `openRows`/`closeRows`/`openInspector`/`openAddPanel`/`closeAddPanel`/`openAi`/`closeAi`/`openComments`/`closeComments`/`openHtmlSwitch`, `exitTextEditing`, `select()`, `mq-selection-change`, `mq-view-change`, `subscribeOperations()`, `subscribeHtmlOperations()` | [programmatic-api.md](https://editor.mailquilt.com/docs/programmatic-api.md) |
| Image upload, Media Library, custom picker | `uploadImage`, `media` (`MediaLibraryProvider`), `pickImage` (takes precedence over `media`) | [upload-images.md](https://editor.mailquilt.com/docs/upload-images.md) |
| 1-file Custom Blocks, conditional fields & async actions | `defineCustomBlock()` (`group`, `when`, `actions`), `customBlocks`, `countdownBlock`, `BUILTIN_CUSTOM_BLOCKS` | [custom-blocks.md](https://editor.mailquilt.com/docs/custom-blocks.md) |
| Build a custom editor UI from core + renderer | `@mailquilt/core/controller` (`createEditorController` with locale & custom data helpers), `getBlockFieldSpecs()`/`resolveBlockStyle()`, `createRenderer()`/`renderPreview({ fragment })`, `htmlToRichText()`, `@mailquilt/editor/prosemirror` (`createRichTextSession`, `mergeTagPicker`, `pastedContent`, `reconcileTextContent`) | [change-emails-in-code.md](https://editor.mailquilt.com/docs/change-emails-in-code.md) |
| Full HTML mode & `Blocks ↔ HTML` | `allowHtmlMode`, `importHtml`, `toHtmlDocument()`, `toBlocksDocument()` | [html-mode.md](https://editor.mailquilt.com/docs/html-mode.md) |
| Unlayer, Beefree, MJML, HTML import | `importEmail()`, `detectImportFormat()`, `importHtml` | [importers.md](https://editor.mailquilt.com/docs/importers.md) |
| Dark-Mode Sim, Brand Check, links, rules | `brand`, `compatibility`, `checkLinks`, `checkRules` | [check-studio.md](https://editor.mailquilt.com/docs/check-studio.md) |
| Multi-ESP Merge Tags, Conditions, Loops, Personas | `mergeTags`, `mergeTagSyntax`, `condition`, `loop`, `personas` | [dynamic-emails.md](https://editor.mailquilt.com/docs/dynamic-emails.md) |
| Locks, Synced Rows, RTL, translated emails | `lock`, `canLock`, `canUnlock`, `updateSyncedRow`, `applySyncedRowUpdate()`, `availableLocales` | [governance.md](https://editor.mailquilt.com/docs/governance.md) |
| Real-time collaboration & review comments | `applyRemote()`, `loadOperations()`, `presence`, `mq-presence`, `comments`, `richTextPlugins` | [collaboration.md](https://editor.mailquilt.com/docs/collaboration.md) |
| 16 built-in UI locales & custom strings | `@mailquilt/editor/locales/*` (`en`, `es`, `fr`, `de`, `pt-br`, `ja`, `ar`, `he`, `it`, `nl`, `pl`, `ko`, `zh-cn`, `zh-tw`, `tr`, `sv`), `getLocale()`, `mergeStrings()`, `strings` | [localization.md](https://editor.mailquilt.com/docs/localization.md) |
| Starter emails & Saved Rows | `STARTER_EMAILS`, `SAVED_ROWS`, `TEMPLATE_MERGE_TAGS`, `saveRow` | [templates.md](https://editor.mailquilt.com/docs/templates.md) |
| Opt-in BYO AI inside editor or `translateEmail()` | `createAiClient(adapter, options)`, `createFetchAiAdapter("/api/ai")`, `editor.ai` | [ai-assistant.md](https://editor.mailquilt.com/docs/ai-assistant.md) |
| Editor CLI (`render`, `check`, `import`, `dev`) | `npx @mailquilt/editor-cli` | [cli.md](https://editor.mailquilt.com/docs/cli.md) |
| Self-hosted Social icons | `socialIconsUrl` on editor & `renderEmail()` (defaults to jsDelivr) | [social-icons.md](https://editor.mailquilt.com/docs/social-icons.md) |
| Server-side Merge Tag filling & ESP overview | `fillMergeTags()`, `fillTextMergeTags()`, escaping matrix | [send-email.md](https://editor.mailquilt.com/docs/send-email.md) |
| Dedicated ESP sending guides | Resend, Amazon SES, SendGrid, Postmark, Nodemailer (`renderEmail`, `renderText`, `checkEmail`, `createRenderer`) | [resend.md](https://editor.mailquilt.com/docs/integrations/resend.md), [aws-ses.md](https://editor.mailquilt.com/docs/integrations/aws-ses.md), [sendgrid.md](https://editor.mailquilt.com/docs/integrations/sendgrid.md), [postmark.md](https://editor.mailquilt.com/docs/integrations/postmark.md), [nodemailer.md](https://editor.mailquilt.com/docs/integrations/nodemailer.md) |

## Mistakes to avoid

- **Passing `{ adapter }` to `createAiClient`:** `createAiClient(adapter, options)` takes `adapter` as its **first positional argument**, not an object property. Keep LLM provider keys on your server proxy (`/api/ai`), never in browser code.
- **Passing `loadDocument().document` straight to `createEditor()` or typing React state as `BlocksDocument`:** Format `v7` uses `EmailDocument = BlocksDocument | HtmlDocument`. Narrow with `isBlocksDocument()` (or use `loadBlocksDocument()`) before `createEditor()`, and type React state as `EmailDocument`.
- **Listening for `mq-error` too late:** attach the listener before setting `value` (not in a later `useEffect`), or initial refusals are missed. In React 19, `onmq-error` on `<mailquilt-editor>` attaches in the same commit as `value`.
- **Setting `value` from stale server save responses:** echoing back the exact `mq-change` document is safe, but an older server response reloads the email and wipes undo. Use `editor.apply()` for live programmatic edits and `editor.applyRemote()` for peer collaboration edits.
- **Treating `checkEmail()` advisories as blocking errors:** when `compatibility: true` is passed, Can I email advisories have `severity: "advisory"`. Filter on `p.severity !== "advisory"` before blocking a send. Also remember `renderText()` throws synchronously while `renderEmail()` / `checkEmail()` reject Promises.
- **Using a short or unpinned CDN URL:** always pin the full path `https://cdn.jsdelivr.net/npm/@mailquilt/editor@<version>/dist/cdn/index.js`.
- **Importing `@mailquilt/editor` during SSR:** In SSR frameworks (Next.js, React Router, TanStack Start, Astro), load `@mailquilt/editor` inside `useEffect` and check `typeof window !== "undefined" && typeof customElements !== "undefined" && customElements.get("mailquilt-editor") !== undefined` before passing object/function props. All host callback props (`saveRow`, `updateSyncedRow`, `createComment`, `replyToComment`, `resolveComment`, `deleteComment`, `uploadImage`, etc.) avoid the `on*` prefix and bind directly in React 19 JSX, Vue 3, and Svelte 5 templates.
- **Sharing one `save-key` across emails or users:** scope it per app, user, and email (for example `my-app:${userId}:${emailId}`) before the Shell opens.
- **Clipping `<mailquilt-editor>` in a small box:** `<mailquilt-editor>` is at least 600 px tall and grows with the email; below 640 px wide it switches to its phone layout with the bottom dock. Use `<mailquilt-shell>` for fixed-height panels.
- **Forgetting CSP rules:** Check Mode needs `style-src 'unsafe-inline'`; `img-src` must allow email image hosts, `https://cdn.jsdelivr.net` (unless `socialIconsUrl` is set), and any presence/comment `avatarUrl` host; CDN builds need `script-src` allowing the trailing-slash `dist/cdn/` folder: [Content Security Policy](https://editor.mailquilt.com/docs/api.md#content-security-policy).

## Restyle the editor

Work in this order and stop as soon as it matches the app:

1. **Layout:** give `<mailquilt-editor>` full content width in normal page flow, or use `chrome="docked"` inside an existing panel: [Fit the editor into your page](https://editor.mailquilt.com/docs/design-your-editor-page.md).
2. **Font and accent:** set `--mq-font-family` and `--mq-accent` (auto-derives the four accent tokens in light and dark themes) on `<mailquilt-editor>` or `<mailquilt-shell>`: [Theme the editor](https://editor.mailquilt.com/docs/theme-the-editor.md), [Theme tokens](https://editor.mailquilt.com/docs/theme-tokens.md).
3. **Dark theme:** set `theme="dark"` or `theme="auto"` (page `color-scheme` doesn't pierce Shadow DOM). Override dark accents via `mailquilt-editor[theme="dark"]` (or `@media (prefers-color-scheme: dark)` for `theme="auto"`) in a stylesheet — never inline `style`, which overrides dark tokens. Keep 4.5:1 contrast on `--mq-color-surface`/`--mq-color-text`, `--mq-color-on-accent`/`--mq-color-accent`, `--mq-color-accent-strong`/`--mq-color-accent-soft`, and `--mq-color-on-tooltip`/`--mq-color-tooltip`.
4. **Slots & CSS parts:** only if tokens aren't enough, style `::part(frame)`, `mailquilt-editor::part(top-bar)` (forwarded as `mailquilt-shell::part(header)` on the Shell), or the remaining 10 editor parts (`workspace`, `canvas`, `left-rail`, `inspector`, `inspector-head`, `inspector-body`, `add-panel`, `rows-list`, `check-panel`, `start-screen`), or slot controls into `header-start`, `header-end`, `inspector-start`, `inspector-end`, `left-rail-end`, or `canvas-empty`: [Presets, chrome & slots](https://editor.mailquilt.com/docs/presets-and-chrome.md), [Shell](https://editor.mailquilt.com/docs/shell.md).

**Don't:** theme the email itself (Email Inspector owns email appearance), reach into Shadow DOM internals, or rebuild internal panels.

**Verify before finishing:** narrow below 640 px and back, drive from the keyboard, check contrast, open Check Mode, and export HTML once.

## More

- Keyboard & screen readers: [keyboard.md](https://editor.mailquilt.com/docs/keyboard.md)
- Tested email clients: [email-clients.md](https://editor.mailquilt.com/docs/email-clients.md)
- Browser migration & QA tools: [Convert Unlayer/Beefree/MJML](https://editor.mailquilt.com/convert), [HTML Email Checker](https://editor.mailquilt.com/tools/email-checker)
- Full docs index: [llms.txt](https://editor.mailquilt.com/llms.txt)
