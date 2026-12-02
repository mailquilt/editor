---
"@mailquilt/editor": minor
"@mailquilt/react": minor
---

Breaking: `@mailquilt/editor/vue`, `@mailquilt/editor/svelte`, and `@mailquilt/react` (`EditorProps.value`) type `value` as `BlocksDocument | null | undefined` so passing `null` to empty the editor type-checks under strict TypeScript. Optional fields on `HostAppProperties["mergeTags"]` items, `MailQuiltStrings` values, `EditorProps`, `ElementAttributes.inert`, and `MailQuiltShellProps` (`actions`, `heading`, `saveKey`) now include `| undefined` to align with `exactOptionalPropertyTypes`.

- Shares the Vue and Svelte template property definitions from one helper and exposes `HOST_APP_PROPERTIES` from a side-effect-free `@mailquilt/editor/internal` entry point so `@mailquilt/react` reuses the single list without pulling the editor into server renders.
- Avoids unnecessary Lit updates on `<mail-quilt-shell>` when inline Host app arrays, objects, or callbacks are passed on every render, and skips unchanged Host app property writes in `@mailquilt/react`.
- Stringifies boolean `aria-*` props in `@mailquilt/react` so React 18 and 19 emit `"true"` and `"false"` consistently on client and server, guards `setLoaded(true)` after unmount, and passes an initial `createEmail()` value in the `MailQuiltShell` README example.
