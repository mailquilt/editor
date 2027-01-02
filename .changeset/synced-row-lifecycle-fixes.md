---
"@mailquilt/core": minor
"@mailquilt/editor": minor
---

Fix Synced Row and Saved Row lifecycle helpers across `@mailquilt/core` and `@mailquilt/editor`.

- Add `stripSyncedRowIdentity(row)` and `stripSyncedRowReferences(document)` to `@mailquilt/core` to clone and remove `syncedRowId` and `syncedRowName` without clearing locks or other props.
- Add `loadRow(rawRow, version?)` and `LoadRowResult` to `@mailquilt/core` to validate and migrate a standalone Row through the document loader pipeline.
- Add `{ preserveRowId }` option to `applySyncedRowUpdate()` so hosts can keep column and block IDs stable on the Row currently open in the editor.
- Strip `syncedRowId` and `syncedRowName` when saving a Row via `saveRow` in `@mailquilt/editor`.
- Include `version` (`number`) on `SyncedRowChangeDetail` passed to `updateSyncedRow` (backwards-compatible for `updateSyncedRow` handlers; TypeScript code manually constructing `SyncedRowChangeDetail` literals should include `version`).
