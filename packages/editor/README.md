# @mailquilt/editor

The Mailquilt Editor drag-and-drop email editor as Web Components: `<mailquilt-editor>`, an embeddable editor for your own page, and `<mailquilt-shell>`, a ready-made editor page with Export, Import, messages, and browser saving. Works in any framework or plain HTML.

[![Using the Mailquilt Editor 1.0 interface: opening the Add panel, editing Email style colors and button corners in the Email Inspector, inspecting Desktop and Phone inbox previews with Dark-Mode Simulation and pre-export checks in Check mode, and switching to Phone view](https://editor.mailquilt.com/editor-demo.gif)](https://editor.mailquilt.com/playground)

Part of the standalone MIT [Mailquilt Editor](https://editor.mailquilt.com/docs/packages) suite: a Web Component email editor, direct email HTML compiler (no MJML), and WCAG 2.2 AA tested ([accessibility statement](https://editor.mailquilt.com/docs/accessibility)) for any web app.

## Prerequisites

- **Browsers:** Chrome/Edge 111+, Firefox 121+, Safari 16.4+. Requires a browser DOM (`@mailquilt/editor/strings`, `@mailquilt/editor/locales*`, and `@mailquilt/editor/prosemirror` are Node/SSR-safe).
- **ES modules only** (`"type": "module"`). Importing `@mailquilt/editor` has the side effect of registering `<mailquilt-editor>` and `<mailquilt-shell>`.
- **Optional peer dependencies:** `react`, `vue`, or `svelte` only if you import the template type augmentations `@mailquilt/editor/react`, `@mailquilt/editor/vue`, or `@mailquilt/editor/svelte`.

## Install

```bash
npm install @mailquilt/editor
```

Or load the self-contained CDN build on a page with no build step (pin the exact version):

```html
<script type="module">
  import "https://cdn.jsdelivr.net/npm/@mailquilt/editor@1.0.0/dist/cdn/index.js";
</script>
```

## Quick start

### Embed `<mailquilt-editor>` in your own page

```html
<mailquilt-editor id="email-editor"></mailquilt-editor>
```

```ts
import "@mailquilt/editor";
import type { MailquiltEditor } from "@mailquilt/editor";

const editor = document.querySelector<MailquiltEditor>("#email-editor")!;

// Register mq-error before setting value so a refused initial document is caught
editor.addEventListener("mq-error", (event) => {
  console.error("Document refused:", event.detail.reason);
});

editor.addEventListener("mq-change", (event) => {
  saveEmail(event.detail.document);
});

editor.value = savedEmail;

// Export email-client HTML (loads the direct HTML renderer on first call) and plain text
try {
  const html = await editor.exportHtml();
  const text = editor.exportText();
} catch (error) {
  console.error("Export failed:", error);
}
```

### Drop in a full editor page with `<mailquilt-shell>`

```html
<div style="height: 100dvh">
  <mailquilt-shell
    heading="Welcome email"
    save-key="my-app:welcome-email"
  ></mailquilt-shell>
</div>
```

## Subpath exports & capabilities

- **`@mailquilt/editor`:** Registers `<mailquilt-editor>` and `<mailquilt-shell>`, exports `MailquiltEditor`, `MailquiltShell`, `STRINGS`, core document helpers (`createEmail`, `createHtmlEmail`, `loadDocument`, `loadBlocksDocument`, `loadHtmlDocument`, `isBlocksDocument`, `isHtmlDocument`, `richText`, `headingText`, `defineCustomBlock`, `countdownBlock`, `BUILTIN_CUSTOM_BLOCKS`), and all TypeScript types.
- **`@mailquilt/editor/locales` & `@mailquilt/editor/locales/<code>`:** 16 built-in UI locales (`en`, `es`, `fr`, `de`, `pt-br`, `ja`, `ar`, `he`, `it`, `nl`, `pl`, `ko`, `zh-cn`, `zh-tw`, `tr`, `sv`) plus `getLocale(tag)` and `mergeStrings(base, overrides?)`, tree-shakeable and Node/SSR-safe.
- **`@mailquilt/editor/strings`:** `STRINGS` default English dictionary and `MailquiltStrings` / `PluralStringId` types (Node/SSR-safe).
- **`@mailquilt/editor/prosemirror`:** Turnkey, zero-Lit, Node/SSR-safe ProseMirror rich-text kit (`createRichTextSession`, `createTextSchema`, `cleanRichTextJson`, `createRichTextCommands`, `mergeTagsFromText`, `mergeTagPicker`, `pickerOf`, `pickMergeTag`, `pastedContent`, `reconcileTextContent`, `LIST_FORMATTING`) for custom editors without loading `<mailquilt-editor>`.
- **`@mailquilt/editor/react`, `@mailquilt/editor/vue` & `@mailquilt/editor/svelte`:** TypeScript template/JSX augmentations for `<mailquilt-editor>` and `<mailquilt-shell>` properties and `mq-*` events.
- **`@mailquilt/editor/custom-elements.json`, `./html-custom-data.json` & `./css-custom-data.json`:** Custom Elements Manifest (v2.1.0) and VS Code HTML/CSS custom data for autocomplete on `<mailquilt-editor>`, `<mailquilt-shell>`, all `--mq-*` CSS theme tokens, and `::part(...)` selectors.
- **Host properties & opt-in features:** `theme` (`"light" | "dark" | "auto"`), `chrome` (`"floating" | "docked"`), `preset` (`"studio" | "simple"`), `presets`, `hideTopBar`, `hideEmailStyle`, `readOnly`, `notOnDevice`, `blocks` (incl. `"custom:<type>"`), `modes`, `uploadImage`, `media`, `pickImage`, `fonts`, `mergeTags`, `mergeTagSyntax`, `requireMergeTagFallbacks`, `personas`, `starterEmails`, `savedRows`, `saveRow`, `sender`, `subject`, `sendTest`, `customBlocks`, `allowHtmlBlock`, `allowHtmlMode`, `importHtml`, `brand`, `compatibility`, `checkLinks`, `checkRules`, `canLock`, `canUnlock`, `updateSyncedRow`, `availableLocales`, `presence`, `comments`, `currentUser`, `createComment`, `replyToComment`, `resolveComment`, `deleteComment`, `richTextPlugins`, `ai`, `socialIconsUrl`, and `strings`.
- **Programmatic, view & collaboration methods:** `exportHtml()`, `exportText()`, `apply()`, `applyAll()`, `applyHtml()`, `applyRemote()`, `canUndo`, `canRedo`, `undo()`, `redo()`, `getMode()`, `setMode()`, `getDevice()`, `setDevice()`, `getLocale()`, `setLocale()`, `getPreset()`, `setPreset()`, `openRows()`, `closeRows()`, `openInspector()`, `openAddPanel()`, `closeAddPanel()`, `openAi()`, `closeAi()`, `openComments()`, `closeComments()`, `openHtmlSwitch()`, `exitTextEditing()`, `select()`, `getSelection()`, `setPresence()`, `clearPresence()`, `subscribeOperations()`, `subscribeHtmlOperations()`, plus `mq-change`, `mq-error`, `mq-presence`, `mq-selection-change`, and `mq-view-change` events, slots (`header-start`, `header-end`, `inspector-start`, `inspector-end`, `left-rail-end`, `canvas-empty`), and 12 CSS `::part(...)` targets.

## Important defaults and gotchas

- **Add `mq-error` before setting `value`:** `mq-error` fires in a microtask immediately after `value` is refused; attach listeners synchronously before or alongside setting `value` (not in a later async or effect turn), or initial load refusals are missed.
- **Never set `value` from stale server responses:** Echoing back the exact document from `mq-change` is safe (`isSameDocument()` ignores it), but setting an older snapshot resets undo history and overwrites newer typing. Use `apply()` for live programmatic edits.
- **Give `<mailquilt-editor>` room to grow:** `<mailquilt-editor>` is at least 600 px tall and grows with the email; don't clip it inside a small fixed-height container (use `<mailquilt-shell>` for fixed-height panels). Below 640 px wide it switches to its WCAG 2.2 AA phone layout.
- **Content Security Policy:** Check Mode and Full HTML mode live previews require `style-src 'unsafe-inline'` (emails rely on inline styles); the Blocks canvas and `exportHtml()` work without it. See [Content Security Policy](https://editor.mailquilt.com/docs/api#content-security-policy).

## Related packages

- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core): Document model, Commands, and `createEmail()`.
- [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer): Server-side HTML/text rendering and `checkEmail()`.
- [`@mailquilt/templates`](https://www.npmjs.com/package/@mailquilt/templates): 24 MIT Starter emails, 20 Saved Rows, and brand hydration.
- [`@mailquilt/importers`](https://www.npmjs.com/package/@mailquilt/importers): Import Unlayer, Beefree, MJML, and raw HTML.
- [`@mailquilt/ai`](https://www.npmjs.com/package/@mailquilt/ai): Opt-in bring-your-own (BYO) AI client for the `ai` property.

[Docs](https://editor.mailquilt.com/docs/quick-start) · [Editor API](https://editor.mailquilt.com/docs/api) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
