---
"@mailquilt/editor": minor
"@mailquilt/react": minor
---

Add Format `v5` Editor and React UI following Direction A (Paper-Native Direct Authoring):

- **Host API:** Add `customBlocks` and `allowHtmlBlock` (default `false`) across `<mail-quilt>`, `<mail-quilt-shell>`, `MailQuilt`, and `MailQuiltShell` (Vue and Svelte template types automatically inherit them from `element-props.ts`), and export `defineCustomBlock`, `countdownBlock`, `BUILTIN_CUSTOM_BLOCKS`, and v5 TypeScript types.
- **Table Block:** Direct inline cell editing with keyboard activation (`Enter` on a selected Table Block, `Tab`/`Shift+Tab`/`Enter`/`Escape` across cells), desktop `+ Row` / `+` edge pills, keyboard-navigable `⋯` overflow menu targeting the active or last-focused row/column, and Inspector Structure & Appearance controls.
- **HTML Block:** Opt-in `allowHtmlBlock` gate with Shadow-DOM-isolated sanitized live preview (`<mq-isolated-html>`) blocking link navigation, inline `Preview | Code` toggle, accurate sanitization removal count pill, disabled read-only notice, and phone modal sheet.
- **Custom Blocks & Built-in Countdown:** First-class Add panel, `/` slash menu, and drag-and-drop tiles, self-contained live-ticking `<mq-countdown-preview>` (Boxed, Minimal, Pill, Expired, dynamic image URL), isolated custom previews with distinct unregistered/empty/error states, and auto-generated Inspector supporting all 10 `PublicSettingsField` types.
- **Row & Column Background Images:** Compact Inspector 40×40 thumbnail strip with broken-image fallback, `Cover | Contain | Auto` sizing, 3×3 focal point grid (`radiogroup` with arrow/`Home`/`End` navigation and coalesced undo), Repeat dropdown, and live canvas rendering.
- **Expanded Phone Overrides & `reverseOnPhone`:** Phone-specific `Align` (including Image `Align`), Spacer `Height`, Video & Table `Font size`, and Row `Reverse columns on phone` toggle and canvas stacking.
- **Check Mode Editable Plain Text:** `Auto | Custom` switch beside `Copy text`, editable plain-text textarea with character count, blur-grouped undo, and 1-step `Reset to auto`, sample-values read-only guard, and `Fix` routing for `plainText` merge-tag issues.
