---
"@mailquilt/editor": minor
---

Refine the editor and Shell visual system, iconography, controls, and error presentation:

- Unify the light and dark theme hierarchy in `theme.ts` with 3-tier dark elevation, harmonized recessed input wells (`--_mq-surface-well` / `--_mq-surface-well-nested`), gentle control borders, and matched `30px` desktop / `40px` phone segmented controls across the Inspector, Style, Check, HTML, and collaboration panels.
- Replace custom inline SVGs with a cohesive MIT Hugeicons icon set across every toolbar, panel, and sheet.
- Replace native browser `<input type="color">` controls with a unified custom Color Picker popover (and phone bottom sheet) shared across the Inspector, Style, and Simple bar.
- Move explanatory field helper copy into accessible `(i)` info tooltips, add warm-delay hover tooltips with shortcut badges, and refine drag handles, selection tags, and focus transitions.
- Remove the duplicate desktop `+` popover inside the Rows drawer (keeping the left-rail `+` Add drawer as the single desktop insertion surface) and move `Switch to HTML mode` into `<mailquilt-shell>`'s `⋯` menu while keeping `Blocks` directly visible in Full HTML Mode.
- Float `<mailquilt-shell>` error notices over the bottom of the workspace without shifting the email layout, clamping multi-error refusals with an expandable scrollable monospace details list, copy action, and focus-restoring dismiss button.
