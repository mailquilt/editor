---
"@mailquilt/core": minor
"@mailquilt/renderer": patch
"@mailquilt/editor": patch
---

Breaking: `@mailquilt/core` exports `RowProps` and `ColumnProps`, types `Row.props` and `Column.props` with them instead of `Record<string, unknown>`, types `Command`'s `insertBlock`/`insertBlockInNewRow` `blockType` and `NewBlock.type` as `BlockType` instead of `string`, and narrows `Operation`'s `setProps` `props` and `previousProps` by target (`EmailSettings`, `RowProps`, `ColumnProps`, or `Block["props"]`). `fontFamilySchema` (used by `EmailSettings.fontFamily` and `EmailStyle.headingFontFamily`) refuses malformed CSS font stacks (empty, leading, doubled, or trailing entries, quote concatenation, unquoted digit-leading or bare-hyphen identifiers, and unquoted CSS-wide keywords or `default`), and `webFontUrlSchema` refuses invalid host labels, ports outside `0`–`65535`, and URLs rejected by `new URL()`. Emails saved with version 3 and a legacy `settings.fontFamily` accepted by `0.3.0` are migrated on load, while version 4 documents with malformed font stacks or web-font URLs are refused.

Updating a Video Block with a new `thumbnail` and `playThumbnail: null` removes the old copy and resets `play` from `"on"` to `"below"` unless `play` is explicitly set. Exported linked Video thumbnails (and clipboard HTML) fall back to the Video's `label` (or `"Watch the video"`) when `alt` is omitted or blank. `Editor.subscribe()` delivers each change to a snapshot of listeners, so a listener subscribed mid-delivery only hears subsequent changes. Saved Rows missing `row` now log `it has no row` instead of clipboard wording.
