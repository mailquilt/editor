---
"@mailquilt/core": minor
---

Add server-side locked region governance helpers and export `CONTENT_PROP_KEYS` from `@mailquilt/core`.

- Export `CONTENT_PROP_KEYS` from `@mailquilt/core` (while keeping the `@mailquilt/core/internal` re-export intact).
- Add `listLockedRegions(document)` to list locked Rows and Blocks in document order with their normalized mode (`"content" | "design" | "all"`), lock config, and Synced Row metadata.
- Add `validateLockedRegions(stored, incoming)` to reject deleted, reordered, moved, or tampered locked Rows and Blocks, unauthorized lock escalations (including when `stored` is `null` or `undefined`), and edits to content-locked translation overrides.
- Add `restoreLockedRegions(stored, incoming)` to restore locked Rows, Blocks, lock configs, relative ordering, and content-locked translation overrides while keeping unlocked edits, allowed content or design edits under single-mode locks, and valid IDs and column widths.
