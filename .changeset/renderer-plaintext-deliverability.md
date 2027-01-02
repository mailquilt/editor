---
"@mailquilt/renderer": minor
---

Export hardened `htmlToPlainText()` (and `HtmlToPlainTextOptions`) with linear-time hidden preheader stripping for `[data-mq-preheader="true"]`, `[data-mailquilt-preheader]`, and inline `display:none` `<div>`/`<span>` elements plus configurable `maxDepth`. Add `disabledChecks`, `trackingOverhead` (`CheckTrackingOverhead`), and opt-in `deliverability` (`DeliverabilityCheckOptions`) to `CheckEmailOptions`.
