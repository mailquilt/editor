---
"@mailquilt/editor": minor
---

Deduplicate the base locale and repeated translation entries in `buildLocaleOptions()`, and add optional `isDefault` to `AvailableLocale` so hosts can pass their full locale list without writing into `document.translations` for the default language. Wrap locale labels in `<bdi dir="...">` inside the desktop switcher trigger, dropdown menu, phone menu section, and active locale context strip. Cap `.locale-menu` height with vertical scrolling and `overscroll-behavior: contain`, and add `hideLocaleSwitcher` (`hide-locale-switcher`) on `<mailquilt-editor>`, `<mailquilt-shell>`, and framework template types.
