---
"@mailquilt/core": minor
"@mailquilt/editor": minor
---

Breaking: remove Style Mode (`Edit | Style | Check` → `Edit | Check`) and unify Email style controls (`Colors`, `Text`, and `Button corners`) with `Layout & Inbox` (`Width`, `Preheader`, `Language`, `Direction`) inside Edit Mode's Email Inspector:

- `@mailquilt/core`: narrow `CollaboratorPresence["mode"]` from `"edit" | "style" | "check"` to `"edit" | "check"`.
- `@mailquilt/editor`: narrow `Mode` (and `modes`, `mode`, `setMode()`, `getMode()`) to `"edit" | "check"`, remove `::part(style-panel)`, add `hideEmailStyle` / `hide-email-style` on `<mailquilt-editor>` and `<mailquilt-shell>` for brand-locked hosts, open desktop Font popovers beside the Inspector (matching Color popovers), and track bounded enclosing scroll containers so docked rails and the Inspector scroll independently inside fixed-height embeds.
