# Mailquilt Editor

**The MIT-licensed Web Component email editor with a built-in direct email HTML compiler (no MJML), WCAG 2.2 AA testing (axe-core + manual VoiceOver; NVDA & High Contrast pending), and Unlayer/Beefree JSON migration**, so software teams own their email builder without monthly SDK fees, MJML bloat, or framework lock-in.

All 7 `@mailquilt/*` packages are **MIT licensed** and standalone — built by the same author under the `mailquilt` GitHub org, with zero runtime or license dependency on the separate AGPL-3.0 [Mailquilt](https://github.com/mailquilt/mailquilt) sending platform.

[Docs](https://editor.mailquilt.com/docs) · [Playground](https://editor.mailquilt.com/playground) · [Browser Converter](https://editor.mailquilt.com/convert) · [Templates](https://editor.mailquilt.com/templates) · [Compared with Unlayer, Beefree & Templatical](https://editor.mailquilt.com/compare)

[![Using the Mailquilt Editor 1.0 interface: opening the Add panel, editing Email style colors and button corners in the Email Inspector, inspecting Desktop and Phone inbox previews with Dark-Mode Simulation and pre-export checks in Check mode, and switching to Phone view](apps/docs/public/editor-demo.gif)](https://editor.mailquilt.com/playground)

- **Direct email HTML compiler (no MJML).** Direct table-and-MSO email HTML compilation in Node 22+ and browsers (`+10 KB` gz lazy chunk in the editor CDN build), checked in Email on Acid across Gmail, Apple Mail, Yahoo, European webmail, Classic Outlook 2016–365, dark mode, and Arabic/Hebrew RTL. See [Tested email clients](https://editor.mailquilt.com/docs/email-clients).
- **Any framework, or none.** `<mailquilt-editor>` and `<mailquilt-shell>` are white-label Shadow-DOM Web Components used directly in React 19, Vue, Angular, Svelte, or plain HTML via a pinned CDN build, verified by installing packed tarballs into fresh projects in CI.
- **WCAG 2.2 AA testing + 320 px phone Reflow.** Every drag action works from the keyboard with screen-reader announcements; Playwright runs in Chromium, Firefox, and WebKit, automated `axe-core` WCAG 2.2 AA scans run in Chromium, and manual VoiceOver checks cover versions through 1.0 (NVDA, real browser zoom, and Windows High Contrast are not yet verified by hand). See [Accessibility statement](https://editor.mailquilt.com/docs/accessibility).
- **Migrate off Unlayer, Beefree, MJML, or HTML locally.** Test existing exports in the [browser converter](https://editor.mailquilt.com/convert) (nothing uploaded; unsupported widgets emit structured warnings) or use `@mailquilt/importers` in code (including `importMarkdown()`).
- **Your database owns the emails.** Emails save as strict, schema-validated JSON ([JSON Schema](https://editor.mailquilt.com/schema/v7.json)), with no paid tier, no account, and no hosted service.

## When NOT to use Mailquilt Editor

- **You need page, popup, or PDF document builders, or AMP for Email:** Mailquilt Editor designs standard HTML and plain-text emails only.
- **You need a commercial support SLA, hosted image CDN, or managed collaboration backend:** Mailquilt Editor is maintained in the open under MIT; bring your own storage, sending service, AI proxy, and realtime transport.
- **Only developers write your emails in code:** use React Email, MJML, or Maizzle directly instead of embedding a visual editor.

## Prerequisites

- **All 7 packages ship as ES modules only** (`"type": "module"`, no CommonJS `require()` build).
- **Node.js `>=22`** for server and CLI packages (`core`, `renderer`, `importers`, `templates`, `ai`, `editor-cli`).
- **Browsers:** Chrome/Edge 111+, Firefox 121+, Safari 16.4+ for `@mailquilt/editor`.

## Install

```sh
npm install @mailquilt/editor   # <mailquilt-editor> and <mailquilt-shell>, for any framework
```

```html
<mailquilt-editor></mailquilt-editor>
```

```js
import "@mailquilt/editor"; // registers <mailquilt-editor> and <mailquilt-shell>
```

The docs — with tested quick starts for plain HTML/CDN, Vite, React, Vue, Angular, and Svelte — are at [editor.mailquilt.com](https://editor.mailquilt.com/docs). Their source lives in [`apps/docs/docs`](apps/docs/docs).

### With a coding agent

Install the agent skill so Claude Code, Cursor, Codex, and other coding agents know which package to pick, the setup order, and the mistakes to avoid:

```sh
npx skills add mailquilt/editor --skill mailquilt
```

See [AI coding agents](https://editor.mailquilt.com/docs/ai-agents) and [Editor CLI](https://editor.mailquilt.com/docs/cli) for `/llms.txt`, `.md` doc copies, CI checks, and `mailquilt-editor dev` live local editing.

## Packages

All 7 published packages share one lockstep version (`1.0.0`, following semantic versioning):

| Package | What it gives you | README |
| --- | --- | --- |
| [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core) | Format `v7` JSON document schemas (`BlocksDocument` & `HtmlDocument`), validated Commands, Operations, undo/redo, Custom Blocks, locks, translations, and collaboration primitives. Runs without a DOM. | [README](packages/core/README.md) |
| [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer) | Turns an email into client-tested HTML (`renderEmail`) and plain text (`renderText`, `htmlToPlainText`), and runs pre-flight checks (`checkEmail`) with Brand Check, Can I email advisories, and custom rules. Runs without a DOM. | [README](packages/renderer/README.md) |
| [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor) | `<mailquilt-editor>` and `<mailquilt-shell>` Web Components: Studio & Simple presets, 12 built-in + Custom Blocks, Full HTML mode, Check Studio & Dark-Mode Simulator, Dynamic emails, Governance & RTL, opt-in Collaboration & Comments, Media Library, Save Row, 8 built-in UI locales (`@mailquilt/editor/locales`), React/Vue/Svelte types, and a CDN build. | [README](packages/editor/README.md) |
| [`@mailquilt/importers`](https://www.npmjs.com/package/@mailquilt/importers) | Pure TypeScript importers for Unlayer JSON, Beefree JSON, MJML, raw HTML, and Markdown (`importMarkdown`) into Format `v7` with structured warnings. Runs without a DOM. | [README](packages/importers/README.md) |
| [`@mailquilt/templates`](https://www.npmjs.com/package/@mailquilt/templates) | 24 MIT Starter emails, 20 Saved Rows, brand hydration (`applyBrand()`), and metadata catalog with zero runtime dependencies. | [README](packages/templates/README.md) |
| [`@mailquilt/ai`](https://www.npmjs.com/package/@mailquilt/ai) | Provider-agnostic BYO AI engine (`createAiClient`) for prompt-to-email, validated Command diffs, inline rewrite, brand style extraction, Check auto-fix, `translateEmail()`, and OpenAI/Anthropic request/response helpers (`@mailquilt/ai/providers`). | [README](packages/ai/README.md) |
| [`@mailquilt/editor-cli`](https://www.npmjs.com/package/@mailquilt/editor-cli) | Command-line tool (`mailquilt-editor`) for `import`, `render`, `check`, `copy-icons`, and localhost `mailquilt-editor dev` live editing. | [README](packages/editor-cli/README.md) |

`apps/docs` is the website: landing page, docs, and Playground. `packages/install-checks` packs and installs the built packages into fresh projects across 6 setups and tests them there.

## Working on it

Contributing requires pnpm and Node 24.15+ (or Node 26+). CI also tests all 6 Node-compatible packages (`core`, `renderer`, `importers`, `templates`, `ai`, `editor-cli`) and `install-checks` on Node 22.

```sh
pnpm install
pnpm build        # every package, with Turborepo
pnpm test         # unit tests, and Playwright tests in the browser
pnpm check-types
pnpm lint         # pnpm fix formats and fixes what it can
```

Run one package's task with a filter, such as `pnpm --filter @mailquilt/core test`. Browser tests need Playwright's browsers: `pnpm --filter @mailquilt/editor exec playwright install`.

- [`CONTRIBUTING.md`](CONTRIBUTING.md) explains how to contribute, open pull requests, and report bugs.
- [`PROJECT.md`](PROJECT.md) explains what Mailquilt Editor is for and how it's designed.
- [`GLOSSARY.md`](GLOSSARY.md) defines the canonical terms the code and docs use.
- [`docs/adr/`](docs/adr) records the main architectural decisions.
- [`docs/agents/testing.md`](docs/agents/testing.md) explains how tests are written here.

Questions and bug reports live in [GitHub Issues](https://github.com/mailquilt/editor/issues).

Mailquilt Editor is built by [Vishal Lohar](https://mailquilt.com/authors/vishal-lohar) under the MIT license and is also embedded inside the separate AGPL-3.0 [Mailquilt](https://github.com/mailquilt/mailquilt) newsletter app (these editor packages carry zero AGPL dependency).

## License

MIT. See [LICENSE](LICENSE).
