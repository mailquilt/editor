# @mailquilt/editor

The Mail Quilt drag-and-drop email editor as Web Components: `<mail-quilt>`, an embeddable editor for your own page, and `<mail-quilt-shell>`, a ready-made editor page with Export, Import, messages, and browser saving. Works in any framework or plain HTML.

[![Using the Mail Quilt editor in the Playground: opening the Add panel in Edit mode, reviewing Email style in Style mode, checking Desktop and Phone inbox previews and pre-export checks in Check mode, and switching to Phone view](https://editor.mailquilt.com/editor-demo.gif)](https://editor.mailquilt.com/playground)

Part of the [Mail Quilt](https://editor.mailquilt.com/docs/packages) suite — free, MIT-licensed packages for adding a drag-and-drop email editor to any web app.

## Prerequisites

- **Browsers:** Chrome/Edge 111+, Firefox 121+, Safari 16.4+. Requires a browser DOM (`@mailquilt/editor/strings` and `@mailquilt/editor/locales*` are Node/SSR-safe).
- **ES modules only** (`"type": "module"`). Importing `@mailquilt/editor` has the side effect of registering `<mail-quilt>` and `<mail-quilt-shell>`.
- **Optional peer dependencies:** `react`, `vue`, or `svelte` only if you import the template type augmentations `@mailquilt/editor/react`, `@mailquilt/editor/vue`, or `@mailquilt/editor/svelte`.

## Install

```bash
npm install @mailquilt/editor
```

Or load the self-contained CDN build on a page with no build step (pin the exact version):

```html
<script type="module">
  import "https://cdn.jsdelivr.net/npm/@mailquilt/editor@0.11.0/dist/cdn/index.js";
</script>
```

## Quick start

### Embed `<mail-quilt>` in your own page

```html
<mail-quilt id="email-editor"></mail-quilt>
```

```ts
import "@mailquilt/editor";
import type { MailQuilt } from "@mailquilt/editor";

const editor = document.querySelector<MailQuilt>("#email-editor")!;

// Register mq-error before setting value so a refused initial document is caught
editor.addEventListener("mq-error", (event) => {
  console.error("Document refused:", event.detail.reason);
});

editor.addEventListener("mq-change", (event) => {
  saveEmail(event.detail.document);
});

editor.value = savedEmail;

// Export email-client HTML (loads MJML on first call) and plain text
try {
  const html = await editor.exportHtml();
  const text = editor.exportText();
} catch (error) {
  console.error("Export failed:", error);
}
```

### Drop in a full editor page with `<mail-quilt-shell>`

```html
<div style="height: 100dvh">
  <mail-quilt-shell
    heading="Welcome email"
    save-key="my-app:welcome-email"
  ></mail-quilt-shell>
</div>
```

## Subpath exports & capabilities

- **`@mailquilt/editor`** — Registers `<mail-quilt>` and `<mail-quilt-shell>`, exports `MailQuilt`, `MailQuiltShell`, `STRINGS`, `defineCustomBlock`, `countdownBlock`, `BUILTIN_CUSTOM_BLOCKS`, and all TypeScript types.
- **`@mailquilt/editor/locales` & `@mailquilt/editor/locales/<code >`** — 8 built-in UI locales (`en`, `es`, `fr`, `de`, `pt-br`, `ja`, `ar`, `he`) plus `getLocale(tag)`, tree-shakable and Node/SSR-safe.
- **`@mailquilt/editor/strings`** — `STRINGS` default English dictionary and `MailQuiltStrings` / `PluralStringId` types (Node/SSR-safe).
- **`@mailquilt/editor/react`, `@mailquilt/editor/vue` & `@mailquilt/editor/svelte`** — TypeScript template/JSX augmentations for `<mail-quilt>` and `<mail-quilt-shell>` properties and `mq-*` events.
- **`@mailquilt/editor/custom-elements.json`, `./html-custom-data.json` & `./css-custom-data.json`** — Custom Elements Manifest (v2.1.0) and VS Code HTML/CSS custom data for autocomplete on `<mail-quilt>`, `<mail-quilt-shell>`, all `--mq-*` CSS theme tokens, and `::part(...)` selectors.
- **Host properties & opt-in features:** `theme` (`"light" | "dark" | "auto"`), `chrome` (`"floating" | "docked"`), `preset` (`"studio" | "simple"`), `blocks`, `modes`, `uploadImage`, `media`, `pickImage`, `mergeTags`, `mergeTagSyntax`, `personas`, `starterEmails`, `savedRows`, `saveRow`, `customBlocks`, `allowHtmlBlock`, `allowHtmlMode`, `importHtml`, `importEmail` (Shell), `brand`, `compatibility`, `checkLinks`, `checkRules`, `canLock`, `canUnlock`, `updateSyncedRow`, `availableLocales`, `presence`, `comments`, `currentUser`, `createComment`, `replyToComment`, `resolveComment`, `deleteComment`, `richTextPlugins`, `ai`, `socialIconsUrl`, and `strings`.
- **Programmatic & collaboration methods:** `apply()`, `applyRemote()`, `select()`, `getSelection()`, `setPresence()`, `clearPresence()`, `subscribeOperations()`, plus `mq-change`, `mq-error`, and `mq-presence` events.

## Important defaults and gotchas

- **Add `mq-error` before setting `value`:** `mq-error` fires synchronously/immediately after `value` is refused; listeners added later miss initial load errors.
- **Never set `value` from stale server responses:** Echoing back the exact document from `mq-change` is safe (`isSameDocument()` ignores it), but setting an older snapshot resets undo history and overwrites newer typing. Use `apply()` for live programmatic edits.
- **Give `<mail-quilt>` room to grow:** `<mail-quilt>` is at least 600 px tall and grows with the email; don't clip it inside a small fixed-height container (use `<mail-quilt-shell>` for fixed-height panels). Below 640 px wide it switches to its WCAG 2.2 AA phone layout.
- **Content Security Policy:** Check Mode previews require `style-src 'unsafe-inline'` (emails rely on inline styles); the canvas and `exportHtml()` work without it. See [Content Security Policy](https://editor.mailquilt.com/docs/api#content-security-policy).

## Related packages

- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core) — Document model, Commands, and `createEmail()`.
- [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer) — Server-side HTML/text rendering and `checkEmail()`.
- [`@mailquilt/templates`](https://www.npmjs.com/package/@mailquilt/templates) — 16 MIT Starter emails and 16 Saved Rows.
- [`@mailquilt/importers`](https://www.npmjs.com/package/@mailquilt/importers) — Import Unlayer, Beefree, MJML, and raw HTML.
- [`@mailquilt/ai`](https://www.npmjs.com/package/@mailquilt/ai) — Opt-in BYO AI client for the `ai` property.

[Docs](https://editor.mailquilt.com/docs/quick-start) · [Editor API](https://editor.mailquilt.com/docs/api) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
