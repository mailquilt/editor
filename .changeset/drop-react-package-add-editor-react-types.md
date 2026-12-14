---
"@mailquilt/editor": minor
---

Breaking: drop the `@mailquilt/react` wrapper package and the internal-only `@mailquilt/editor/internal` subpath in favor of using `<mail-quilt>` and `<mail-quilt-shell>` directly in React, and add the type-only `@mailquilt/editor/react` subpath (`MailQuiltJsxProps`, `MailQuiltShellJsxProps`, and React JSX `IntrinsicElements` augmentation) alongside `@mailquilt/editor/vue` and `@mailquilt/editor/svelte`.
