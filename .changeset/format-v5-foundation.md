---
"@mailquilt/core": minor
"@mailquilt/renderer": minor
"@mailquilt/ai": minor
---

Add document format v5 foundation with lossless v1–v4 migration and frozen v4 JSON Schema:

- Export pure, zero-dependency `sanitizeEmailHtml()` from `@mailquilt/core` with tag/attribute/CSS allowlisting, URL scheme validation, Merge Tag preservation, and recursive Outlook MSO conditional comment sanitization.
- Add optional `backgroundImage` (`BackgroundImage`) on Rows and Columns, rendered with CSS and Outlook VML `<v:rect>` / `<v:fill>`, plus `checkEmail()` unknown Merge Tag validation for background image URLs.
- Add Row `reverseOnPhone` (rendered with MJML `direction="rtl"` and Outlook MSO RTL tables) and expanded Phone overrides (`align` on Text, Heading, Button, Social, Menu, and Image; `height` on Spacer; `fontSize` on Video).
- Add editable `settings.plainText` on `EmailSettings`, supported by `renderText(document, { sampleValues })` and checked for unknown Merge Tags in `checkEmail()`.
