---
"@mailquilt/core": minor
"@mailquilt/ai": patch
---

Add `"ckb"` (Central Kurdish / Sorani) to `RTL_LANGUAGES`, multilingual and document lifecycle helpers, and schema-aware asset URL helpers to `@mailquilt/core`, and reuse them in `@mailquilt/ai`.

- Add `"ckb"` to `RTL_LANGUAGES` so `isRtlLanguage("ckb")` and `isRtlLanguage("ckb-IQ")` return `true`.
- Export `extractTranslationVariant(document)`, `rebaseDefaultLocale(document, nextDefaultLocale, options?)`, `RebaseDefaultLocaleOptions`, and `removeTranslationLocale(document, locale)` from `@mailquilt/core`.
- Export `hasDocumentContent(document)` from `@mailquilt/core` for both `BlocksDocument` and `HtmlDocument`.
- Export `collectAssetUrls(document, options?)`, `rewriteAssetUrls(document, mapper, options?)`, `AssetUrlMapper`, and `AssetUrlOptions` from `@mailquilt/core`, backed by a linear-time HTML/CSS scanner exported on `@mailquilt/core/internal` as `scanHtmlAssetUrls`.
- Reuse `collectAssetUrls` and `scanHtmlAssetUrls` in `@mailquilt/ai`'s `inspect.ts` while preserving sanitizer-differential HTML URL checks and custom `imageUrl` fallback handling.
