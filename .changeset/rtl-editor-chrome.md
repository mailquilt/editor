---
"@mailquilt/editor": minor
---

Mirror `<mailquilt-editor>` and `<mailquilt-shell>` chrome to RTL (`dir="rtl"`) when `strings.language` is a right-to-left language (such as `ar` or `he`):

- Drive `.ui` direction from `--_mq-ui-dir` / `--_mq-dir-sign` so RTL locales mirror the rail, Inspector, Add panel, switches, drawers, badges, and tooltips while LTR locales remain LTR even on RTL host pages.
- Explicitly isolate the `.email` canvas `dir` from editor chrome direction (keeping LTR emails LTR inside Arabic/Hebrew chrome) and keep geometric controls (HSV color picker, HTML code views) LTR.
- Fix `inset-inline-start: 50%` + `translateX(-50%)` centering on floating pickers/bars (`adding.ts`, `table-block-view.ts`, `simple-quick-bar.ts`) and RTL inline-end tooltip placement (`tooltips.ts`).
