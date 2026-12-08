# @mailquilt/mcp

## 0.8.0

### Minor Changes

- 169a517: Expand `checkEmail()`, `mailquilt check`, and MCP `check_email` with Brand Check guardrails (approved colors with nearest-color 1-click fixes, approved fonts, disallowed words, allowed link domains, and optional HTML size cap), offline Can I email HTML/CSS compatibility advisories, opt-in async broken-link validation (`checkLinks`), and sync/async custom host rules (`rules`).

### Patch Changes

- Updated dependencies [169a517]
  - @mailquilt/renderer@0.8.0
  - @mailquilt/core@0.8.0

## 0.7.0

### Minor Changes

- cbc97a4: Add 1-file declarative Custom Blocks API (`defineCustomBlock`), built-in `countdownBlock`, HTML Block (`html`), Table Block (`table`), and Custom Block (`custom`) across Format v5, `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/mcp`, `@mailquilt/ai`, and compile-safe `@mailquilt/editor` support.

### Patch Changes

- Updated dependencies [5ca3fd2]
- Updated dependencies [fc20cf5]
- Updated dependencies [cbc97a4]
  - @mailquilt/renderer@0.7.0
  - @mailquilt/core@0.7.0

## 0.6.0

### Patch Changes

- @mailquilt/core@0.6.0
  - @mailquilt/renderer@0.6.0

## 0.5.0

### Minor Changes

- Initial release of three new MIT-licensed packages for Mail Quilt 0.5.0:
  
  - `@mailquilt/templates`: 16 production-ready Starter emails and 16 Saved Rows in format v4 with zero runtime dependencies and tree-shakeable individual exports.
  - `@mailquilt/mcp`: standalone stdio JSON-RPC 2.0 MCP server (`mailquilt-mcp`) backed by `@mailquilt/core` and `@mailquilt/renderer` with 8 tools (`list_block_types`, `create_email`, `read_email`, `apply_commands`, `render_html`, `render_text`, `check_email`, `get_preview_url`).
  - `@mailquilt/cli`: command-line interface (`mailquilt`) with `render`, `check`, `mcp`, and localhost-only `mailquilt dev` live editing mode.

### Patch Changes

- @mailquilt/core@0.5.0
  - @mailquilt/renderer@0.5.0
