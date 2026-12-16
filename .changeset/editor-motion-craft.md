---
"@mailquilt/editor": patch
---

Refine editor motion craft, gesture physics, keyboard responsiveness, and reduced-motion accessibility:

- Remove high-frequency and decorative motion: eliminate `.simple-quick-bar` entrance animation on block selection, decorative hover lifts on start-screen cards and collaborator avatars, paint-heavy `box-shadow` transition on the media search input, and dead `transform-origin` declarations.
- Suppress entrance animations on keyboard-initiated surfaces (`Mod-j` AI bar, keyboard-opened Add picker, and keyboard-opened Color Picker) via `data-instant`.
- Fix `prefers-reduced-motion: reduce` so switch knobs no longer slide 16px, tooltip fade duration (`--_mq-dur-tip`) collapses cleanly, export chevron rotation is motion-gated, and collaboration controls preserve color/opacity feedback instead of blanket `transition: none`.
- Upgrade the custom Color Picker popover and desktop Check fix notes to origin-aware `scale(0.97)` + `opacity` entrances with RTL support and mid-transition-safe anchor math, and fix RTL `transform-origin` on tooltips, locale menus, and floating panels.
- Improve phone bottom-sheet drag-to-close physics with a sliding 80ms velocity window and sample freshness check, interruptible WAAPI snap-back, and safe inline `translate` cleanup.
- Tokenize remaining press transitions onto `--_mq-dur-press` / `--_mq-press-scale`, gate Shell message action hovers behind `(hover: hover) and (pointer: fine)`, delay media skeleton pulse by 250ms, and align floating refusal notice entrance with Shell notices.
