---
"@mailquilt/editor": minor
"@mailquilt/react": minor
---

Add Format `v5` Editor and React UI following Direction A (Paper-Native Direct Authoring):

- **Host API:** Add `customBlocks` and `allowHtmlBlock` (default `false`) across `<mail-quilt>`, `<mail-quilt-shell>`, `MailQuilt`, `MailQuiltShell`, Vue, and Svelte types, and export `defineCustomBlock`, `countdownBlock`, `BUILTIN_CUSTOM_BLOCKS`, and v5 TypeScript types.
- **Table Block:** Direct inline cell editing with keyboard navigation (`Tab`/`Shift+Tab`/`Enter`/`Escape`), desktop `+ Row` / `+` edge pills, overflow menu, and Inspector Structure & Appearance controls.
- **HTML Block:** Opt-in `allowHtmlBlock` gate with sanitized live preview, inline `Preview | Code` toggle, sanitization pill, disabled read-only notice, and phone modal sheet.
- **Custom Blocks & Built-in Countdown:** First-class Add panel, `/` slash menu, and drag-and-drop tiles, live ticking Countdown preview (Boxed, Minimal, Pill, Expired, dynamic image URL), unregistered block dashed slot, and auto-generated Inspector supporting all 10 `PublicSettingsField` types.
- **Row & Column Background Images:** Compact Inspector thumbnail strip, `Cover | Contain | Auto` sizing, 3×3 focal point grid (`radiogroup`), Repeat dropdown, and live canvas rendering.
- **Expanded Phone Overrides & `reverseOnPhone`:** Phone-specific `Align` (including Image `Align`), Spacer `Height`, Video & Table `Font size`, and Row `Reverse columns on phone` toggle and canvas stacking.
- **Check Mode Editable Plain Text:** `Auto | Custom` switch beside `Copy text`, editable plain-text textarea with character count and 1-step `Reset to auto`, sample-values read-only guard, and `Fix` routing for `plainText` merge-tag issues.
