# @mailquilt/cli

## 0.11.0

### Patch Changes

- Updated dependencies [fe4058f]
- Updated dependencies [31d5e2b]
  - @mailquilt/core@0.11.0
  - @mailquilt/editor@0.11.0
  - @mailquilt/importers@0.11.0
  - @mailquilt/mcp@0.11.0
  - @mailquilt/renderer@0.11.0

## 0.10.0

### Minor Changes

- f893f66: Ship `@mailquilt/importers` (HTML, MJML, Unlayer, and Beefree importers to Format v7 `BlocksDocument`) and add Full HTML (`HtmlDocument`) support across `@mailquilt/renderer`, `@mailquilt/cli` (`mailquilt import`, `render`, `check`), and `@mailquilt/mcp` (`import_email`, `read_email`, `render_html`, `render_text`, `check_email`).

### Patch Changes

- Updated dependencies [25f99f3]
- Updated dependencies [ba23347]
- Updated dependencies [f893f66]
  - @mailquilt/editor@0.10.0
  - @mailquilt/core@0.10.0
  - @mailquilt/importers@0.10.0
  - @mailquilt/renderer@0.10.0
  - @mailquilt/mcp@0.10.0

## 0.9.0

### Minor Changes

- 3ce3b4c: Add Format `v6` rendering, governance checks, CLI flags, MCP parameters, and AI localization support:
  
  - **Multi-ESP rendering & Persona evaluation (`@mailquilt/renderer`):** `renderEmail()`, `renderText()`, and `checkEmail()` accept optional `locale`, `mergeTagSyntax` (`handlebars`, `liquid`, `jinja`, `mailchimp`, or custom `{ open, close }`), and `persona` (`TestPersona`) to either emit native ESP template wrappers (`{% if %}`, `{% for %}`, `{{#if}}`, `{{#each}}`, `*|IF|*|`) or evaluate Conditions, Loops, and Merge Tag fallbacks for a Persona.
  - **RTL & Translations (`@mailquilt/renderer`):** Automatic `<html dir="rtl">`, `<body dir="rtl">`, right-aligned default copy, flipped list indentation, and Outlook MSO RTL table attributes, plus `checkEmail()` rules `rtl-direction-mismatch` (with 1-click fix), `missing-translation`, and opt-in `missing-merge-tag-fallback`.
  - **CLI & MCP (`@mailquilt/cli`, `@mailquilt/mcp`):** Add `--locale`, `--syntax`, `--persona`, and `--require-fallbacks` flags to `mailquilt render` and `mailquilt check`, and matching parameters to MCP `render_html`, `render_text`, and `check_email`.
  - **AI (`@mailquilt/ai`):** Add lock-aware prompt rules and `translateEmail()` returning validated `setTranslation` commands.

### Patch Changes

- Updated dependencies [39ef40d]
- Updated dependencies [92414f8]
- Updated dependencies [75a56ea]
- Updated dependencies [3ce3b4c]
- Updated dependencies [6ed306b]
  - @mailquilt/editor@0.9.0
  - @mailquilt/core@0.9.0
  - @mailquilt/renderer@0.9.0
  - @mailquilt/mcp@0.9.0

## 0.8.0

### Minor Changes

- 169a517: Expand `checkEmail()`, `mailquilt check`, and MCP `check_email` with Brand Check guardrails (approved colors with nearest-color 1-click fixes, approved fonts, disallowed words, allowed link domains, and optional HTML size cap), offline Can I email HTML/CSS compatibility advisories, opt-in async broken-link validation (`checkLinks`), and sync/async custom host rules (`rules`).

### Patch Changes

- Updated dependencies [169a517]
- Updated dependencies [95b43d6]
- Updated dependencies [4edab7b]
  - @mailquilt/renderer@0.8.0
  - @mailquilt/mcp@0.8.0
  - @mailquilt/editor@0.8.0
  - @mailquilt/core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [5ca3fd2]
- Updated dependencies [fc20cf5]
- Updated dependencies [cbc97a4]
- Updated dependencies [09f2706]
  - @mailquilt/renderer@0.7.0
  - @mailquilt/core@0.7.0
  - @mailquilt/mcp@0.7.0
  - @mailquilt/editor@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [2024c2a]
- Updated dependencies [162f0e3]
- Updated dependencies [0098777]
  - @mailquilt/editor@0.6.0
  - @mailquilt/core@0.6.0
  - @mailquilt/mcp@0.6.0
  - @mailquilt/renderer@0.6.0

## 0.5.0

### Minor Changes

- Initial release of three new MIT-licensed packages for Mail Quilt 0.5.0:
  
  - `@mailquilt/templates`: 16 production-ready Starter emails and 16 Saved Rows in format v4 with zero runtime dependencies and tree-shakeable individual exports.
  - `@mailquilt/mcp`: standalone stdio JSON-RPC 2.0 MCP server (`mailquilt-mcp`) backed by `@mailquilt/core` and `@mailquilt/renderer` with 8 tools (`list_block_types`, `create_email`, `read_email`, `apply_commands`, `render_html`, `render_text`, `check_email`, `get_preview_url`).
  - `@mailquilt/cli`: command-line interface (`mailquilt`) with `render`, `check`, `mcp`, and localhost-only `mailquilt dev` live editing mode.

### Patch Changes

- Updated dependencies
- Updated dependencies [20db0f7]
- Updated dependencies [61395bd]
  - @mailquilt/mcp@0.5.0
  - @mailquilt/editor@0.5.0
  - @mailquilt/core@0.5.0
  - @mailquilt/renderer@0.5.0
