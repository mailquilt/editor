# @mailquilt/ai

## 0.11.0

### Patch Changes

- Updated dependencies [fe4058f]
  - @mailquilt/core@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [ba23347]
  - @mailquilt/core@0.10.0

## 0.9.0

### Minor Changes

- 3ce3b4c: Add Format `v6` rendering, governance checks, CLI flags, MCP parameters, and AI localization support:
  
  - **Multi-ESP rendering & Persona evaluation (`@mailquilt/renderer`):** `renderEmail()`, `renderText()`, and `checkEmail()` accept optional `locale`, `mergeTagSyntax` (`handlebars`, `liquid`, `jinja`, `mailchimp`, or custom `{ open, close }`), and `persona` (`TestPersona`) to either emit native ESP template wrappers (`{% if %}`, `{% for %}`, `{{#if}}`, `{{#each}}`, `*|IF|*|`) or evaluate Conditions, Loops, and Merge Tag fallbacks for a Persona.
  - **RTL & Translations (`@mailquilt/renderer`):** Automatic `<html dir="rtl">`, `<body dir="rtl">`, right-aligned default copy, flipped list indentation, and Outlook MSO RTL table attributes, plus `checkEmail()` rules `rtl-direction-mismatch` (with 1-click fix), `missing-translation`, and opt-in `missing-merge-tag-fallback`.
  - **CLI & MCP (`@mailquilt/cli`, `@mailquilt/mcp`):** Add `--locale`, `--syntax`, `--persona`, and `--require-fallbacks` flags to `mailquilt render` and `mailquilt check`, and matching parameters to MCP `render_html`, `render_text`, and `check_email`.
  - **AI (`@mailquilt/ai`):** Add lock-aware prompt rules and `translateEmail()` returning validated `setTranslation` commands.

### Patch Changes

- Updated dependencies [92414f8]
  - @mailquilt/core@0.9.0

## 0.8.0

### Patch Changes

- @mailquilt/core@0.8.0

## 0.7.0

### Minor Changes

- fc20cf5: Add document format v5 foundation with lossless v1–v4 migration and frozen v4 JSON Schema:
  
  - Export pure, zero-dependency `sanitizeEmailHtml()` from `@mailquilt/core` with tag/attribute/CSS allowlisting, URL scheme validation, Merge Tag preservation, and recursive Outlook MSO conditional comment sanitization.
  - Add optional `backgroundImage` (`BackgroundImage`) on Rows and Columns, rendered with CSS and Outlook VML `<v:rect>` / `<v:fill>`, plus `checkEmail()` unknown Merge Tag validation for background image URLs.
  - Add Row `reverseOnPhone` (rendered with MJML `direction="rtl"` and Outlook MSO RTL tables) and expanded Phone overrides (`align` on Text, Heading, Button, Social, Menu, and Image; `height` on Spacer; `fontSize` on Video).
  - Add editable `settings.plainText` on `EmailSettings`, supported by `renderText(document, { sampleValues })` and checked for unknown Merge Tags in `checkEmail()`.
- cbc97a4: Add 1-file declarative Custom Blocks API (`defineCustomBlock`), built-in `countdownBlock`, HTML Block (`html`), Table Block (`table`), and Custom Block (`custom`) across Format v5, `@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/mcp`, `@mailquilt/ai`, and compile-safe `@mailquilt/editor` support.

### Patch Changes

- Updated dependencies [fc20cf5]
- Updated dependencies [cbc97a4]
  - @mailquilt/core@0.7.0

## 0.6.0

### Minor Changes

- Initial public release of `@mailquilt/ai`: a tree-shakeable, provider-agnostic BYO AI engine backed dynamically by `@mailquilt/core` schemas for prompt-to-email generation, validated Command edits with structured visual Canvas Diffs, inline text rewrite, brand CSS/HTML to Email style extraction, and 1-click Check Problem auto-fixes.

### Patch Changes

- @mailquilt/core@0.6.0
