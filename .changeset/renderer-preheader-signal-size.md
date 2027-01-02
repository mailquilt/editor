---
"@mailquilt/renderer": patch
---

Harden preheader HTML with `data-mq-preheader="true"`, `mso-hide:all`, and invisible preview padding, and skip preheader divs when converting HTML to plain text. Resolve `CheckAbortSignal` to standard `AbortSignal` when available in DOM or Node TypeScript libs so hosts can pass `context.signal` straight to `fetch` without casts. Report stricter `brand.maxHtmlKilobytes` limits ahead of the 102 KB Gmail clip warning when an email exceeds both.
