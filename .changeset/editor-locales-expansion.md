---
"@mailquilt/editor": minor
---

Add 8 built-in UI locales to `@mailquilt/editor/locales` — Italian (`it`), Dutch (`nl`), Polish (`pl`, with CLDR `one`/`few`/`many`/`other` plural overrides), Korean (`ko`), Simplified Chinese (`zh-CN`), Traditional Chinese (`zh-TW`), Turkish (`tr`), and Swedish (`sv`) — bringing the total to 16 locales. Update `getLocale()` to resolve Chinese script and region subtags (`zh-Hans`, `zh-Hant`, `zh-HK`, `zh-MO`, `zh-SG`, `zh-Hans-US`, `zh-Hant-SG`), and export `mergeStrings(base, overrides?)` for combining a locale code or strings object with partial overrides without erasing base keys on `undefined` values.
