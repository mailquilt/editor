---
"@mailquilt/core": patch
"@mailquilt/renderer": minor
"@mailquilt/editor": minor
---

Strengthen Check Mode and `checkEmail()` pre-flight email QA across accessibility, dynamic content, dark mode, deliverability, and editor wiring:

- `@mailquilt/core`: fix Countdown Block contrast validation for `"pill"` (`4.5:1`), `"minimal"` digits, and `labelColor` (`4.5:1`).
- `@mailquilt/renderer`: fix loop `itemAlias` scoping, persona pre-substitution tag/unsubscribe checks, localized `rtl-direction-mismatch`/`missing-translation` targeting, HTML Block accessibility & pre-sanitization CSS checks, `HtmlDocument` comment/unquoted-attribute/template inspection, `checkableLinkUrls(doc, { locale, persona })`, and digit-containing brand word boundaries; add `malformed-merge-tag`, `empty-plain-text`, custom plain-text unsubscribe check, `placeholder-link`, `style-too-large` (Gmail 16 KB & body `<style>`), `unsupported-dynamic-syntax`, multilingual `vague-link-text` across all 8 locales, `subject` validation, and new offline `compatibility` advisories (`image-format`, `insecure-image`, `gmail-size-warning`, `small-font-size`, `email-too-wide`, `url-shortener`, `html-tags`, `dark-mode-contrast`, `heading-hierarchy`).
- `@mailquilt/editor`: fix Custom Plain Text persona data leak and enable Custom Plain Text editing on `HtmlDocument`, wire `requireMergeTagFallbacks` and `subject` into Check Mode, forward `locale`/`persona` into `runCheckLinks()` and abort stale link checks on persona/syntax switch, fix loop row ID resolution, HTML Block/Row/Column fix focus, Email Inspector `showSetting("direction")`, dark-mode simulator `url(...#hex)` preservation, and add translations for all new Check findings across all 8 locales.
