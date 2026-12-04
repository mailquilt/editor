---
"@mailquilt/core": patch
---

Fix Video `videoLook()` drawing `playThumbnail` without a `thumbnail`, composite translucent `rgba()` colors in `playMarkColor()`, handle explicit `showOn: undefined` and non-plain objects in `loadDocument()` migrations, refuse unknown keys set to `null` in prop/settings Commands, distinguish non-plain objects in `isSameDocument()`, bust Node's ESM cache in `writeJsonSchema()`, and remove redundant internal re-exports.
