---
"@mailquilt/editor": minor
"@mailquilt/react": minor
---

Add Format `v6` Editor & React UI — Dynamic Emails, Governance & Global:

- **Grouped Merge Tag Picker with Fallbacks:** Optional `group` headings and `fallback` values on `mergeTags` (with round-tripping in ProseMirror and HTML/text export).
- **Conditions & Loops (Progressive Disclosure):** Floating Right Inspector `+`/`−` Condition and Repeat controls on Rows and Blocks, plus the flush 21px architectural selection tab (`plan = pro | order.items`) on active canvas items.
- **Template Locking & Synced Rows:** Host props `canLock`, `canUnlock`, and `onSyncedRowChange`, a 3-way `Open | Design | All` Protection segmented control, lock refusal feedback, and single-row `Update all` / `Detach copy` Synced Row actions.
- **RTL & Translations:** `LTR | RTL` Email direction control in Style, RTL paper canvas (`dir="rtl"` while `.ui` chrome stays LTR), Host `availableLocales` topbar Locale switcher dropdown + quiet translation context strip, and built-in Arabic (`@mailquilt/editor/locales/ar`) and Hebrew (`@mailquilt/editor/locales/he`) UI locales.
- **Check Studio Persona Switcher & ESP Syntax:** Host `personas` and `mergeTagSyntax` props add an inline Persona dropdown pill, evaluation summary strip, and HTML ESP syntax switcher (`Handlebars | Liquid | Jinja | Mailchimp`) while preserving zero extra chrome when omitted.
