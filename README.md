# Mail Quilt

Free, MIT-licensed packages for adding a drag-and-drop email editor to any web app: the editor, a ready-made editor page around it, and the document model and renderer they're built on.

[Docs](https://editor.mailquilt.com/docs) · [Playground](https://editor.mailquilt.com/playground) · [Examples](https://editor.mailquilt.com/examples) · [Compared with Unlayer, Beefree and GrapesJS](https://editor.mailquilt.com/compare)

[![Using the Mail Quilt editor in the Playground: opening the Add panel in Edit mode, reviewing Email style in Style mode, checking Desktop and Phone inbox previews and pre-export checks in Check mode, and switching to Phone view](apps/docs/public/editor-demo.gif)](https://editor.mailquilt.com/playground)

- **Any framework, or none.** The editor is a Web Component, with React components too.
- **HTML that holds up in email clients.** Checked in Gmail, Apple Mail, Yahoo Mail and Outlook, classic Outlook for Windows included. See [Tested email clients](https://editor.mailquilt.com/docs/email-clients).
- **Your emails stay yours.** Emails are JSON your app saves, in a [documented format](https://editor.mailquilt.com/docs/document-format). There's no paid tier and no hosted service.
- **Render on your server.** `@mailquilt/core` and `@mailquilt/renderer` run without a DOM, so you can change emails and turn them into HTML in Node.
- **Keyboard and screen readers.** Anything a person can do by dragging, they can also do from the keyboard. See [Keyboard and screen readers](https://editor.mailquilt.com/docs/keyboard).

## Install

```sh
npm install @mailquilt/editor   # the <mail-quilt> element, for any framework
npm install @mailquilt/react    # or the React components
```

```html
<mail-quilt></mail-quilt>
```

```js
import "@mailquilt/editor"; // registers <mail-quilt>, through your bundler
```

The docs, with a quick start for a bundler, a CDN and React, are at [editor.mailquilt.com](https://editor.mailquilt.com/docs). Their source is in [`apps/docs/docs`](apps/docs/docs).

### With a coding agent

Install the agent skill, and Claude Code, Cursor, Codex and other agents know which package to pick, the order of work and the mistakes to avoid:

```sh
npx skills add mailquilt/editor --skill mail-quilt
```

[AI coding agents](https://editor.mailquilt.com/docs/ai-agents) says what it adds, and how to point an agent at the Markdown docs.

## Packages

| Package | What it is |
| --- | --- |
| `@mailquilt/core` | The email as JSON, the Commands that change it, and undo. Runs without a DOM. |
| `@mailquilt/renderer` | Turns a document into email HTML and plain text with MJML, and checks it for Problems. Runs without a DOM. |
| `@mailquilt/editor` | The `<mail-quilt>` editor and `<mail-quilt-shell>` editor page as Web Components (Studio and Simple modes, Custom/Table/HTML Blocks, Check Studio & Dark-Mode Simulator, 6 built-in translations, Media Library, Save Row, opt-in Visual AI Command Diffs). |
| `@mailquilt/react` | The editor and the Shell as React 18 & 19 components. |
| `@mailquilt/templates` | Optional MIT starter library of 16 Starter emails and 16 Saved Rows with zero runtime dependencies. |
| `@mailquilt/ai` | Optional provider-agnostic BYO AI engine for prompt-to-email, validated Command diffs, inline rewrite, brand style extraction, and Check auto-fix. |
| `@mailquilt/mcp` | Standalone stdio JSON-RPC 2.0 MCP server exposing `core` and `renderer` tools to coding agents. |
| `@mailquilt/cli` | Command-line tool (`mailquilt`) for `render`, `check`, `mcp`, and localhost `mailquilt dev` live editing. |

`apps/docs` is the website: the landing page, the docs and the Playground. `packages/install-checks` installs the built packages into fresh projects and tests them there.

## Working on it

To work on the repo, you need pnpm, and Node 24.15 or a later 24, or Node 26 or later. The published `core` and `renderer` also run on Node 22, so CI tests them, and the install checks, on Node 22 too.

```sh
pnpm install
pnpm build        # every package, with Turborepo
pnpm test         # unit tests, and Playwright tests in the browser
pnpm check-types
pnpm lint         # pnpm fix formats and fixes what it can
```

Run one package's task with a filter, such as `pnpm --filter @mailquilt/core test`. The browser tests need Playwright's browsers: `pnpm --filter @mailquilt/editor exec playwright install`.

- `PROJECT.md` explains what Mail Quilt is for, how it's designed, and where it's going.
- `GLOSSARY.md` defines the words the code and docs use.
- `docs/adr/` records the main design decisions.
- `docs/agents/testing.md` says how tests are written here.

Issues and plans are in [GitHub Issues](https://github.com/mailquilt/editor/issues).

Mail Quilt is built by [Vishal Lohar](https://x.com/yourcodebuddy).

## License

MIT. See [LICENSE](LICENSE).
