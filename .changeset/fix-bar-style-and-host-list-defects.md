---
"@mailquilt/core": patch
"@mailquilt/renderer": patch
"@mailquilt/editor": patch
---

Fix Selection bar, More panel, format bar, Style panel, and host-list handling across `<mail-quilt>`:

- `@mailquilt/core`: reject non-string values in `isMergeTagName` and share `parseColor`, `sameColor`, `isSolidColor`, `rowBackground`, `BUTTON_CORNERS`, `fontSizeField`, and `TEXT_LOOK` through `@mailquilt/core/internal`.
- `@mailquilt/renderer`: delegate color comparison and Row background resolution to `@mailquilt/core/internal`.
- `@mailquilt/editor`:
  - Focus: skip disabled controls in bar popovers and describe all-disabled popovers (`aria-describedby`), keep More and format-bar `aria-keyshortcuts`/key hints scoped to controls that respond when focused, blur inputs cleanly on outside actions/Tab, keep Escape/Tab/Blur dismissal working for Merge Tag pickers and bar popovers after window blur, and leave a text picker open on a press that keeps focus in the text, such as a drag handle's.
  - Panels and Selection bar: keep More open when a Column is selected cleanly without leaving stale inline popovers, prune per-side padding state when its Row, Column or Block is gone, drop per-item list drafts alongside whole-field drafts, keep refused `<select>` values visible with `aria-invalid="true"` until discarded on Escape, and consolidate switch styles and text/number/toggle controls.
  - Style Mode: preserve `rgba()` alpha and Column/Box/border swatches in "In this email" (excluding non-solid swatches for solid-only settings), ignore non-primary clicks on the shade canvas, keep Style popovers open and aligned when commits shrink `.style-body` or the host applies CSS scaling, persist refused hex/size alerts under Style settings until fixed/undone/escaped, keep a Phone value when removing it would show a different desktop value, and align Video/Link/Button-Phone callouts and canvas reach marks.
  - Host lists: validate `mergeTags` and guard `fonts` against non-iterable or malformed host inputs with console errors instead of throwing, and keep a Merge Tag whose name is spaces alone, as core accepts it.
