---
"@mailquilt/editor-cli": minor
"@mailquilt/renderer": minor
---

Add `mailquilt-editor copy-icons <destDir>` (with `--json` support) to copy `@mailquilt/renderer`'s packaged social icon PNG files for self-hosting and print the `socialIconsUrl` wiring hint.

Add opt-in `requireSelfHostedSocialIcons` to `BrandCheckOptions` in `@mailquilt/renderer` (and allow it in `mailquilt-editor check --brand`). When enabled, `checkEmail()` emits a non-blocking `severity: "advisory"` finding (`code: "custom-rule"`, `customCode: "brand-self-hosted-social-icons"`) when a Social Block or `HtmlDocument` loads icons from the default jsDelivr CDN.
