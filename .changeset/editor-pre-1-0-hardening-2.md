---
"@mailquilt/editor": minor
---

Harden `<mailquilt-editor>` and `<mailquilt-shell>` for 1.0.0: hydrate inline styles in `<mq-isolated-html>` via CSSOM under strict CSP and cache stylesheets per document, preserve active translations across Simple-mode `/` inserts and remote primary-locale updates, close `readOnly` editing/drag/keyboard/Check-undo leaks and keep the phone readOnly Selection Dock keyboard-reachable, prevent in-frame link navigation in Check Mode previews (including WebKit/Safari), make Custom Block Inspector `settingsDraft` Escape handling draft-only, fix RTL horizontal inversions, keep UI synced on subscriber exceptions and `value = null` resets, reset comment submission state on disconnect/doc switch, harden `getLocale()`, annotate `pastedHtmlParser` with `: DOMParser`, sync locale copy/plurals, and short-circuit `hasHostListChanged` and early `<mailquilt-shell>` method syncs.

- **Breaking (types):** Removed three unused `StringId` keys (`"canvas.tapBlock"`, `"table.rowRemoved"`, and `"table.columnRemoved"`) from `STRINGS` and shipped locales before locking `StringId` in 1.0.0.
