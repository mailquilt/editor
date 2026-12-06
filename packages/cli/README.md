# @mailquilt/cli

Command-line interface for Mail Quilt: render email HTML and plain text, check emails in CI, launch the MCP server, and edit a local folder of email JSON files live in your browser.

## Install

```bash
npm install -D @mailquilt/cli
```

Or run with `npx`:

```bash
npx @mailquilt/cli --help
```

## Commands

### `mailquilt render`

Render a validated Mail Quilt JSON email to email-client HTML or plain text.

```bash
mailquilt render emails/welcome.json --out dist/welcome.html
mailquilt render emails/welcome.json --text --out dist/welcome.txt
mailquilt render emails/welcome.json --social-icons-url https://cdn.example.com/mail-icons/
```

Options:

- `--out <path>` — write output to a file instead of `stdout`
- `--text` — render plain text via `renderText()` instead of HTML
- `--social-icons-url <url>` — base URL for Social Block icons

Exits non-zero with a clear `stderr` message if the file cannot be read, is invalid JSON, or is refused by `loadDocument()`.

### `mailquilt check`

Run Mail Quilt's `checkEmail()` as a zero-config CI gate for email pull requests. Exits non-zero whenever any Problem exists or the document is refused.

```bash
mailquilt check emails/welcome.json
mailquilt check emails/welcome.json --json
mailquilt check emails/welcome.json --merge-tags '[{"name":"first_name"},{"name":"unsubscribe_url","unsubscribe":true}]'
mailquilt check emails/welcome.json --merge-tags merge-tags.json --strict
```

Options:

- `--merge-tags <json-or-file>` — inline JSON array or path to a JSON file listing Merge Tags (`string` or `{ name, unsubscribe? }`)
- `--strict` — also fail if the file used an older migrated document format version
- `--json` — print machine-readable JSON (`{ file, passed, problemCount, problems }`)

### `mailquilt mcp`

Launch [`@mailquilt/mcp`](../mcp/README.md) over stdio scoped to `--root` (default: current working directory).

```bash
mailquilt mcp --root ./emails
```

Options:

- `--root <dir>` — workspace root directory (all reads and writes are confined inside it)
- `--dev-url <url>` — active `mailquilt dev` URL (default: `MAILQUILT_DEV_URL`)

### `mailquilt dev`

Start a localhost-only (`127.0.0.1`) live editor and preview server over a folder of `.json` email files (default: `./emails`). Creates a starter `welcome.json` if the folder is empty.

```bash
mailquilt dev ./emails --port 4173 --open
```

Options:

- `--port <port>` — port on `127.0.0.1` (default: `4173`)
- `--open` — open the editor URL in your default browser

Security guarantees:

- Binds strictly to `127.0.0.1`.
- Validates `Host`, `Origin`, and `Sec-Fetch-Site` headers against the local server origin.
- Blocks path traversal (`..`) and symlinks escaping the watched folder.
- Validates every save through `loadDocument()` before writing atomically to disk.

## Local MCP + live editor workflow

Run the local editor in one terminal:

```bash
mailquilt dev ./emails --port 4173 --open
```

Configure your coding agent (Claude Code, Cursor, or Codex) to run `mailquilt mcp --root ./emails` with `MAILQUILT_DEV_URL=http://127.0.0.1:4173`:

```json
{
  "mcpServers": {
    "mailquilt": {
      "command": "npx",
      "args": ["-y", "@mailquilt/cli", "mcp", "--root", "./emails"],
      "env": {
        "MAILQUILT_DEV_URL": "http://127.0.0.1:4173"
      }
    }
  }
}
```

When the agent edits an email via `apply_commands`, `mailquilt dev` detects the disk change and broadcasts an SSE update so `<mail-quilt-shell>` reloads live in your browser. Edits made visually in the browser write back to the same JSON file.

[Docs](https://editor.mailquilt.com) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
