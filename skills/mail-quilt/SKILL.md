---
name: mail-quilt
description: "Add Mail Quilt's drag-and-drop email editor to a web app (<mail-quilt>, the ready-made <mail-quilt-shell>, or the React components), save and load emails as Format v7 JSON (BlocksDocument or HtmlDocument), enable opt-in Full HTML mode (allowHtmlMode) and multi-format importers (@mailquilt/importers for Unlayer, Beefree, MJML, and HTML), build dynamic emails (multi-ESP Merge Tags for Handlebars/Liquid/Jinja/Mailchimp, Conditions, Repeating Rows, Test Personas), template governance (Locks, Synced Rows), RTL & multi-language translated emails, 1-file Custom Blocks (defineCustomBlock), HTML/Table/Countdown Blocks, Background Images, Simple mode, Check Studio (Dark-Mode Simulator, Brand Check 1-click fixes, Can I email Client notes, checkLinks, checkRules), 8 built-in UI locales (@mailquilt/editor/locales including ar & he), Media Library, Save Row, opt-in BYO AI (@mailquilt/ai including translateEmail), Starter templates (@mailquilt/templates), MCP (@mailquilt/mcp), CLI (@mailquilt/cli), and lay out, theme or restyle the editor. Use whenever a task involves Mail Quilt or any @mailquilt/* package, or adding an email editor or email builder to an app that uses them."
---

# Mail Quilt

Mail Quilt is a set of free, MIT-licensed packages for adding a drag-and-drop email editor to a web app. The docs at https://editor.mailquilt.com are the facts: read the page for the task before you write code, and don't rely on memory, as the API is at `0.x` and can change. Add `.md` to any docs URL for its Markdown. This skill adds what the docs don't: which package to pick, the order of work, and the mistakes to avoid.

## Pick the package

Ask what the user's app needs, or read it from the code, before installing anything:

| The app needs | Use | Install |
| --- | --- | --- |
| A whole editor page, with Export, Import and messages | The Shell, `<mail-quilt-shell>`, or `MailQuiltShell` in React | `@mailquilt/editor`, or `@mailquilt/react` |
| An editor inside a page the app lays out, such as below a form | `<mail-quilt>`, or `MailQuilt` in React | `@mailquilt/editor`, or `@mailquilt/react` |
| A page with no build step, such as Rails, Laravel or plain HTML | The CDN build of either element | Nothing; a `<script type="module">` |
| HTML on a server from a saved email | `renderEmail()` | `@mailquilt/renderer` |
| Emails created, checked or changed in code | `createEmail()`, `createHtmlEmail()`, `loadDocument()`, `createEditor()`, `createHtmlEditor()` and Commands | `@mailquilt/core` |
| Import Unlayer JSON, Beefree JSON, MJML, or raw HTML | `importEmail()`, `detectImportFormat()`, `importUnlayer()`, `importBeefree()`, `importMjml()`, `importHtml()` | `@mailquilt/importers` |
| Ready-made MIT Starter emails and Saved Rows | 16 Starter emails and 16 Saved Rows (`starterEmails`, `savedRows`) | `@mailquilt/templates` |
| Opt-in AI inside the editor (drafts, visual canvas diffs, rewrite, auto-fix) | `createAiClient({ adapter })` wired to the editor's `ai` property | `@mailquilt/ai` |
| Coding-agent MCP tools or CLI `import`/`render`/`check`/`dev` | `mailquilt-mcp` stdio server (9 tools) or `mailquilt dev` local live mode | `@mailquilt/mcp`, `@mailquilt/cli` |

React needs React 18 or 19, and `@mailquilt/react` installs the editor with it. An app needs only one of the editor packages. Details: [Packages](https://editor.mailquilt.com/docs/packages.md), [Shell or `<mail-quilt>`](https://editor.mailquilt.com/docs/shell.md).

## Set it up

1. **Copy the example for the app's setup**, rather than writing the wiring from scratch. It opens an email, saves each change, shows why an email was refused, and exports HTML, and it's tested against the built packages: [HTML, no build step](https://editor.mailquilt.com/docs/html.md), [Quick start, with a bundler](https://editor.mailquilt.com/docs/quick-start.md), [React](https://editor.mailquilt.com/docs/react.md), [Next.js](https://editor.mailquilt.com/docs/nextjs.md), [Shell](https://editor.mailquilt.com/docs/shell.md), [Vue, Angular and Svelte](https://editor.mailquilt.com/docs/other-frameworks.md), which use the element directly, typed through `@mailquilt/editor/vue` and `@mailquilt/editor/svelte`. Every property, event and prop is in the [Editor API](https://editor.mailquilt.com/docs/api.md).
2. **Use an email to start from.** Use one the app already has, or the example email in the [document format](https://editor.mailquilt.com/docs/document-format.md). `createEmail()` from `@mailquilt/core` makes a new one, with one empty Text Block.
3. **Save the JSON, not the HTML.** The JSON from `mq-change` (`onChange` in React) is the email. Store it, and make HTML from it with `exportHtml()` in the browser or `renderEmail()` on a server: [Render on a server](https://editor.mailquilt.com/docs/render-on-a-server.md).
4. **Check JSON from anywhere you don't control** with `loadDocument()` before you store or render it: [Change emails in code](https://editor.mailquilt.com/docs/change-emails-in-code.md).
5. **For Merge Tags, set `mergeTags`** on the element, or pass it as a prop in React: an array of `{ name, label }`, where `name` is what goes between the braces, without them, and `label` is optional. A tag can also have a `sample`, which Check shows in its place, and `unsubscribe: true`, which marks the unsubscribe link Check looks for. Typing `{{` in text, or in any setting that holds text or a URL, then opens a list of them to pick from: [Merge Tags](https://editor.mailquilt.com/docs/api.md#merge-tags).
6. **For image uploads, set `uploadImage`** on the element, or pass it as a prop in React: a function that sends the file to the app's own storage and returns `{ url }`. Pass its `signal` to `fetch`, and reject with an `Error` whose message the user should see: [Upload images](https://editor.mailquilt.com/docs/upload-images.md).
7. **For Social icons from the app's own storage, set `socialIconsUrl`** on the element, on `renderEmail()`'s options, or as a prop in React, to the URL of a copy of `@mailquilt/renderer`'s `icons` folder. Without it, the Social Block's icons load from jsDelivr, in sent emails too: [Social icons](https://editor.mailquilt.com/docs/social-icons.md).
8. **Optional authoring, Custom Blocks & AI hooks:**
   - **Full HTML mode & Universal Importers (Format v7 — `allowHtmlMode`, `importHtml`, `importEmail`):** set `allowHtmlMode` (`true`) to enable the lazy-loaded CodeMirror 6 split HTML editor, live sandboxed preview (`Light | Darken | Invert`), Gmail 102 KB byte gauge, anchored `HTML settings`, and safe `Blocks ↔ HTML` switching (`previousBlocks` lossless restore or `importHtml` conversion). Wire `importEmail` from `@mailquilt/importers` onto `<mail-quilt-shell>` / `<MailQuiltShell>` to unlock the multi-format Import dialog for Mail Quilt JSON, Unlayer JSON, Beefree JSON, MJML, and raw HTML with warnings and `allowHtmlFallback`. Remember `value` / `mq-change` / `onChange` use `EmailDocument` (`BlocksDocument | HtmlDocument`); narrow with `isBlocksDocument()` or `isHtmlDocument()`: [Full HTML mode](https://editor.mailquilt.com/docs/html-mode.md), [Import emails](https://editor.mailquilt.com/docs/importers.md).
   - **Custom Blocks (`defineCustomBlock`, `customBlocks`):** define domain-specific Blocks in 1 file with `defineCustomBlock()` (`type`, `label`, `defaults`, `fields`, `renderHtml`, optional `renderCanvas`/`renderText`/`validate`/`check`) and pass the same `customBlocks` array to the editor, `renderEmail()`, `renderText()`, `checkEmail()`, `createAiClient()`, and `createMailQuiltMcpServer()`. Built-in `countdownBlock` (`BUILTIN_CUSTOM_BLOCKS`) works out of the box: [Custom Blocks](https://editor.mailquilt.com/docs/custom-blocks.md).
   - **Dynamic Emails (Format v6 — `mergeTagSyntax`, `personas`):** configure `mergeTags` with `group` and `fallback` defaults (plus inline Fallback input in the picker), emit idiomatic `"handlebars"`, `"liquid"`, `"jinja"`, `"mailchimp"`, or custom `{ open, close }` syntax, author Row/Block `condition` rules and Row `loop` repeating sections, and evaluate them live against `personas` in Check Studio (while Copy HTML / HTML tab always export clean ESP template syntax): [Dynamic emails](https://editor.mailquilt.com/docs/dynamic-emails.md).
   - **Governance, Synced Rows, RTL & Translated Emails (`canLock`, `canUnlock`, `onSyncedRowChange`, `availableLocales`):** enforce Row/Block `lock: { content?, design? }` in `@mailquilt/core`, link shared Rows via `syncedRowId` + `onSyncedRowChange`, toggle LTR/RTL direction (or infer from RTL languages), edit per-locale variants under `document.translations[locale]` via the top-bar/phone Locale Switcher, and translate via `@mailquilt/ai`'s `translateEmail()`: [Governance, Synced Rows & RTL](https://editor.mailquilt.com/docs/governance.md).
   - **HTML, Table, Background Images & Plain Text:** `table` and built-in `countdown` work out of the box; set `allowHtmlBlock` (`true`) to opt in to inserting/editing raw sanitized HTML Blocks; Rows and Columns support `backgroundImage` (CSS + Outlook VML) and Rows support `reverseOnPhone`; `settings.plainText` lets authors override auto-generated plain text in Check: [Document format](https://editor.mailquilt.com/docs/document-format.md).
   - **Simple writing mode:** set `preset="simple"` for a distraction-free writing canvas with inline `/` block insertion (same v6 document format as `preset="studio"`).
   - **Programmatic control:** call `editor.apply(command)`, `editor.select(target)`, `editor.getSelection()`, and `editor.subscribeOperations(listener)` (or via React `ref`) for live external edits without resetting focus or undo history.
   - **Media Library & custom image picker:** set `media` (`MediaLibraryProvider`) for the built-in searchable modal/sheet, or `pickImage` (`ImagePickerContext => Promise<ImagePickerResult | null | undefined>`) to open your app's own picker (takes precedence over `media`): [Upload images](https://editor.mailquilt.com/docs/upload-images.md).
   - **Save Row:** set `onSaveRow` (`(savedRow: SavedRow) => Promise<void> | void`) to let users save any Row from the Row Inspector or Rows list back to your Saved Rows library.
   - **Check Studio (`brand`, `checkLinks`, `checkRules`, `compatibility`):** Check Mode includes a built-in `Light | Darken | Invert` dark-mode inbox simulator (never mutating `exportHtml()`), collapsible Can I email **Client notes** (`compatibility`, enabled by default in the editor), optional `brand` guardrails with nearest-color/font 1-click atomic fixes, on-demand `checkLinks` callback (through your server proxy, with `AbortController`), and custom `checkRules` with optional `fix.commands`. Omit any prop to render zero extra UI: [Check Studio & Translations](https://editor.mailquilt.com/docs/check-studio.md).
   - **Built-in Translations (`@mailquilt/editor/locales`):** import a tree-shakable locale (`en`, `es`, `fr`, `de`, `pt-BR`, `ja`, `ar`, `he` via `@mailquilt/editor/locales/ar`, etc.) or `getLocale(tag)` from `@mailquilt/editor/locales` and assign to `editor.strings`; SSR/Node-safe with zero bundle cost when unused.
   - **Opt-in AI (`ai`):** pass an `EditorAiClient` (e.g., `createAiClient({ adapter })` from `@mailquilt/ai`) to enable the floating bottom AI command bar, paper-native Visual AI Command Diffs, inline text Rewrite, brand style matching, and 1-click Check Auto-fix; keep provider keys on your server proxy, never in browser code: [Editor API](https://editor.mailquilt.com/docs/api.md#ai-assistant).

### Mistakes to avoid

- **Listening for `mq-error` too late.** It fires once, just after the code that sets `value` finishes. Add the listener before setting `value`, or straight after. One added later, such as in a `useEffect`, misses it, and the user sees an empty editor with no reason. React's `onError` is always in time.
- **Setting `value` from anything but the latest email.** An older one counts as a different email: it opens and clears undo. Don't set `value` from each server response after a save, or a slow response replaces what was typed since. Passing back the email from `mq-change` is safe.
- **Loading the CDN build by a short URL.** Use the full, pinned path, `https://cdn.jsdelivr.net/npm/@mailquilt/editor@<version>/dist/cdn/index.js`. The bare package URL loads a build that needs a bundler, and an unpinned one can ask for a file the latest release no longer has.
- **Passing callbacks from a Next.js Server Component.** `MailQuilt` and `MailQuiltShell` render safely on the server, but `onChange` and `onError` need a Client Component. A Shell with `saveKey` and no callbacks can stay a Server Component.
- **Sharing one `save-key` between emails or people.** Each email and each person needs a key of their own, or one email opens in place of another, and on a shared browser one person's email opens for the next. Start it with the app's name, so no other app on the origin uses it, and add the IDs the app has, such as `my-app:${userId}:${emailId}`. Set it before the Shell opens.
- **Giving the editor too little room.** Below 640px of width the editor is laid out for a phone, with the Selection bar at the bottom of what it shows. So give it a height that fits the window, or let the page scroll with no scrolling box of its own around it. It's at least 600px tall and grows with the email, so don't put it in anything that clips it. For a box of a fixed height, such as a panel in a dashboard, use the Shell.
- **Expecting Merge Tags to come through unchanged whatever they hold.** Tags such as `{{first_name}}` reach the HTML as typed, but any `&`, `<` or `>` inside one is escaped, and a `"` too in a link or image URL. Keep tags to plain names.
- **Forgetting the Content Security Policy.** Check needs `'unsafe-inline'` in `style-src`, or it shows the email without its styling. The canvas works without it. `img-src` has to allow the sites the email's images are on, or the canvas and Check don't show them, and `https://cdn.jsdelivr.net` for the Social icons, unless `socialIconsUrl` is set. With `fonts`, `style-src` has to allow the stylesheets' site and `font-src` the font files' site. With `uploadImage`, `connect-src` has to allow whatever the upload function fetches; for a Video Block's "On the picture" play button, the editor also fetches the thumbnail with CORS, so the thumbnail's host must send `Access-Control-Allow-Origin` and be allowed by both `connect-src` and `img-src`. A page using the CDN build also needs `script-src` to allow the `dist/cdn/` folder: [Content Security Policy](https://editor.mailquilt.com/docs/api.md#content-security-policy).
- **Yarn Plug'n'Play, or pnpm with `hoist=false`.** MJML needs `cheerio` added as a package extension: [Packages](https://editor.mailquilt.com/docs/packages.md).

## Restyle the editor

Work in this order, and stop as soon as it matches the app:

1. **Layout.** Give `<mail-quilt>` the full width of the content area, in the page's normal flow. The floating left rail, Rows drawer, Add panel, Right Inspector and Style panel dock beside the email where there is room and collapse or open over the workspace on narrower screens, so a narrow column makes the editor cramped. Use `chrome="docked"` if the editor sits flush inside an existing panel. The widths are in [Fit the editor into your page](https://editor.mailquilt.com/docs/design-your-editor-page.md).
2. **Font and accent.** Set `--mq-font-family` and `--mq-accent` (which automatically derives the four accent tokens in both light and dark themes), or set the individual accent tokens on `<mail-quilt>` (or `<mail-quilt-shell>` for a Shell): [Theme the editor](https://editor.mailquilt.com/docs/theme-the-editor.md), and every token in [Theme tokens](https://editor.mailquilt.com/docs/theme-tokens.md).
3. **A dark theme, if the app has one.** Set `theme="dark"` on the element, or `theme="auto"` to follow the person's system, rather than setting color tokens by hand. A color token set on the element wins over the dark theme too, so give the dark theme its own accent with `mail-quilt[theme="dark"] { … }`. With `theme="auto"`, set it for `mail-quilt[theme="auto"]` inside `@media (prefers-color-scheme: dark)`, and on a Shell use `mail-quilt-shell` in place of `mail-quilt`. Set both accents in a stylesheet: one in the element's `style` attribute wins over any stylesheet, so the dark theme can't replace it. Keep these pairs readable together, at 4.5:1 for text: [A dark theme](https://editor.mailquilt.com/docs/theme-the-editor.md#a-dark-theme).
   - `--mq-color-surface` on `--mq-color-text`, the selected Block's tag
   - `--mq-color-on-accent` on `--mq-color-accent`. White on a mid-tone accent such as `#8b5cf6` falls short, so use a dark one.
   - `--mq-color-accent-strong` on `--mq-color-accent-soft`, pressed buttons such as Bold. On a dark theme the strong accent is the lighter one.
   - `--mq-color-on-tooltip` on `--mq-color-tooltip`

   The page's own `color-scheme` doesn't reach the editor; `theme` is what makes it dark.
4. **The frame.** Only if tokens aren't enough, style `mail-quilt::part(frame)`, such as `border-radius: 0` for an editor that fills a panel. On a Shell, style `mail-quilt-shell::part(frame)`, as the Shell's frame is the one that shows.
5. **The Shell's header and messages.** Choose its buttons with `actions`, name it with `heading`, and style its CSS parts, such as `mail-quilt-shell::part(header)`: [Shell](https://editor.mailquilt.com/docs/shell.md).

Don't:

- **Theme the email.** The tokens never change the email, which keeps its own background, colors and font, so it looks as it will when sent. People change those in the editor's Style Mode, as Page and Body.
- **Reach into the editor's Shadow DOM, or style its internal class names.** They aren't part of the API and change between versions. Use tokens and the documented parts.
- **Rebuild the editor's own controls**, such as the left rail, Rows drawer or Right Inspector. They aren't replaceable in `0.x`. Put the app's own controls around the editor, or use the Shell's `header-start` / `header-end` slots.

Before you finish, check what [Fit the editor into your page](https://editor.mailquilt.com/docs/design-your-editor-page.md) lists:

- the window narrowed below 640px and back
- the editor used from the keyboard
- contrast with the new colors
- Check opened, and the HTML exported once

## More

- Every key the editor answers to, and what screen readers hear: [Keyboard and screen readers](https://editor.mailquilt.com/docs/keyboard.md).
- Which email clients the HTML has been checked in: [Tested email clients](https://editor.mailquilt.com/docs/email-clients.md).
- Every page, with a one-line summary: [llms.txt](https://editor.mailquilt.com/llms.txt).
