# Mail Quilt

Free, MIT-licensed ES-module packages for adding a drag-and-drop email editor to any web app: `<mail-quilt>` and `<mail-quilt-shell>`, React 18/19 components, a Format `v7` JSON document model and MJML renderer, multi-format importers, starter templates, BYO AI, MCP, and a CLI.

[Docs](https://editor.mailquilt.com/docs) · [Playground](https://editor.mailquilt.com/playground) · [Templates](https://editor.mailquilt.com/templates) · [Examples](https://editor.mailquilt.com/examples) · [Compared with Unlayer, Beefree and GrapesJS](https://editor.mailquilt.com/compare)

[![Using the Mail Quilt editor in the Playground: opening the Add panel in Edit mode, reviewing Email style in Style mode, checking Desktop and Phone inbox previews and pre-export checks in Check mode, and switching to Phone view](apps/docs/public/editor-demo.gif)](https://editor.mailquilt.com/playground)

- **Any framework, or none.** `<mail-quilt>` and `<mail-quilt-shell>` are Web Components (with typed Vue and Svelte bindings), plus SSR-safe React 18 & 19 components and a pinned CDN build.
- **HTML that holds up in email clients.** Checked in Gmail, Apple Mail, Yahoo Mail, and Outlook (classic Outlook for Windows included), in light and dark mode. See [Tested email clients](https://editor.mailquilt.com/docs/email-clients).
- **Your emails stay yours.** Emails save as Format `v7` JSON (`BlocksDocument` or `HtmlDocument`) with a [published JSON Schema](https://editor.mailquilt.com/schema/v7.json). No paid tier, no account, and no hosted service.
- **Render and check without a DOM.** `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/importers`, `@mailquilt/templates`, and `@mailquilt/ai` run in Node 22+ and modern browsers.
- **Keyboard and screen readers.** Meets WCAG 2.2 AA (including 1.4.10 Reflow on phones): anything you can drag can be done from the keyboard. See [Keyboard and screen readers](https://editor.mailquilt.com/docs/keyboard).

## Prerequisites

- **All 9 packages ship as ES modules only** (`"type": "module"`, no CommonJS `require()` build).
- **Node.js `>=22`** for server, CLI, and MCP packages (`core`, `renderer`, `importers`, `templates`, `ai`, `mcp`, `cli`).
- **Browsers:** Chrome/Edge 111+, Firefox 121+, Safari 16.4+ for `@mailquilt/editor` and `@mailquilt/react`.

## Install

```sh
npm install @mailquilt/editor   # <mail-quilt> and <mail-quilt-shell>, for any framework
npm install @mailquilt/react    # or MailQuilt and MailQuiltShell for React 18 & 19
```

```html
<mail-quilt></mail-quilt>
```

```js
import "@mailquilt/editor"; // registers <mail-quilt> and <mail-quilt-shell>
```

The docs — with tested quick starts for plain HTML/CDN, Vite, React, Next.js, Vue, Angular, and Svelte — are at [editor.mailquilt.com](https://editor.mailquilt.com/docs). Their source lives in [`apps/docs/docs`](apps/docs/docs).

### With a coding agent

Install the agent skill so Claude Code, Cursor, Codex, and other coding agents know which package to pick, the setup order, and the mistakes to avoid:

```sh
npx skills add mailquilt/editor --skill mail-quilt
```

See [AI coding agents](https://editor.mailquilt.com/docs/ai-agents) and [CLI & MCP server](https://editor.mailquilt.com/docs/cli-and-mcp) for `/llms.txt`, `.md` doc copies, the 9-tool MCP server, and `mailquilt dev` live local editing.

## Packages

All 9 published packages share one lockstep version (`0.x` while the API settles):

| Package | What it gives you | README |
| --- | --- | --- |
| [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core) | Format `v7` JSON document schemas (`BlocksDocument` & `HtmlDocument`), validated Commands, Operations, undo/redo, Custom Blocks, locks, translations, and collaboration primitives. Runs without a DOM. | [README](packages/core/README.md) |
| [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer) | Turns an email into client-tested HTML (`renderEmail`) and plain text (`renderText`), and runs pre-flight checks (`checkEmail`) with Brand Check, Can I email advisories, and custom rules. Runs without a DOM. | [README](packages/renderer/README.md) |
| [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor) | `<mail-quilt>` and `<mail-quilt-shell>` Web Components: Studio & Simple presets, 12 built-in + Custom Blocks, Full HTML mode, Check Studio & Dark-Mode Simulator, Dynamic emails, Governance & RTL, opt-in Collaboration & Comments, Media Library, Save Row, 8 built-in UI locales (`@mailquilt/editor/locales`), Vue/Svelte types, and a CDN build. | [README](packages/editor/README.md) |
| [`@mailquilt/react`](https://www.npmjs.com/package/@mailquilt/react) | SSR-safe `MailQuilt` and `MailQuiltShell` components for React 18 & 19 (installs `@mailquilt/editor` for you). | [README](packages/react/README.md) |
| [`@mailquilt/importers`](https://www.npmjs.com/package/@mailquilt/importers) | Pure TypeScript importers for Unlayer JSON, Beefree JSON, MJML, and raw HTML into Format `v7` with structured warnings. Runs without a DOM. | [README](packages/importers/README.md) |
| [`@mailquilt/templates`](https://www.npmjs.com/package/@mailquilt/templates) | 16 MIT Starter emails and 16 Saved Rows (`STARTER_EMAILS`, `SAVED_ROWS`, `TEMPLATE_MERGE_TAGS`) with zero runtime dependencies. | [README](packages/templates/README.md) |
| [`@mailquilt/ai`](https://www.npmjs.com/package/@mailquilt/ai) | Provider-agnostic BYO AI engine (`createAiClient`) for prompt-to-email, validated Command diffs, inline rewrite, brand style extraction, Check auto-fix, and `translateEmail()`. | [README](packages/ai/README.md) |
| [`@mailquilt/mcp`](https://www.npmjs.com/package/@mailquilt/mcp) | Standalone stdio JSON-RPC 2.0 MCP server (`mailquilt-mcp`) exposing 9 tools backed by `core`, `renderer`, and `importers`. | [README](packages/mcp/README.md) |
| [`@mailquilt/cli`](https://www.npmjs.com/package/@mailquilt/cli) | Command-line tool (`mailquilt`) for `import`, `render`, `check`, `mcp`, and localhost `mailquilt dev` live editing. | [README](packages/cli/README.md) |

`apps/docs` is the website: landing page, docs, and Playground. `packages/install-checks` packs and installs the built packages into fresh projects across 8 setups and tests them there.

## Working on it

Contributing requires pnpm and Node 24.15+ (or Node 26+). CI also tests all 7 Node-compatible packages (`core`, `renderer`, `importers`, `templates`, `ai`, `mcp`, `cli`) and `install-checks` on Node 22.

```sh
pnpm install
pnpm build        # every package, with Turborepo
pnpm test         # unit tests, and Playwright tests in the browser
pnpm check-types
pnpm lint         # pnpm fix formats and fixes what it can
```

Run one package's task with a filter, such as `pnpm --filter @mailquilt/core test`. Browser tests need Playwright's browsers: `pnpm --filter @mailquilt/editor exec playwright install`.

- [`CONTRIBUTING.md`](CONTRIBUTING.md) explains how to contribute, open pull requests, and report bugs.
- [`PROJECT.md`](PROJECT.md) explains what Mail Quilt is for and how it's designed.
- [`GLOSSARY.md`](GLOSSARY.md) defines the canonical terms the code and docs use.
- [`docs/adr/`](docs/adr) records the main architectural decisions.
- [`docs/agents/testing.md`](docs/agents/testing.md) explains how tests are written here.

Questions and bug reports live in [GitHub Issues](https://github.com/mailquilt/editor/issues).

Mail Quilt is built by [Vishal Lohar](https://x.com/yourcodebuddy).

## License

MIT. See [LICENSE](LICENSE).
