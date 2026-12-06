# @mailquilt/mcp

Model Context Protocol (MCP) server for Mail Quilt. Exposes Mail Quilt's deterministic document engine (`@mailquilt/core`) and email renderer (`@mailquilt/renderer`) over stdio so coding agents can create, edit, check, and render email JSON files safely without a DOM.

## Install

```bash
npm install -D @mailquilt/mcp
```

Or run directly with `npx`:

```bash
npx @mailquilt/mcp --root ./emails
```

## Client setup

### Claude Code

Add Mail Quilt to `.mcp.json` in your project root (or run `claude mcp add`):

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

### Cursor

Add Mail Quilt to `.cursor/mcp.json`:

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

### Codex

Add Mail Quilt to `~/.codex/config.toml` (or your project's `.codex/config.toml`):

```toml
[mcp_servers.mailquilt]
command = "npx"
args = ["-y", "@mailquilt/mcp", "--root", "./emails"]

[mcp_servers.mailquilt.env]
MAILQUILT_DEV_URL = "http://127.0.0.1:4173"
```

## Tools

| Tool | Purpose |
| --- | --- |
| `list_block_types` | Returns live `BLOCK_TYPES`, `ROW_LAYOUTS`, and v4 JSON Schemas directly from `@mailquilt/core`. |
| `create_email` | Creates a validated `BlocksDocument` (blank or with initial settings, style, and Rows) and writes it inside the workspace root or returns JSON. |
| `read_email` | Reads and validates an email JSON file via `loadDocument()`, returning the document and a structural summary of Row, Column, and Block IDs. |
| `apply_commands` | Applies an array of Commands atomically via `createEditor()`, rolling back completely if any Command is refused and returning the refusal `code`, `reason`, and `index`. |
| `render_html` | Renders a file or inline document via `renderEmail()`, returning HTML, UTF-8 byte size, and Gmail 102 KB clipping status. |
| `render_text` | Renders a file or inline document to plain text via `renderText()`. |
| `check_email` | Runs `checkEmail()` (with optional `mergeTags`), returning structured Problems and pass/fail status. |
| `get_preview_url` | Returns the active `mailquilt dev` preview URL when `MAILQUILT_DEV_URL` (or `--dev-url`) is set, or instructions to start it. |

## Security

- Every file read and write is restricted to the configured workspace root (`--root`, defaulting to `process.cwd()`). Path traversal (`..`), absolute paths outside the root, and symlinks pointing outside the root are refused.
- Every document is validated through `loadDocument()` from `@mailquilt/core`; malformed or invalid JSON is refused rather than silently repaired.
- `apply_commands` executes in memory and writes atomically only after every Command succeeds.

[Docs](https://editor.mailquilt.com) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
