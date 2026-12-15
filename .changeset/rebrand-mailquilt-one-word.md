---
"@mailquilt/ai": minor
"@mailquilt/cli": patch
"@mailquilt/core": patch
"@mailquilt/editor": minor
"@mailquilt/importers": patch
"@mailquilt/mcp": patch
"@mailquilt/renderer": patch
"@mailquilt/templates": patch
---

Breaking: unify branding to single-word **Mailquilt** across all packages, Web Components, TypeScript APIs, schemas, UI strings/locales, CLI, MCP, and agent skill.

- **`@mailquilt/editor` (Breaking):** rename custom elements `<mail-quilt>` → `<mailquilt-editor>` and `<mail-quilt-shell>` → `<mailquilt-shell>`, rename shipped classes and types (`MailQuilt` → `MailquiltEditor`, `MailQuiltShell` → `MailquiltShell`, `MailQuiltChangeEvent` → `MailquiltChangeEvent`, `MailQuiltErrorEvent` → `MailquiltErrorEvent`, `MailQuiltPresenceEvent` → `MailquiltPresenceEvent`, `MailQuiltStrings` → `MailquiltStrings`, `MailQuiltLocale` → `MailquiltLocale`, `MailQuiltTheme` → `MailquiltTheme`, `MailQuiltChrome` → `MailquiltChrome`, `MailQuiltPreset` → `MailquiltPreset`), update clipboard attribute `data-mail-quilt` → `data-mailquilt` and storage key `mail-quilt:not-on-device` → `mailquilt:not-on-device`, and update `"shell.exportJsonHelp"` across all 8 UI locales.
- **`@mailquilt/ai` (Breaking):** rename `MailQuiltAiClient` → `MailquiltAiClient`, update structured-output `schemaName` values (`MailQuilt*` → `Mailquilt*`), and update system prompts.
- **`@mailquilt/core`, `@mailquilt/renderer`, `@mailquilt/cli`, `@mailquilt/mcp`, `@mailquilt/importers`, `@mailquilt/templates`:** update Format `v7` JSON Schema metadata, CLI help and dev shell (`<mailquilt-shell>`), MCP server/tool descriptions, importer messages, package descriptions, and READMEs to `Mailquilt`.
