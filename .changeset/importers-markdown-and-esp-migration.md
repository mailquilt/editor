---
"@mailquilt/importers": minor
---

Added `importMarkdown()` (also exported at `@mailquilt/importers/markdown` and integrated with `detectImportFormat()`, `importEmail()`, and `safeImportEmail()`) to import Markdown emails into Format `v7` `BlocksDocument`s with no new runtime dependencies. Supports headings (`#`–`######`, clamped to levels 1–3), paragraphs with bold, italic, links, and Merge Tags, bullet and ordered lists, standalone and linked images, `[[Button Label]](url)` buttons, horizontal rules, and GFM pipe tables.

Added optional `normalizeMergeTags` and `flagExternalEspAssets` flags to `ImportOptions` (both default to `false` so existing outputs stay unchanged). When enabled, `normalizeMergeTags` converts common Mailchimp, Klaviyo, and HubSpot tokens into canonical Mailquilt Merge Tags, and `flagExternalEspAssets` emits non-fatal `external-esp-asset` warnings for known Mailchimp, Klaviyo, and HubSpot CDN asset URLs.
