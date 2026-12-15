---
"@mailquilt/editor": minor
---

Complete headless top-bar panel controls and editor ergonomics:

- Add `openAddPanel()`, `closeAddPanel()`, `openAi()`, `closeAi()`, `openComments()`, `closeComments()`, and `openHtmlSwitch()` imperative methods on `<mailquilt-editor>` and `<mailquilt-shell>`.
- Expose `notOnDevice` (`"fold" | "fade" | "hide"`, attribute `not-on-device`) and the `NotOnDevice` type publicly on `<mailquilt-editor>` (including React/Svelte JSX types and Custom Elements Manifest).
- Stabilize `richTextPlugins` so passing an inline function in React no longer destroys and remounts mounted ProseMirror views on re-render.
