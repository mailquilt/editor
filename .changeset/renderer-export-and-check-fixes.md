---
"@mailquilt/renderer": minor
---

Fixes across plain text, HTML export, `checkEmail`, and packaging:

- `renderText` no longer throws on an email with a Heading Block and an empty `language` (`""`), and falls back to locale-independent uppercasing instead of the host runtime's default locale when `language` is unset, empty, or not a language tag.
- Semi-transparent `rgba()` page, Email style, and Row background colors are mixed once into opaque `#rrggbb` colors in exported HTML and Outlook `bgcolor` attributes instead of compounding across MJML's nested wrappers.
- Web font stylesheet URLs shared by multiple fonts emit one `<link>` and one `@import`, and `&` and other HTML attribute characters in `<link href>` are escaped.
- `{{` and `}}` separated by a line break are no longer matched as a Merge Tag, and `https://`/`http://` URLs embedded straight after letters, `@`, `/`, or `}` are no longer auto-linked, matching `www.` links (which also no longer link straight after `@` or `}`).
- `checkEmail` skips desktop contrast checks in phone-only Rows, skips `unknown-merge-tag` on Images with no `src`, compares link and text colors by their RGBA channels, skips double-loading older documents when rendering HTML, and avoids emitting unused phone or visibility CSS for omitted or desktop-only content.
- Adds `internal/package.json` to `@mailquilt/renderer` so resolvers that ignore `exports` resolve `@mailquilt/renderer/internal`.

Breaking: `CheckEmailOptions["mergeTags"]` widens optional `unsubscribe` to `boolean | undefined` (additive for callers, and affects strict exact-optional-property type consumers). In `checkEmail`, `no-unsubscribe-link` now requires coverage on both desktop and phone views, and an `unknown-merge-tag` inside a Video's drawn play-button picture reports `field: "thumbnail"`. In `renderEmail`, semi-transparent `rgba()` page, Email style, and Row backgrounds export as composited `#rrggbb` colors.
