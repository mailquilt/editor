---
"@mailquilt/renderer": patch
---

Harden `@mailquilt/renderer` HTML/text compilation, dynamic rendering, and pre-flight checks:

- Escape and sanitize Display Condition operands across Liquid, Jinja, Handlebars, and Mailchimp syntaxes to prevent ESP delimiter or HTML breakout.
- HTML-escape and URL-validate persona and `sampleValues` substitutions inside `HtmlDocument` and HTML Blocks via a single-pass HTML template substituter, and consistently rewrite unresolved Merge Tags for non-Handlebars syntaxes across all block types, rich-text links, background images, custom block data, `settings.language`, and `renderText()`.
- Honor `includeOutlookVml: false` on phone-only rows, fix RTL phone left alignment and button/social default alignment, emit `dir="rtl"` on Outlook `stackOnPhone: false` inner tables, and render text color/size in public `richTextToHtml()`.
- Eliminate false positives and gaps in `checkEmail()` and `checkableLinkUrls()`: decode HTML entities in extracted links, ignore `data-href`/`data-src` and `<script>`/`<template>`/`<noscript>` elements, check only visible copy (including HTML and Custom Blocks) for Brand Check, remove false `rgba-background` advisories on composited backgrounds, forward `persona` in `checkableLinkUrls()`, handle 0-item and multi-item persona loops without `Duplicate ID` crashes, and remap/deduplicate expanded loop `rowId`s.
