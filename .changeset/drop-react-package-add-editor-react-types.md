---
"@mailquilt/editor": minor
---

Breaking: drop the `@mailquilt/react` wrapper package and the internal-only `@mailquilt/editor/internal` subpath in favor of using `<mailquilt-editor>` and `<mailquilt-shell>` directly in React, and add the type-only `@mailquilt/editor/react` subpath (`MailquiltJsxProps`, `MailquiltShellJsxProps`, and React JSX `IntrinsicElements` augmentation) alongside `@mailquilt/editor/vue` and `@mailquilt/editor/svelte`.
