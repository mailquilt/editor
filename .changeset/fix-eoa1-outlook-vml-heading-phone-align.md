---
"@mailquilt/renderer": patch
---

Fix two Format v5 rendering issues caught in the 0.7.0 Email on Acid #1 pass:

- Use each Column's exact desktop pixel width (`style="width:…px;"`), MJML-aligned `<v:fill origin="0, 0" position="0, 0" size="1,1" aspect="…">`, and `background:` shorthand on Column background images so Classic Outlook (2016–2024 / Microsoft 365) no longer overflows or clips content and T-Online renders Column background images cleanly.
- Target the inner `<h1>`/`<h2>`/`<h3>` element in `@media (max-width:479px)` rules so Heading `phone.align` overrides apply on iOS Mail, Gmail mobile, and Outlook mobile.
