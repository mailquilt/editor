# @mailquilt/mcp

Model Context Protocol (MCP) server for Mailquilt (`mailquilt-mcp`). Exposes Mailquilt's deterministic document engine (`@mailquilt/core`), renderer and checker (`@mailquilt/renderer`), and multi-format importers (`@mailquilt/importers`) over stdio JSON-RPC 2.0 so coding agents can create, import, edit, check, and render Format `v7` email JSON files safely without a DOM.

Part of the [Mailquilt](https://editor.mailquilt.com/docs/packages) suite — free, MIT-licensed packages for adding a drag-and-drop email editor to any web app.

## Prerequisites

- **Node.js `>=22`** (Node-only stdio server).
- **ES modules only** (`"type": "module"`). No CommonJS `require()` build.

## Install

```bash
npm install -D @mailquilt/mcp
```

Or run directly with `npx`:

```bash
npx @mailquilt/mcp --root ./emails
```

CLI flags: `--root <dir>` (workspace sandbox, defaults to `process.cwd()`), `--dev-url <url>` (overrides `MAILQUILT_DEV_URL`), `-h/--help`, `-v/--version`.

## Quick start (client setup)

### Claude Code (`.mcp.json`) or Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "mailquilt": {
      "command": "npx",
      "args": ["-y", "@mailquilt/mcp", "--root", "./emails"],
      "env": {
        "MAILQUILT_DEV_URL": "http://127.0.0.1:4173"
      }
    }
  }
}
```

### Codex (`~/.codex/config.toml` or `.codex/config.toml`)

```toml
[mcp_servers.mailquilt]
command = "npx"
args = ["-y", "@mailquilt/mcp", "--root", "./emails"]

[mcp_servers.mailquilt.env]
MAILQUILT_DEV_URL = "http://127.0.0.1:4173"
```

## Tools (9)

| Tool | Purpose |
| --- | --- |
| `list_block_types` | Returns live `BLOCK_TYPES`, `ROW_LAYOUTS`, registered `customBlocks`, and Format `v7` JSON Schemas directly from `@mailquilt/core`. |
| `create_email` | Creates a validated `BlocksDocument` (blank or with initial settings, style, and Rows) and writes it inside `--root` or returns JSON. |
| `read_email` | Reads and validates an email JSON file via `loadDocument()`, returning the document and a structural summary of Row, Column, and Block IDs. |
| `apply_commands` | Applies an array of Commands atomically via `createEditor()`, rolling back completely if any Command is refused (including lock violations) and returning `{ code, error, reason, hint, index, rolledBack }`. Refuses `HtmlDocument` (`kind: "html"`). |
| `render_html` | Renders a file or inline document (`BlocksDocument` or `HtmlDocument`) via `renderEmail()` (accepting `locale`, `mergeTagSyntax`, `persona` as full object or plain key/value map, `socialIconsUrl`), returning HTML, UTF-8 byte size, and Gmail 102 KB clipping status. |
| `render_text` | Renders a file or inline document (`BlocksDocument` or `HtmlDocument`) to plain text via `renderText()` (accepting `locale`, `mergeTagSyntax`, `persona`). |
| `check_email` | Runs `checkEmail()` (accepting `mergeTags` as strings or `{ name, unsubscribe? }` objects, `brand`, `compatibility`, `locale`, `mergeTagSyntax`, `persona`, `requireMergeTagFallbacks`, `socialIconsUrl`, `subject`), returning structured findings and pass/fail status. |
| `import_email` | Imports Unlayer JSON, Beefree JSON, MJML, or raw HTML via `@mailquilt/importers` into a validated Format `v7` `BlocksDocument` with structured warnings, optionally writing inside `--root`. |
| `get_preview_url` | Returns the active `mailquilt dev` preview URL when `MAILQUILT_DEV_URL` (or `--dev-url`) is set, or instructions to start it. |

## Programmatic API (with Custom Blocks)

Embed or launch the MCP server from your own Node script to register your app's Custom Blocks:

```ts
import { createMcpServer, startMcpStdioServer } from "@mailquilt/mcp";
import { productCardBlock } from "./blocks/product-card.js";

await startMcpStdioServer({
  customBlocks: [productCardBlock],
  devUrl: process.env.MAILQUILT_DEV_URL,
  root: "./emails",
});
```

## Important defaults and gotchas

- **Tool annotations:** All 9 tools advertise MCP behavior hints (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) so MCP clients can safely auto-approve read-only inspections and renders.
- **Workspace sandboxing:** Every file read and write is confined inside `--root` (defaulting to `process.cwd()`). Path traversal (`..`), absolute paths outside `--root`, and symlinks pointing outside `--root` are rejected with `WorkspacePathError` (including `code: "already_exists"` on overwrite conflicts).
- **Atomic, validated writes:** Every document is checked through `loadDocument()` (malformed JSON is refused, never silently repaired), and `apply_commands` writes atomically only after every Command in the batch succeeds.
- **Full HTML documents (`kind: "html"`):** `read_email`, `render_html`, `render_text`, and `check_email` support `HtmlDocument`; `apply_commands` refuses `HtmlDocument` because Commands operate on `BlocksDocument` rows and blocks.

## Related packages

- [`@mailquilt/cli`](https://www.npmjs.com/package/@mailquilt/cli) — `mailquilt dev` live localhost editor (pairs with `MAILQUILT_DEV_URL`) plus `render`, `check`, `import`, and `mcp`.
- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core) — Format `v7` schemas, Commands, and Custom Blocks.
- [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer) — HTML/plain-text rendering and `checkEmail()`.
- [`@mailquilt/importers`](https://www.npmjs.com/package/@mailquilt/importers) — Unlayer, Beefree, MJML, and raw HTML importers.

[Docs](https://editor.mailquilt.com/docs/cli-and-mcp) · [AI coding agents](https://editor.mailquilt.com/docs/ai-agents) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
