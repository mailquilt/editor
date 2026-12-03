---
"@mailquilt/core": patch
"@mailquilt/renderer": patch
"@mailquilt/editor": patch
---

Fix IDN link scheme completion, Check mode edge cases, and media and clipboard guards:

- `@mailquilt/core`: include `EMAIL_LOOK.color` in the shared `@mailquilt/core/internal` look defaults.
- `@mailquilt/renderer`: share `GMAIL_CLIP_BYTES` via `@mailquilt/renderer/internal` and default `contrastOf` font size to `EMAIL_LOOK.fontSize`.
- `@mailquilt/editor`: support combining marks in IDN links and emails, reject out-of-range ports over 65535 on typed link entry, preserve Check tab count updates and queued screen reader announcements across async runs/tab switches, target Menu and Social unknown Merge Tag items on Fix, handle empty preheader descriptions without empty quotes, guard Video play-button uploads and recovery state, preserve CSS cascade specificity and skip non-queryable selectors when restoring pasted styles, ignore trailing `<br>` inside blocks when pasting HTML outside text, snapshot `Paste below` and dragged Saved Rows before async/mid-drag changes, support optional CLDR plural `MailQuiltStrings` overrides, and add `"shell.emptyEmail"` with `"topBar.emptyEmail"` fallback.
