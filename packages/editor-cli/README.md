# @mailquilt/editor-cli

Command-line interface for Mailquilt Editor (`mailquilt-editor`): render email HTML and plain text, check emails in CI, import Unlayer/Beefree/MJML/HTML templates, copy social icons for self-hosting, and edit a local folder of Git-tracked email JSON files live in your browser.

Part of the standalone MIT [Mailquilt Editor](https://editor.mailquilt.com/docs/packages) suite: a Web Component email editor, direct email HTML compiler (no MJML), and WCAG 2.2 AA tested ([accessibility statement](https://editor.mailquilt.com/docs/accessibility)) for any web app.

## Prerequisites

- **Node.js `>=22`** (Node-only CLI).
- **ES modules only** (`"type": "module"`). No CommonJS `require()` build.

## Install

```bash
npm install -D @mailquilt/editor-cli
```

Or run on demand with `npx`:

```bash
npx @mailquilt/editor-cli --help
```

Global flags: `-h, --help` and `-v, --version`.

## Quick start

```bash
# Import an existing MJML or HTML template into Format v7 JSON
npx @mailquilt/editor-cli import campaign.mjml -o emails/campaign.json

# Run pre-flight checks in CI (exits non-zero on blocking Problems)
npx @mailquilt/editor-cli check emails/campaign.json --compatibility --json

# Render email-client HTML and plain text
npx @mailquilt/editor-cli render emails/campaign.json --out dist/campaign.html
npx @mailquilt/editor-cli render emails/campaign.json --text --out dist/campaign.txt

# Open the live localhost editor synced with ./emails/*.json
npx @mailquilt/editor-cli dev ./emails --port 4173 --open
```

## Commands

### `mailquilt-editor render`

Render a validated Mailquilt JSON email (`BlocksDocument` or `HtmlDocument`) to email-client HTML or plain text.

```bash
mailquilt-editor render emails/welcome.json --out dist/welcome.html
mailquilt-editor render emails/welcome.json --text --out dist/welcome.txt
mailquilt-editor render emails/welcome.json --locale ar --syntax liquid --out dist/welcome-ar.html
mailquilt-editor render emails/welcome.json --persona personas/pro.json --out dist/preview.html
mailquilt-editor render emails/welcome.json --social-icons-url https://cdn.example.com/mail-icons/
```

Options:

- `-o, --out <path>`: write output to a file instead of `stdout`
- `--text`: render plain text via `renderText()` instead of HTML
- `--locale <code>`: render a translation variant from `document.translations[code]`
- `--syntax <preset|json>`: emit ESP syntax (`handlebars`, `liquid`, `jinja`, `mailchimp`, or custom JSON `{"open","close"}`)
- `--persona <json-or-file>`: evaluate Conditions, Loops, and Merge Tags against a `TestPersona` (or plain key/value object)
- `--social-icons-url <url>`: base URL for Social Block icons
- `-h, --help`: show command help

Pass `-` as the file argument to read email JSON from `stdin`. Exits non-zero with a `stderr` message if the input cannot be read, is invalid JSON, or is refused by `loadDocument()`.

### `mailquilt-editor check`

Run `checkEmail()` as a zero-config CI gate for email pull requests. Exits non-zero when any **blocking** Problem (`severity !== "advisory"`) exists, a `--strict` migration check fails, or the document is refused.

```bash
mailquilt-editor check emails/welcome.json
mailquilt-editor check emails/welcome.json --brand brand.json --compatibility --json
mailquilt-editor check emails/welcome.json --merge-tags merge-tags.json --require-fallbacks --strict
```

Options:

- `--merge-tags <json-or-file>`: inline JSON array or path to a JSON file listing Merge Tags (`string` or `{ name, unsubscribe? }`)
- `--brand <json-or-file>`: `BrandCheckOptions` JSON string or file path
- `--subject <text>`: email subject line checked for unknown/malformed Merge Tags and Brand disallowed words
- `--compatibility`: include offline Can I email advisories (`severity: "advisory"`, non-blocking)
- `--compatibility-clients <csv>`: filter compatibility advisories to comma-separated email clients (enables compatibility checks)
- `--compatibility-features <csv>`: filter compatibility advisories to comma-separated features (enables compatibility checks)
- `--locale <code>`: check a specific translation variant
- `--syntax <preset|json>`: target ESP syntax (`handlebars`, `liquid`, `jinja`, `mailchimp`, or custom JSON `{"open","close"}`)
- `--persona <json-or-file>`: evaluate a `TestPersona` (or plain key/value object) before checking
- `--require-fallbacks`: flag Merge Tags missing fallback text (`missing-merge-tag-fallback`)
- `--social-icons-url <url>`: base URL for Social Block icons when measuring HTML size
- `--strict`: fail if the file used an older migrated document format version
- `--json`: print machine-readable JSON (`{ file, passed, problemCount, advisoryCount?, migratedFrom?, strictFailure?, problems, error? }`)
- `-h, --help`: show command help

Pass `-` as the file argument to read email JSON from `stdin`.

### `mailquilt-editor import`

Convert Unlayer JSON, Beefree JSON, MJML, or raw HTML into a validated Format `v7` `BlocksDocument`.

```bash
mailquilt-editor import campaign.mjml -o emails/campaign.json
mailquilt-editor import unlayer.json --from unlayer --out emails/unlayer.json
mailquilt-editor import legacy.html --no-html-fallback --language en --json
```

Options:

- `--from <format>`: `auto` (default), `html`, `mjml`, `unlayer`, or `beefree`
- `-o, --out <path>`: write JSON output to a file instead of `stdout`
- `--no-html-fallback`: downgrade unrecognized HTML fragments to plain text instead of wrapping them in sanitized HTML Blocks
- `--language <code>`: set `settings.language` on the imported document
- `--json`: print `{ ok: true, format, warnings, document }` (or `{ ok: true, format, out, warnings }` when combined with `-o/--out`) as JSON
- `-h, --help`: show command help

Pass `-` as the file argument to read input from `stdin`.

### `mailquilt-editor copy-icons`

Copy `@mailquilt/renderer`'s packaged social icon PNG files and `NOTICE.md` into `<destDir>` so you can serve them from your own storage or CDN instead of jsDelivr.

```bash
mailquilt-editor copy-icons ./public/email-icons
mailquilt-editor copy-icons ./public/email-icons --json
```

Options:

- `--json`: print machine-readable JSON output
- `-h, --help`: show command help

### `mailquilt-editor dev`

Start a localhost-only (`127.0.0.1`) live editor and preview server over a folder of `.json` email files (default: `./emails`). Creates a starter `welcome.json` if the folder is empty.

```bash
mailquilt-editor dev ./emails --port 4173 --open
```

Options:

- `--port <port>`: port on `127.0.0.1` (default: `4173`)
- `--open`: open the editor URL in your default browser
- `-h, --help`: show command help

When an external tool or coding agent edits an email JSON file on disk, `mailquilt-editor dev` broadcasts an SSE update so `<mailquilt-shell>` reloads live in your browser; visual edits in the browser save atomically back to disk.

## Programmatic exports

`@mailquilt/editor-cli` also exports `runCli()`, `runRender()`, `runCheck()`, `runImport()`, `runCopyIcons()`, `runDev()`, `startDevServer()`, and `listEmailFiles()` for embedding CLI workflows inside custom Node scripts or tests.

## Important defaults and gotchas

- **Blocking vs advisory exit codes:** `mailquilt-editor check --compatibility` reports Can I email advisories (`severity: "advisory"`) without failing CI; only blocking Problems (`severity !== "advisory"`) or `--strict` format-migration failures return a non-zero exit code.
- **Strict localhost security in `mailquilt-editor dev`:** Binds strictly to `127.0.0.1`, validates `Host`, `Origin`, and `Sec-Fetch-Site` headers, rejects path traversal (`..`) and escaping symlinks, and validates every save through `loadDocument()` before writing atomically.

## Related packages

- [`@mailquilt/core`](https://www.npmjs.com/package/@mailquilt/core): Format `v7` schemas, Commands, and Operations.
- [`@mailquilt/renderer`](https://www.npmjs.com/package/@mailquilt/renderer): HTML/plain-text rendering and `checkEmail()`.
- [`@mailquilt/importers`](https://www.npmjs.com/package/@mailquilt/importers): Unlayer, Beefree, MJML, and raw HTML importers.
- [`@mailquilt/editor`](https://www.npmjs.com/package/@mailquilt/editor): `<mailquilt-editor>` and `<mailquilt-shell>` Web Components.

[Docs](https://editor.mailquilt.com/docs/cli) · [Playground](https://editor.mailquilt.com/playground) · [Source](https://github.com/mailquilt/editor) · MIT
